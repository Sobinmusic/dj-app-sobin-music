import {
  CMD_CUE_PRESS,
  CMD_FX_BRAKE_ACTIVE,
  CMD_FX_BRAKE_DUR,
  CMD_FX_CRUSH_ACTIVE,
  CMD_FX_CRUSH_MACRO,
  CMD_FX_ECHO_ACTIVE,
  CMD_FX_ECHO_FEEDBACK,
  CMD_FX_ECHO_WET,
  CMD_FX_GATER_ACTIVE,
  CMD_FX_GATER_DEPTH,
  CMD_FX_GATER_DIV,
  CMD_FX_SET_BPM,
  CMD_FX_SLIP_ACTIVE,
  CMD_FX_SLIP_DIV,
  CMD_HOT_CUE_CLEAR,
  CMD_HOT_CUE_TRIGGER,
  CMD_PLAY_PAUSE,
  CMD_SCRATCH_DELTA,
  CMD_SCRATCH_TOUCH,
  CMD_SEEK_SECONDS,
  CMD_SET_CROSSFADER,
  CMD_SET_CUE_ENABLE,
  CMD_SET_CUE_HERE,
  CMD_SET_CUE_MIX,
  CMD_SET_EQ_HIGH,
  CMD_SET_EQ_LOW,
  CMD_SET_EQ_MID,
  CMD_SET_GAIN,
  CMD_SET_MASTER_GAIN,
  CMD_SET_PITCH,
  CMD_SET_SPLIT_MONO,
  CMD_SET_VOLUME,
  CMD_SET_XFADER_CURVE,
  CMD_SET_XFADER_REVERSE,
  CMD_STEM_ENABLE,
  CMD_TOGGLE_LOOP,
  EngineTelemetry,
  SabControlBridge,
} from './sabRingBuffer';
import { NativeBridgeClient } from './nativeBridgeClient';
import { prepareTrackStems, StemExecutionProvider } from '../stems/stemSeparator';

export type DeckId = 0 | 1;

export interface RgbPeaks {
  data: Float32Array;
  buckets: number;
}

export interface TrackAnalysis {
  bpm: number;
  firstBeatSec: number;
  camelot: string;
  keyName: string;
  rgbPeaks: RgbPeaks;
}

export interface LoadedTrackInfo {
  name: string;
  durationSec: number;
  sampleRate: number;
  bpm: number | null;
  firstBeatSec: number;
  camelot: string | null;
  keyName: string | null;
  rgbPeaks: RgbPeaks | null;
}

export class DjAudioEngine {
  private ctx: AudioContext | null = null;
  private worklet: AudioWorkletNode | null = null;
  private busLpf: BiquadFilterNode | null = null;
  private busHpf: BiquadFilterNode | null = null;
  private filterVals: [number, number] = [0, 0];
  private bridge: SabControlBridge | null = null;
  private analysisWorker: Worker | null = null;
  private analysisJobId = 0;
  private initPromise: Promise<void> | null = null;
  private ready = false;
  private channelCount = 2;
  private pcmCache: [
    { name: string; left: Float32Array; right: Float32Array; sampleRate: number } | null,
    { name: string; left: Float32Array; right: Float32Array; sampleRate: number } | null,
  ] = [null, null];
  private nativeBridge: NativeBridgeClient | null = null;
  private mirrorToBridge = false;

  public setNativeBridge(client: NativeBridgeClient | null, enabled: boolean): void {
    this.nativeBridge = client;
    this.mirrorToBridge = enabled;
  }

  private pushCmd(cmd: number, deckId = 0, iVal = 0, fVal = 0): void {
    this.bridge?.push(cmd, deckId, iVal, fVal);
    if (this.mirrorToBridge && this.nativeBridge?.isConnected) {
      this.nativeBridge.sendControl(cmd, deckId, iVal, fVal);
    }
  }

  public get isReady(): boolean {
    return this.ready;
  }

  public get sampleRate(): number {
    return this.ctx?.sampleRate ?? 48000;
  }

  public get outputChannels(): number {
    return this.channelCount;
  }

  public get audioContext(): AudioContext | null {
    return this.ctx;
  }

  public getLatencyMs(): number | null {
    if (!this.ctx) return null;
    const base = this.ctx.baseLatency ?? 0;
    const out = (this.ctx as AudioContext & { outputLatency?: number }).outputLatency ?? 0;
    const total = (base + out) * 1000;
    return total > 0 ? total : base * 1000;
  }

  private getAnalysisWorker(): Worker {
    if (!this.analysisWorker) {
      this.analysisWorker = new Worker('/analysis-worker.js', { type: 'module' });
    }
    return this.analysisWorker;
  }

  public async init(): Promise<void> {
    if (this.ready && this.ctx) {
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      return;
    }
    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = this._doInit().finally(() => {
      this.initPromise = null;
    });
    return this.initPromise;
  }

  private async _doInit(): Promise<void> {
    const ctx = new AudioContext({ latencyHint: 0 });
    this.ctx = ctx;

    const maxCh = ctx.destination.maxChannelCount || 2;
    this.channelCount = maxCh >= 4 ? 4 : 2;
    if (this.channelCount === 4) {
      ctx.destination.channelCount = 4;
      ctx.destination.channelInterpretation = 'discrete';
    }

    const bridge = new SabControlBridge(ctx.sampleRate);
    this.bridge = bridge;

    const wasmResponse = await fetch('/wasm/dj_dsp_bg.wasm');
    if (!wasmResponse.ok) {
      throw new Error(`Failed to fetch Wasm module: ${wasmResponse.status}`);
    }
    const wasmBytes = await wasmResponse.arrayBuffer();

    await ctx.audioWorklet.addModule('/worklet-processor.js');

    const worklet = new AudioWorkletNode(ctx, 'sobin-dj-processor', {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [this.channelCount],
      channelInterpretation: 'discrete',
    });
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 20000;
    lpf.Q.value = 0.7;

    const hpf = ctx.createBiquadFilter();
    hpf.type = 'highpass';
    hpf.frequency.value = 20;
    hpf.Q.value = 0.7;

    worklet.connect(lpf);
    lpf.connect(hpf);
    hpf.connect(ctx.destination);
    this.busLpf = lpf;
    this.busHpf = hpf;
    this.worklet = worklet;

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('AudioWorklet INIT timed out')), 5000);
      worklet.port.onmessage = (e) => {
        if (e.data?.type === 'READY') {
          clearTimeout(timeout);
          resolve();
        }
      };
      worklet.port.postMessage(
        {
          type: 'INIT',
          wasmBytes,
          sab: bridge.sab,
          sampleRate: ctx.sampleRate,
        },
        [wasmBytes]
      );
    });

    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    this.ready = true;
  }

  public async ensureResumed(): Promise<void> {
    if (!this.ready) {
      await this.init();
    } else if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  public async loadFile(
    file: File,
    deckId: DeckId,
    onAnalyzed?: (analysis: TrackAnalysis) => void
  ): Promise<LoadedTrackInfo> {
    await this.ensureResumed();
    if (!this.ctx || !this.worklet) {
      throw new Error('Audio engine not initialized');
    }

    const arrayBuffer = await file.arrayBuffer();
    const audioBuffer = await this.ctx.decodeAudioData(arrayBuffer);

    const ch0 = audioBuffer.getChannelData(0);
    const ch1 = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : ch0;

    // Copy for AudioWorklet transfer
    const leftWorklet = new Float32Array(ch0);
    const rightWorklet = new Float32Array(ch1);

    // Copy for Rust MIR Analysis Web Worker & Stem preparation cache
    const leftAnalysis = new Float32Array(ch0);
    const rightAnalysis = new Float32Array(ch1);
    this.pcmCache[deckId] = {
      name: file.name,
      left: new Float32Array(ch0),
      right: new Float32Array(ch1),
      sampleRate: audioBuffer.sampleRate,
    };

    await new Promise<void>((resolve) => {
      const onMsg = (e: MessageEvent) => {
        if (e.data?.type === 'TRACK_LOADED' && e.data.deckId === deckId) {
          this.worklet!.port.removeEventListener('message', onMsg);
          resolve();
        }
      };
      this.worklet!.port.addEventListener('message', onMsg);
      this.worklet!.port.start();
      this.worklet!.port.postMessage(
        {
          type: 'LOAD_TRACK',
          deckId,
          left: leftWorklet,
          right: rightWorklet,
        },
        [leftWorklet.buffer, rightWorklet.buffer]
      );
    });

    // Launch Rust/rustfft background analysis in Web Worker
    const targetBuckets = Math.min(16384, Math.max(800, Math.round(audioBuffer.duration * 45)));
    const jobId = ++this.analysisJobId;
    const worker = this.getAnalysisWorker();
    const handler = (e: MessageEvent) => {
      if (e.data?.id !== jobId) return;
      worker.removeEventListener('message', handler);
      if (e.data.type === 'RESULT') {
        const { bpm, firstBeatSec, camelot, keyName, rgbData, buckets } = e.data;
        this.setFxBpm(bpm, deckId);
        onAnalyzed?.({
          bpm,
          firstBeatSec,
          camelot,
          keyName,
          rgbPeaks: { data: rgbData, buckets },
        });
      }
    };
    worker.addEventListener('message', handler);
    worker.postMessage(
      {
        type: 'ANALYZE',
        id: jobId,
        deckId,
        left: leftAnalysis,
        right: rightAnalysis,
        sampleRate: audioBuffer.sampleRate,
        targetBuckets,
      },
      [leftAnalysis.buffer, rightAnalysis.buffer]
    );

    return {
      name: file.name,
      durationSec: audioBuffer.duration,
      sampleRate: audioBuffer.sampleRate,
      bpm: null,
      firstBeatSec: 0,
      camelot: null,
      keyName: null,
      rgbPeaks: null,
    };
  }

  // Deck controls
  public togglePlay(deckId: DeckId): void {
    this.pushCmd(CMD_PLAY_PAUSE, deckId, -1, 0);
  }
  public setPlaying(playing: boolean, deckId: DeckId): void {
    this.pushCmd(CMD_PLAY_PAUSE, deckId, playing ? 1 : 0, 0);
  }
  public setScratchTouch(active: boolean, deckId: DeckId): void {
    this.pushCmd(CMD_SCRATCH_TOUCH, deckId, active ? 1 : 0, 0);
  }
  public addScratchDelta(deltaSamples: number, deckId: DeckId): void {
    this.pushCmd(CMD_SCRATCH_DELTA, deckId, 0, deltaSamples);
  }
  public setPitch(ratio: number, deckId: DeckId): void {
    this.pushCmd(CMD_SET_PITCH, deckId, 0, ratio);
  }
  public setGain(gain: number, deckId: DeckId): void {
    this.pushCmd(CMD_SET_GAIN, deckId, 0, gain);
  }
  public setVolume(vol: number, deckId: DeckId): void {
    this.pushCmd(CMD_SET_VOLUME, deckId, 0, vol);
  }
  public setEqLow(val: number, deckId: DeckId): void {
    this.pushCmd(CMD_SET_EQ_LOW, deckId, 0, val);
  }
  public setEqMid(val: number, deckId: DeckId): void {
    this.pushCmd(CMD_SET_EQ_MID, deckId, 0, val);
  }
  public setEqHigh(val: number, deckId: DeckId): void {
    this.pushCmd(CMD_SET_EQ_HIGH, deckId, 0, val);
  }
  public setCueEnable(enabled: boolean, deckId: DeckId): void {
    this.pushCmd(CMD_SET_CUE_ENABLE, deckId, enabled ? 1 : 0, 0);
  }
  public seekSeconds(seconds: number, deckId: DeckId): void {
    this.pushCmd(CMD_SEEK_SECONDS, deckId, 0, seconds);
  }
  public triggerCue(pressed: boolean, deckId: DeckId): void {
    this.pushCmd(CMD_CUE_PRESS, deckId, pressed ? 1 : 0, 0);
  }
  public setCueHere(deckId: DeckId): void {
    this.pushCmd(CMD_SET_CUE_HERE, deckId, 0, 0);
  }

  // Mixer controls
  public setCrossfader(val: number): void {
    this.pushCmd(CMD_SET_CROSSFADER, 0, 0, val);
  }
  public setXfaderCurve(curve: number): void {
    this.pushCmd(CMD_SET_XFADER_CURVE, 0, 0, curve);
  }
  public setXfaderReverse(reverse: boolean): void {
    this.pushCmd(CMD_SET_XFADER_REVERSE, 0, reverse ? 1 : 0, 0);
  }
  public setCueMix(mix: number): void {
    this.pushCmd(CMD_SET_CUE_MIX, 0, 0, mix);
  }
  public setMasterGain(gain: number): void {
    this.pushCmd(CMD_SET_MASTER_GAIN, 0, 0, gain);
  }
  public setSplitMono(enabled: boolean): void {
    this.pushCmd(CMD_SET_SPLIT_MONO, 0, enabled ? 1 : 0, 0);
  }
  /**
   * Bipolar DJ color filter (-1 = Low-Pass, 0 = flat/bypass, +1 = High-Pass).
   * Applied smoothly via Web Audio BiquadFilterNodes on the stereo mix bus.
   */
  public setFilter(valNeg1To1: number, deckId: DeckId): void {
    const clamped = Math.max(-1, Math.min(1, valNeg1To1));
    this.filterVals[deckId] = Math.abs(clamped) < 0.04 ? 0 : clamped;
    if (!this.ctx || !this.busLpf || !this.busHpf) return;
    const now = this.ctx.currentTime;
    // Choose whichever deck's filter is further from center
    const eff =
      Math.abs(this.filterVals[0]) >= Math.abs(this.filterVals[1])
        ? this.filterVals[0]
        : this.filterVals[1];
    if (eff < 0) {
      const amt = -eff;
      const lpFreq = 20000 * Math.pow(160 / 20000, amt);
      this.busLpf.frequency.setTargetAtTime(lpFreq, now, 0.015);
      this.busLpf.Q.setTargetAtTime(0.7 + amt * 2.5, now, 0.015);
      this.busHpf.frequency.setTargetAtTime(20, now, 0.015);
      this.busHpf.Q.setTargetAtTime(0.7, now, 0.015);
    } else if (eff > 0) {
      const amt = eff;
      const hpFreq = 20 * Math.pow(5200 / 20, amt);
      this.busHpf.frequency.setTargetAtTime(hpFreq, now, 0.015);
      this.busHpf.Q.setTargetAtTime(0.7 + amt * 2.5, now, 0.015);
      this.busLpf.frequency.setTargetAtTime(20000, now, 0.015);
      this.busLpf.Q.setTargetAtTime(0.7, now, 0.015);
    } else {
      this.busLpf.frequency.setTargetAtTime(20000, now, 0.015);
      this.busLpf.Q.setTargetAtTime(0.7, now, 0.015);
      this.busHpf.frequency.setTargetAtTime(20, now, 0.015);
      this.busHpf.Q.setTargetAtTime(0.7, now, 0.015);
    }
  }

  // Rust FX Rack controls
  public setFxBpm(bpm: number, deckId: DeckId): void {
    this.pushCmd(CMD_FX_SET_BPM, deckId, 0, bpm);
  }
  public setSlipRoll(active: boolean, div: number, deckId: DeckId): void {
    this.pushCmd(CMD_FX_SLIP_DIV, deckId, 0, div);
    this.pushCmd(CMD_FX_SLIP_ACTIVE, deckId, active ? 1 : 0, 0);
  }
  public setVinylBrake(active: boolean, durationSec: number, deckId: DeckId): void {
    this.pushCmd(CMD_FX_BRAKE_DUR, deckId, 0, durationSec);
    this.pushCmd(CMD_FX_BRAKE_ACTIVE, deckId, active ? 1 : 0, 0);
  }
  public setDubEcho(active: boolean, wet: number, feedback: number, deckId: DeckId): void {
    this.pushCmd(CMD_FX_ECHO_WET, deckId, 0, wet);
    this.pushCmd(CMD_FX_ECHO_FEEDBACK, deckId, 0, feedback);
    this.pushCmd(CMD_FX_ECHO_ACTIVE, deckId, active ? 1 : 0, 0);
  }
  public setBitcrushSvf(active: boolean, macro: number, deckId: DeckId): void {
    this.pushCmd(CMD_FX_CRUSH_MACRO, deckId, 0, macro);
    this.pushCmd(CMD_FX_CRUSH_ACTIVE, deckId, active ? 1 : 0, 0);
  }
  public setGater(active: boolean, div: number, depth: number, deckId: DeckId): void {
    this.pushCmd(CMD_FX_GATER_DIV, deckId, 0, div);
    this.pushCmd(CMD_FX_GATER_DEPTH, deckId, 0, depth);
    this.pushCmd(CMD_FX_GATER_ACTIVE, deckId, active ? 1 : 0, 0);
  }

  public readTelemetry(): EngineTelemetry | null {
    return this.bridge ? this.bridge.readTelemetry() : null;
  }

  public async prepareStemsForDeck(
    deckId: DeckId,
    provider: StemExecutionProvider,
    onnxModelBytes?: ArrayBuffer | null,
    onProgress?: (pct: number, stage: string) => void
  ): Promise<string> {
    const cached = this.pcmCache[deckId];
    if (!cached || !this.worklet) {
      throw new Error('Load a track on this deck before preparing stems');
    }

    const stems = await prepareTrackStems({
      trackKey: `${cached.name}:${cached.left.length}`,
      left: cached.left,
      right: cached.right,
      sampleRate: cached.sampleRate,
      provider,
      onnxModelBytes,
      onProgress,
    });

    await new Promise<void>((resolve) => {
      const onMsg = (e: MessageEvent) => {
        if (e.data?.type === 'STEMS_LOADED' && e.data.deckId === deckId) {
          this.worklet!.port.removeEventListener('message', onMsg);
          resolve();
        }
      };
      this.worklet!.port.addEventListener('message', onMsg);
      this.worklet!.port.start();
      this.worklet!.port.postMessage(
        {
          type: 'LOAD_STEMS',
          deckId,
          vocL: stems.vocL,
          vocR: stems.vocR,
          instL: stems.instL,
          instR: stems.instR,
          bassL: stems.bassL,
          bassR: stems.bassR,
          drumL: stems.drumL,
          drumR: stems.drumR,
        },
        [
          stems.vocL.buffer,
          stems.vocR.buffer,
          stems.instL.buffer,
          stems.instR.buffer,
          stems.bassL.buffer,
          stems.bassR.buffer,
          stems.drumL.buffer,
          stems.drumR.buffer,
        ]
      );
    });

    return stems.providerLabel;
  }

  public setStemEnable(deckId: DeckId, stemIdx: number, enabled: boolean): void {
    const packed = ((stemIdx & 3) << 1) | (enabled ? 1 : 0);
    this.pushCmd(CMD_STEM_ENABLE, deckId, packed, 0);
  }

  public toggleLoop(deckId: DeckId, beats: number): void {
    this.pushCmd(CMD_TOGGLE_LOOP, deckId, 0, beats);
  }

  public triggerHotCue(deckId: DeckId, slot: number): void {
    this.pushCmd(CMD_HOT_CUE_TRIGGER, deckId, slot, 0);
  }

  public clearHotCue(deckId: DeckId, slot: number): void {
    this.pushCmd(CMD_HOT_CUE_CLEAR, deckId, slot, 0);
  }
}
