import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bug,
  Cable,
  Cpu,
  Play,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Volume2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { DeckId, DjAudioEngine, LoadedTrackInfo } from './audio/audioEngine';
import { createDemoBeatFile } from './audio/demoTrack';
import { triggerDrumVoice } from './audio/drumSynth';
import { NativeBridgeClient } from './audio/nativeBridgeClient';
import { EngineTelemetry } from './audio/sabRingBuffer';
import { StemExecutionProvider } from './stems/stemSeparator';
import { DeckPanel } from './components/DeckPanel';
import { CrateTrack, FileManagerCrate } from './components/FileManagerCrate';
import { DEFAULT_FX_STATE, DeckFxState, FxRackPanel } from './components/FxRackPanel';
import { ChannelMixerState, MixerPanel } from './components/MixerPanel';
import { RgbWaveformTrack } from './components/RgbWaveformTrack';
import { SEQ_PRESETS, SeqGrid, SequencerPanel } from './components/SequencerPanel';
import {
  MIDI_LEARN_GROUPS,
  MidiAction,
  MidiHandlerCallbacks,
  RolandDj202Midi,
} from './midi/rolandDj202';
import {
  deleteCrateTrack,
  loadAllCrateTracks,
  makeTrackId,
  saveCrateTrack,
  updateCrateTrackMeta,
} from './storage/crateDb';

const DEFAULT_CH_STATE: ChannelMixerState = {
  gain: 1.0,
  eqHigh: 1.0,
  eqMid: 1.0,
  eqLow: 1.0,
  filter: 0.0,
  volume: 1.0,
  cueEnable: false,
};

const EMPTY_DECK_TELEM = {
  playheadSec: 0,
  velocity: 0,
  peakL: 0,
  peakR: 0,
  isPlaying: false,
  isScratching: false,
  trackLoaded: false,
  totalSamples: 0,
};

export function App() {
  const engineRef = useRef<DjAudioEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new DjAudioEngine();
  }

  const [isIsolated] = useState<boolean>(() => Boolean(window.crossOriginIsolated));
  const [engineReady, setEngineReady] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [tracks, setTracks] = useState<[LoadedTrackInfo | null, LoadedTrackInfo | null]>([
    null,
    null,
  ]);
  const [crateTracks, setCrateTracks] = useState<CrateTrack[]>([]);
  const crateTracksRef = useRef<CrateTrack[]>([]);
  crateTracksRef.current = crateTracks;

  // Load persisted audio files from IndexedDB on startup
  useEffect(() => {
    void loadAllCrateTracks().then((rows) => {
      if (rows.length === 0) return;
      setCrateTracks(
        rows.map((r) => ({
          id: r.id,
          name: r.name,
          sizeBytes: r.sizeBytes,
          file: new File([r.blob], r.name, { type: r.mimeType || 'audio/wav' }),
          bpm: r.bpm,
          camelot: r.camelot,
        }))
      );
    });
  }, []);

  const [pitchPct, setPitchPct] = useState<[number, number]>([0, 0]);
  const [pitchRange, setPitchRange] = useState<[8 | 16 | 50, 8 | 16 | 50]>([8, 8]);

  const [chA, setChA] = useState<ChannelMixerState>({ ...DEFAULT_CH_STATE });
  const [chB, setChB] = useState<ChannelMixerState>({ ...DEFAULT_CH_STATE });
  const chARef = useRef(chA);
  const chBRef = useRef(chB);
  chARef.current = chA;
  chBRef.current = chB;

  const [crossfader, setCrossfader] = useState(0);
  const [xfaderCurve, setXfaderCurve] = useState(0.75);
  const [xfaderReverse, setXfaderReverse] = useState(false);
  const [cueMix, setCueMix] = useState(0.25);
  const [masterGain, setMasterGain] = useState(1.0);
  const [splitMono, setSplitMono] = useState(false);
  const [zoomSec, setZoomSec] = useState(14);
  const [showFxStrip, setShowFxStrip] = useState(true);
  const [showSeqStrip, setShowSeqStrip] = useState(true);
  const [fxTarget, setFxTarget] = useState<'A' | 'B' | 'AB'>('A');
  const [fxState, setFxState] = useState<DeckFxState>({ ...DEFAULT_FX_STATE });
  const fxStateRef = useRef(fxState);
  fxStateRef.current = fxState;

  // TR-S 16-step sequencer state
  const [seqPlaying, setSeqPlaying] = useState(false);
  const [seqBpm, setSeqBpm] = useState(124);
  const [seqLevel, setSeqLevel] = useState(0.75);
  const [seqCue, setSeqCue] = useState(false);
  const [seqStep, setSeqStep] = useState(0);
  const [seqGrid, setSeqGrid] = useState<SeqGrid>(() =>
    SEQ_PRESETS.HOUSE.map((row) => [...row])
  );
  const seqGridRef = useRef(seqGrid);
  seqGridRef.current = seqGrid;
  const seqLevelRef = useRef(seqLevel);
  seqLevelRef.current = seqLevel;
  const seqStepRef = useRef(0);

  const [showDiag, setShowDiag] = useState(false);
  const [diagLogs, setDiagLogs] = useState<string[]>([]);

  // Phase 4: Stems, Auto-Loops, Hot Cues, and Native Bridge
  const [stemProvider, setStemProvider] = useState<StemExecutionProvider>('webgpu');
  const [onnxBytes, setOnnxBytes] = useState<ArrayBuffer | null>(null);
  const [onnxName, setOnnxName] = useState<string | null>(null);
  const [stemsReady, setStemsReady] = useState<[boolean, boolean]>([false, false]);
  const [stemsProgress, setStemsProgress] = useState<[string | null, string | null]>([null, null]);
  const [stemEnabled, setStemEnabled] = useState<
    [[boolean, boolean, boolean, boolean], [boolean, boolean, boolean, boolean]]
  >([
    [true, true, true, true],
    [true, true, true, true],
  ]);
  const [activeLoopBeats, setActiveLoopBeats] = useState<[number | null, number | null]>([
    null,
    null,
  ]);
  const [hotCues, setHotCues] = useState<[boolean[], boolean[]]>([
    Array(8).fill(false),
    Array(8).fill(false),
  ]);
  const hotCuesRef = useRef(hotCues);
  hotCuesRef.current = hotCues;

  const [bridgeEnabled, setBridgeEnabled] = useState(false);
  const [bridgeConnected, setBridgeConnected] = useState(false);
  const bridgeClientRef = useRef<NativeBridgeClient | null>(null);

  const pushDiag = useCallback((msg: string) => {
    const ts = new Date().toLocaleTimeString();
    setDiagLogs((prev) => [`[${ts}] ${msg}`, ...prev].slice(0, 50));
  }, []);

  useEffect(() => {
    const onErr = (e: ErrorEvent) => pushDiag(`ERROR: ${e.message}`);
    const onRej = (e: PromiseRejectionEvent) =>
      pushDiag(`PROMISE REJECTION: ${String(e.reason)}`);
    window.addEventListener('error', onErr);
    window.addEventListener('unhandledrejection', onRej);
    return () => {
      window.removeEventListener('error', onErr);
      window.removeEventListener('unhandledrejection', onRej);
    };
  }, [pushDiag]);

  // MIDI state
  const [midiDevice, setMidiDevice] = useState<string | null>(null);
  const [midiLastMsg, setMidiLastMsg] = useState<string>('');
  const [showMidiLearn, setShowMidiLearn] = useState(false);
  const [learningAction, setLearningAction] = useState<MidiAction | null>(null);
  const midiRef = useRef<RolandDj202Midi | null>(null);

  const [telemetry, setTelemetry] = useState<EngineTelemetry>({
    sampleRate: 48000,
    masterPeakL: 0,
    masterPeakR: 0,
    decks: [{ ...EMPTY_DECK_TELEM }, { ...EMPTY_DECK_TELEM }],
  });

  const handleChannelChange = useCallback((deck: DeckId, patch: Partial<ChannelMixerState>) => {
    const engine = engineRef.current;
    if (!engine) return;
    if (patch.gain !== undefined) engine.setGain(patch.gain, deck);
    if (patch.eqHigh !== undefined) engine.setEqHigh(patch.eqHigh, deck);
    if (patch.eqMid !== undefined) engine.setEqMid(patch.eqMid, deck);
    if (patch.eqLow !== undefined) engine.setEqLow(patch.eqLow, deck);
    if (patch.filter !== undefined) engine.setFilter(patch.filter, deck);
    if (patch.volume !== undefined) engine.setVolume(patch.volume, deck);
    if (patch.cueEnable !== undefined) engine.setCueEnable(patch.cueEnable, deck);

    if (deck === 0) {
      setChA((prev) => ({ ...prev, ...patch }));
    } else {
      setChB((prev) => ({ ...prev, ...patch }));
    }
  }, []);

  // Stable ref holding live MIDI callbacks (prevents stale closures in WebMIDI handler)
  const midiCallbacksRef = useRef<MidiHandlerCallbacks | null>(null);

  // Initialize Roland DJ-202 MIDI mapper once
  useEffect(() => {
    const midi = new RolandDj202Midi({
      onPlayToggle: (d) => midiCallbacksRef.current?.onPlayToggle(d),
      onCuePress: (d, p) => midiCallbacksRef.current?.onCuePress(d, p),
      onSync: (d) => midiCallbacksRef.current?.onSync(d),
      onCueMonitorToggle: (d) => midiCallbacksRef.current?.onCueMonitorToggle(d),
      onVolume: (d, v) => midiCallbacksRef.current?.onVolume(d, v),
      onPitch: (d, r) => midiCallbacksRef.current?.onPitch(d, r),
      onEq: (d, b, v) => midiCallbacksRef.current?.onEq(d, b, v),
      onFilter: (d, v) => midiCallbacksRef.current?.onFilter(d, v),
      onGain: (d, v) => midiCallbacksRef.current?.onGain(d, v),
      onPlatterTouch: (d, t) => midiCallbacksRef.current?.onPlatterTouch(d, t),
      onPlatterJog: (d, ticks) => midiCallbacksRef.current?.onPlatterJog(d, ticks),
      onLoopToggle: (d, beats) => midiCallbacksRef.current?.onLoopToggle(d, beats),
      onHotCueTrigger: (d, s) => midiCallbacksRef.current?.onHotCueTrigger(d, s),
      onHotCueClear: (d, s) => midiCallbacksRef.current?.onHotCueClear(d, s),
      onCrossfader: (v) => midiCallbacksRef.current?.onCrossfader(v),
      onCueMix: (v) => midiCallbacksRef.current?.onCueMix(v),
      onMasterGain: (v) => midiCallbacksRef.current?.onMasterGain(v),
      onFxTarget: (t) => midiCallbacksRef.current?.onFxTarget(t),
      onFxToggle: (fx) => midiCallbacksRef.current?.onFxToggle(fx),
      onFxBrakeHold: (a) => midiCallbacksRef.current?.onFxBrakeHold(a),
      onFxParam: (p, v) => midiCallbacksRef.current?.onFxParam(p, v),
      onSeqStartStop: (p) => midiCallbacksRef.current?.onSeqStartStop(p),
      onSeqSync: (en) => midiCallbacksRef.current?.onSeqSync(en),
      onSeqCueToggle: () => midiCallbacksRef.current?.onSeqCueToggle(),
      onSeqLevel: (v) => midiCallbacksRef.current?.onSeqLevel(v),
      onSeqPad: (idx) => midiCallbacksRef.current?.onSeqPad(idx),
      onLastMessage: (m) => midiCallbacksRef.current?.onLastMessage?.(m),
      onLearned: (a, k) => midiCallbacksRef.current?.onLearned?.(a, k),
    });
    midiRef.current = midi;
  }, []);

  // TR-S 16-step sequencer clock
  useEffect(() => {
    if (!seqPlaying) return;
    const stepMs = (60 / Math.max(60, Math.min(200, seqBpm)) / 4) * 1000;
    const fireStep = () => {
      const s = seqStepRef.current;
      setSeqStep(s);
      const ctx = engineRef.current?.audioContext;
      if (ctx) {
        const g = seqGridRef.current;
        for (let v = 0; v < g.length; v++) {
          if (g[v][s]) {
            triggerDrumVoice(ctx, v, seqLevelRef.current);
          }
        }
      }
      if (s % 4 === 0) {
        midiRef.current?.sendSequencerBeat(Math.floor(s / 4) + 1);
      }
      seqStepRef.current = (s + 1) % 16;
    };
    fireStep();
    const id = window.setInterval(fireStep, stepMs);
    return () => window.clearInterval(id);
  }, [seqPlaying, seqBpm]);

  // Throttled UI telemetry (~20fps when idle/playing, instant on state change) + 25fps DJ-202 LED feedback
  useEffect(() => {
    let rafId = 0;
    let lastUiUpdate = 0;
    let prevFlags = '';
    const tick = (now: number) => {
      const t = engineRef.current?.readTelemetry();
      if (t) {
        const flags = `${t.decks[0].isPlaying}${t.decks[0].isScratching}${t.decks[0].trackLoaded}${t.decks[1].isPlaying}${t.decks[1].isScratching}${t.decks[1].trackLoaded}`;
        if (flags !== prevFlags || now - lastUiUpdate >= 45) {
          prevFlags = flags;
          lastUiUpdate = now;
          setTelemetry(t);
        }
        midiRef.current?.syncLeds({
          deckAPlaying: t.decks[0].isPlaying,
          deckBPlaying: t.decks[1].isPlaying,
          deckACue: chARef.current.cueEnable,
          deckBCue: chBRef.current.cueEnable,
          hotCuesA: hotCuesRef.current[0],
          hotCuesB: hotCuesRef.current[1],
          peakA: Math.max(t.decks[0].peakL, t.decks[0].peakR),
          peakB: Math.max(t.decks[1].peakL, t.decks[1].peakR),
        });
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const addFilesToCrate = (files: File[]) => {
    setCrateTracks((prev) => {
      const existing = new Set(prev.map((p) => p.id));
      const next = [...prev];
      for (const f of files) {
        const id = makeTrackId(f.name, f.size);
        if (!existing.has(id)) {
          existing.add(id);
          next.push({
            id,
            name: f.name,
            sizeBytes: f.size,
            file: f,
          });
          void saveCrateTrack({
            id,
            name: f.name,
            sizeBytes: f.size,
            mimeType: f.type || 'audio/mpeg',
            blob: f,
            addedAt: Date.now(),
          });
        }
      }
      return next;
    });
  };

  const handleDeleteCrateTrack = (track: CrateTrack) => {
    setCrateTracks((prev) => prev.filter((t) => t.id !== track.id));
    void deleteCrateTrack(track.id);
  };

  const handleLoadFile = async (file: File, deckId: DeckId): Promise<boolean> => {
    setErrorMsg(null);
    addFilesToCrate([file]);
    const trackId = makeTrackId(file.name, file.size);
    const savedMeta = crateTracksRef.current.find((t) => t.id === trackId);
    try {
      const info = await engineRef.current!.loadFile(file, deckId, (analysis) => {
        const finalBpm = savedMeta?.bpm ?? analysis.bpm;
        if (savedMeta?.bpm) {
          engineRef.current?.setFxBpm(savedMeta.bpm, deckId);
        }
        setTracks((prev) => {
          const cur = prev[deckId];
          if (!cur || cur.name !== file.name) return prev;
          const updated: LoadedTrackInfo = {
            ...cur,
            bpm: finalBpm,
            firstBeatSec: analysis.firstBeatSec,
            camelot: analysis.camelot,
            keyName: analysis.keyName,
            rgbPeaks: analysis.rgbPeaks,
          };
          return deckId === 0 ? [updated, prev[1]] : [prev[0], updated];
        });
        setCrateTracks((prev) =>
          prev.map((ct) =>
            ct.id === trackId ? { ...ct, bpm: finalBpm, camelot: analysis.camelot } : ct
          )
        );
        void updateCrateTrackMeta(trackId, {
          bpm: finalBpm,
          camelot: analysis.camelot,
          firstBeatSec: analysis.firstBeatSec,
        });
      });
      setEngineReady(true);
      setTracks((prev) => (deckId === 0 ? [info, prev[1]] : [prev[0], info]));
      setStemsReady((prev) => (deckId === 0 ? [false, prev[1]] : [prev[0], false]));
      setStemEnabled((prev) =>
        deckId === 0 ? [[true, true, true, true], prev[1]] : [prev[0], [true, true, true, true]]
      );
      setActiveLoopBeats((prev) => (deckId === 0 ? [null, prev[1]] : [prev[0], null]));
      setHotCues((prev) =>
        deckId === 0 ? [Array(8).fill(false), prev[1]] : [prev[0], Array(8).fill(false)]
      );
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
      pushDiag(`ERROR: ${msg}`);
      return false;
    }
  };

  const handleSyncDeck = (deckId: DeckId) => {
    const otherId: DeckId = deckId === 0 ? 1 : 0;
    const myBpm = tracks[deckId]?.bpm;
    const otherBpm = tracks[otherId]?.bpm;
    if (!myBpm || !otherBpm) return;
    const otherRatio = 1 + pitchPct[otherId] / 100;
    const targetBpm = otherBpm * otherRatio;
    const neededRatio = Math.max(0.5, Math.min(1.5, targetBpm / myBpm));
    const neededPct = (neededRatio - 1) * 100;
    engineRef.current?.setPitch(neededRatio, deckId);
    setPitchPct((p) => (deckId === 0 ? [neededPct, p[1]] : [p[0], neededPct]));
  };

  const handleEditBpm = (deckId: DeckId, newBpm: number) => {
    const t = tracks[deckId];
    if (!t) return;
    engineRef.current?.setFxBpm(newBpm, deckId);
    setTracks((prev) => {
      const cur = prev[deckId];
      if (!cur) return prev;
      const updated = { ...cur, bpm: newBpm };
      return deckId === 0 ? [updated, prev[1]] : [prev[0], updated];
    });
    setCrateTracks((prev) =>
      prev.map((ct) => {
        if (ct.name === t.name) {
          void updateCrateTrackMeta(ct.id, { bpm: newBpm });
          return { ...ct, bpm: newBpm };
        }
        return ct;
      })
    );
  };

  const handleToggleBridge = () => {
    if (!bridgeClientRef.current) {
      bridgeClientRef.current = new NativeBridgeClient((connected, info) => {
        setBridgeConnected(connected);
        if (info) pushDiag(`BRIDGE: ${info}`);
      });
    }
    if (bridgeEnabled) {
      bridgeClientRef.current.disconnect();
      engineRef.current?.setNativeBridge(null, false);
      setBridgeEnabled(false);
      setBridgeConnected(false);
    } else {
      bridgeClientRef.current.connect('ws://127.0.0.1:9001');
      engineRef.current?.setNativeBridge(bridgeClientRef.current, true);
      setBridgeEnabled(true);
    }
  };

  const handlePrepareStems = async (deckId: DeckId) => {
    try {
      const label = await engineRef.current!.prepareStemsForDeck(
        deckId,
        stemProvider,
        onnxBytes,
        (pct, stage) => {
          setStemsProgress((prev) =>
            deckId === 0 ? [`${pct}%`, prev[1]] : [prev[0], `${pct}%`]
          );
          if (pct === 100) pushDiag(`Deck ${deckId === 0 ? 'A' : 'B'}: ${stage}`);
        }
      );
      setStemsReady((prev) => (deckId === 0 ? [true, prev[1]] : [prev[0], true]));
      setStemsProgress((prev) => (deckId === 0 ? [null, prev[1]] : [prev[0], null]));
      pushDiag(`Deck ${deckId === 0 ? 'A' : 'B'} stems ready (${label})`);
    } catch (err) {
      setStemsProgress((prev) => (deckId === 0 ? [null, prev[1]] : [prev[0], null]));
      pushDiag(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleToggleStem = (deckId: DeckId, idx: number) => {
    setStemEnabled((prev) => {
      const nextDeck = [...prev[deckId]] as [boolean, boolean, boolean, boolean];
      nextDeck[idx] = !nextDeck[idx];
      engineRef.current?.setStemEnable(deckId, idx, nextDeck[idx]);
      return deckId === 0 ? [nextDeck, prev[1]] : [prev[0], nextDeck];
    });
  };

  const handleStemPreset = (
    deckId: DeckId,
    preset: 'acapella' | 'instrumental' | 'voc_echo' | 'all'
  ) => {
    let next: [boolean, boolean, boolean, boolean] = [true, true, true, true];
    if (preset === 'acapella') next = [true, false, false, false];
    else if (preset === 'instrumental') next = [false, true, true, true];
    else if (preset === 'voc_echo') {
      next = [false, true, true, true];
      engineRef.current?.setDubEcho(true, 0.55, 0.65, deckId);
    }
    next.forEach((en, idx) => engineRef.current?.setStemEnable(deckId, idx, en));
    setStemEnabled((prev) => (deckId === 0 ? [next, prev[1]] : [prev[0], next]));
  };

  const handleToggleLoop = (deckId: DeckId, beats: number) => {
    setActiveLoopBeats((prev) => {
      const nextVal = prev[deckId] === beats ? null : beats;
      engineRef.current?.toggleLoop(deckId, nextVal ?? 0);
      return deckId === 0 ? [nextVal, prev[1]] : [prev[0], nextVal];
    });
  };

  const handleTriggerHotCue = (deckId: DeckId, slot: number) => {
    engineRef.current?.triggerHotCue(deckId, slot);
    setHotCues((prev) => {
      const nextDeck = [...prev[deckId]];
      nextDeck[slot] = true;
      return deckId === 0 ? [nextDeck, prev[1]] : [prev[0], nextDeck];
    });
  };

  const handleClearHotCue = (deckId: DeckId, slot: number) => {
    engineRef.current?.clearHotCue(deckId, slot);
    setHotCues((prev) => {
      const nextDeck = [...prev[deckId]];
      nextDeck[slot] = false;
      return deckId === 0 ? [nextDeck, prev[1]] : [prev[0], nextDeck];
    });
  };

  const handleUpdateFx = (patch: Partial<DeckFxState>) => {
    setFxState((prev) => {
      const next = { ...prev, ...patch };
      const targets: DeckId[] = fxTarget === 'AB' ? [0, 1] : fxTarget === 'A' ? [0] : [1];
      for (const d of targets) {
        if (patch.slipActive !== undefined || patch.slipDiv !== undefined) {
          engineRef.current?.setSlipRoll(next.slipActive, next.slipDiv, d);
        }
        if (patch.brakeActive !== undefined || patch.brakeDur !== undefined) {
          engineRef.current?.setVinylBrake(next.brakeActive, next.brakeDur, d);
        }
        if (
          patch.echoActive !== undefined ||
          patch.echoWet !== undefined ||
          patch.echoFeedback !== undefined
        ) {
          engineRef.current?.setDubEcho(next.echoActive, next.echoWet, next.echoFeedback, d);
        }
        if (patch.crushActive !== undefined || patch.crushMacro !== undefined) {
          engineRef.current?.setBitcrushSvf(next.crushActive, next.crushMacro, d);
        }
        if (
          patch.gaterActive !== undefined ||
          patch.gaterDiv !== undefined ||
          patch.gaterDepth !== undefined
        ) {
          engineRef.current?.setGater(next.gaterActive, next.gaterDiv, next.gaterDepth, d);
        }
      }
      return next;
    });
  };

  const handleConnectMidi = async () => {
    setErrorMsg(null);
    try {
      const res = await midiRef.current!.connect();
      setMidiDevice(res.connected ?? 'No MIDI device found');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSeqTogglePlay = (force?: boolean) => {
    void engineRef.current?.ensureResumed().then(() => {
      setSeqPlaying((prev) => {
        const next = force !== undefined ? force : !prev;
        if (next) seqStepRef.current = 0;
        return next;
      });
    });
  };

  const handleSeqSyncToDeck = () => {
    // Pick playing deck with higher volume, or fallback to whichever has a BPM
    const bpmA = tracks[0]?.bpm ? tracks[0].bpm * (1 + pitchPct[0] / 100) : null;
    const bpmB = tracks[1]?.bpm ? tracks[1].bpm * (1 + pitchPct[1] / 100) : null;
    const activeBpm =
      telemetry.decks[0].isPlaying && bpmA
        ? bpmA
        : telemetry.decks[1].isPlaying && bpmB
          ? bpmB
          : bpmA ?? bpmB;
    if (!activeBpm) return;
    const clamped = Math.max(60, Math.min(200, Math.round(activeBpm * 10) / 10));
    setSeqBpm(clamped);
    midiRef.current?.sendSequencerBpm(clamped);
    pushDiag(`TR-S Sequencer synced to ${clamped.toFixed(1)} BPM (0xEA sent to DJ-202)`);
  };

  const handleSeqTriggerVoice = (voiceIdx: number) => {
    void engineRef.current?.ensureResumed().then(() => {
      const ctx = engineRef.current?.audioContext;
      if (ctx) triggerDrumVoice(ctx, voiceIdx, seqLevelRef.current);
    });
  };

  // Refresh live MIDI callback ref on every render so hardware controls never see stale state
  midiCallbacksRef.current = {
    onPlayToggle: (deck) => {
      void engineRef.current?.ensureResumed().then(() => {
        engineRef.current?.togglePlay(deck);
      });
    },
    onCuePress: (deck, pressed) => {
      void engineRef.current?.ensureResumed().then(() => {
        engineRef.current?.triggerCue(pressed, deck);
      });
    },
    onSync: (deck) => handleSyncDeck(deck),
    onCueMonitorToggle: (deck) => {
      const cur = deck === 0 ? chARef.current.cueEnable : chBRef.current.cueEnable;
      handleChannelChange(deck, { cueEnable: !cur });
    },
    onVolume: (deck, val) => handleChannelChange(deck, { volume: val }),
    onPitch: (deck, ratio) => {
      engineRef.current?.setPitch(ratio, deck);
      const pct = (ratio - 1) * 100;
      setPitchPct((prev) => (deck === 0 ? [pct, prev[1]] : [prev[0], pct]));
    },
    onEq: (deck, band, val) => {
      if (band === 'high') handleChannelChange(deck, { eqHigh: val });
      else if (band === 'mid') handleChannelChange(deck, { eqMid: val });
      else handleChannelChange(deck, { eqLow: val });
    },
    onFilter: (deck, val) => {
      void engineRef.current?.ensureResumed();
      handleChannelChange(deck, { filter: val });
    },
    onGain: (deck, val) => handleChannelChange(deck, { gain: val }),
    onPlatterTouch: (deck, touched) => engineRef.current?.setScratchTouch(touched, deck),
    onPlatterJog: (deck, ticks) => {
      const sr = engineRef.current?.sampleRate ?? 48000;
      engineRef.current?.addScratchDelta(ticks * (sr / 260), deck);
    },
    onLoopToggle: (deck, beats) => handleToggleLoop(deck, beats),
    onHotCueTrigger: (deck, slot) => handleTriggerHotCue(deck, slot),
    onHotCueClear: (deck, slot) => handleClearHotCue(deck, slot),
    onCrossfader: (val) => {
      engineRef.current?.setCrossfader(val);
      setCrossfader(val);
    },
    onCueMix: (val) => {
      engineRef.current?.setCueMix(val);
      setCueMix(val);
    },
    onMasterGain: (val) => {
      engineRef.current?.setMasterGain(val);
      setMasterGain(val);
    },
    onFxTarget: (t) => setFxTarget(t),
    onFxToggle: (fx) => {
      const cur = fxStateRef.current;
      if (fx === 'slip') handleUpdateFx({ slipActive: !cur.slipActive });
      else if (fx === 'echo') handleUpdateFx({ echoActive: !cur.echoActive });
      else if (fx === 'crush') handleUpdateFx({ crushActive: !cur.crushActive });
      else if (fx === 'gater') handleUpdateFx({ gaterActive: !cur.gaterActive });
    },
    onFxBrakeHold: (active) => handleUpdateFx({ brakeActive: active }),
    onFxParam: (param, val) => {
      if (param === 'gain') handleUpdateFx({ echoWet: val });
      else if (param === 'echoFeedback') handleUpdateFx({ echoFeedback: val });
      else if (param === 'crushMacro') handleUpdateFx({ crushMacro: val });
      else if (param === 'gaterDepth') handleUpdateFx({ gaterDepth: val });
    },
    onSeqStartStop: (playing) => handleSeqTogglePlay(playing),
    onSeqSync: (enable) => {
      if (enable) handleSeqSyncToDeck();
    },
    onSeqCueToggle: () => setSeqCue((v) => !v),
    onSeqLevel: (val) => setSeqLevel(val),
    onSeqPad: (idx) => handleSeqTriggerVoice(idx),
    onLastMessage: (msg) => setMidiLastMsg(msg),
    onLearned: (action, key) => {
      setLearningAction(null);
      pushDiag(`MIDI LEARNED: ${action} <- ${key}`);
    },
  };

  return (
    <div className="min-h-screen bg-black text-slate-100 flex flex-col">
      {/* Top SobinMusic Header Bar */}
      <header className="border-b border-red-700 bg-black px-4 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="border border-red-600 px-2.5 py-1 text-xs font-bold tracking-widest text-white">
            $OB
          </div>
          <div>
            <span className="text-xs font-bold tracking-[0.2em] text-white uppercase">
              SOBINMUSIC DJ
            </span>
            <span className="ml-2 text-[10px] text-red-500 font-bold">
              SERATO-CLASS WASM ENGINE
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[10px]">
          <button
            type="button"
            onClick={() => {
              const demoA = createDemoBeatFile(124, 8, 'A');
              const demoB = createDemoBeatFile(126, 8, 'B');
              void handleLoadFile(demoA, 0).then((ok) => {
                if (ok) pushDiag('Loaded 124 BPM Demo Beat -> Deck A');
              });
              void handleLoadFile(demoB, 1).then((ok) => {
                if (ok) pushDiag('Loaded 126 BPM Demo Beat -> Deck B');
              });
            }}
            className="px-2 py-1 border border-cyan-500/70 bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500 hover:text-black font-bold uppercase flex items-center gap-1"
            title="Load synthesized 124/126 BPM demo tracks onto both decks for instant testing"
          >
            <Play className="h-3 w-3" />
            LOAD DEMO BEATS
          </button>

          <button
            type="button"
            onClick={() => setShowDiag((v) => !v)}
            className={`px-2 py-1 border font-bold uppercase flex items-center gap-1 ${
              diagLogs.some((l) => l.includes('ERROR'))
                ? 'border-red-500 bg-red-600 text-white'
                : showDiag
                  ? 'border-amber-400 bg-amber-500 text-black'
                  : 'border-zinc-700 text-zinc-300 hover:border-red-500'
            }`}
          >
            <Bug className="h-3 w-3" />
            LOG ({diagLogs.length})
          </button>

          <button
            type="button"
            onClick={() => void handleConnectMidi()}
            className={`px-2.5 py-1 border font-bold uppercase flex items-center gap-1.5 transition ${
              midiDevice && midiDevice !== 'No MIDI device found'
                ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                : 'border-red-600 bg-red-600/15 text-red-300 hover:bg-red-600 hover:text-white'
            }`}
          >
            <Cable className="h-3.5 w-3.5" />
            {midiDevice ? `MIDI: ${midiDevice}` : 'CONNECT ROLAND DJ-202'}
          </button>

          <button
            type="button"
            onClick={() => setShowMidiLearn((v) => !v)}
            className={`px-2 py-1 border font-bold uppercase flex items-center gap-1 ${
              showMidiLearn
                ? 'border-amber-500 bg-amber-500 text-black'
                : 'border-zinc-700 text-zinc-300 hover:border-red-500'
            }`}
          >
            <Sliders className="h-3 w-3" />
            MIDI LEARN
          </button>

          <button
            type="button"
            onClick={handleToggleBridge}
            className={`px-2 py-1 border font-bold uppercase flex items-center gap-1 ${
              bridgeConnected
                ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                : bridgeEnabled
                  ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                  : 'border-zinc-700 text-zinc-300 hover:border-red-500'
            }`}
            title="Mirror UI controls to local Rust ASIO/WASAPI bridge (ws://127.0.0.1:9001)"
          >
            <Radio className="h-3 w-3" />
            {bridgeConnected ? 'BRIDGE: WS OK' : bridgeEnabled ? 'BRIDGE: CONNECTING' : 'BRIDGE: OFF'}
          </button>

          <button
            type="button"
            onClick={() => setStemProvider((p) => (p === 'webgpu' ? 'wasm' : 'webgpu'))}
            className="px-2 py-1 border border-zinc-700 text-zinc-300 hover:border-cyan-400 font-bold uppercase flex items-center gap-1"
            title="Toggle Stem Inference Provider: WebGPU vs CPU (Wasm SIMD)"
          >
            <Cpu className="h-3 w-3 text-cyan-400" />
            EP: {stemProvider.toUpperCase()}
          </button>

          <label
            className={`cursor-pointer px-2 py-1 border font-bold uppercase ${
              onnxName
                ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                : 'border-zinc-700 text-zinc-400 hover:border-cyan-400'
            }`}
            title="Optional: Load a local 4-stem .onnx model for onnxruntime-web"
          >
            {onnxName ? `ONNX: ${onnxName.slice(0, 10)}` : '+ ONNX'}
            <input
              type="file"
              accept=".onnx"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  void f.arrayBuffer().then((buf) => {
                    setOnnxBytes(buf);
                    setOnnxName(f.name);
                    pushDiag(`Loaded ONNX model: ${f.name}`);
                  });
                }
              }}
            />
          </label>

          <button
            type="button"
            onClick={() => setShowFxStrip((v) => !v)}
            className={`px-2 py-1 border font-bold uppercase flex items-center gap-1 ${
              showFxStrip
                ? 'border-red-500 bg-red-600 text-white'
                : 'border-zinc-700 text-zinc-300 hover:border-red-500'
            }`}
          >
            <Sparkles className="h-3 w-3" />
            FX
          </button>

          <button
            type="button"
            onClick={() => setShowSeqStrip((v) => !v)}
            className={`px-2 py-1 border font-bold uppercase flex items-center gap-1 ${
              showSeqStrip
                ? 'border-amber-500 bg-amber-500 text-black'
                : 'border-zinc-700 text-zinc-300 hover:border-amber-500'
            }`}
          >
            SEQ
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !splitMono;
              setSplitMono(next);
              engineRef.current?.setSplitMono(next);
            }}
            className={`px-2 py-1 border font-bold uppercase flex items-center gap-1 ${
              splitMono
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                : 'border-zinc-700 text-zinc-300 hover:border-red-500'
            }`}
            title="Toggle Split-Mono (Left=Master, Right=Cue) for 2-Ch Windows WASAPI"
          >
            <Volume2 className="h-3 w-3" />
            {splitMono ? 'SPLIT-MONO' : `${engineRef.current.outputChannels}-CH OUT`}
          </button>

          <span
            className={`px-2 py-1 border font-bold flex items-center gap-1 ${
              isIsolated
                ? 'border-emerald-600 text-emerald-400'
                : 'border-rose-600 text-rose-400'
            }`}
          >
            {isIsolated ? <ShieldCheck className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />}
            {isIsolated ? 'SAB OK' : 'NO SAB'}
          </span>

          {engineReady && (
            <span className="px-2 py-1 border border-zinc-800 text-zinc-400">
              {telemetry.sampleRate} Hz
              {engineRef.current.getLatencyMs() !== null
                ? ` · ${engineRef.current.getLatencyMs()!.toFixed(1)}ms`
                : ''}
            </span>
          )}
        </div>
      </header>

      {/* Expanded MIDI Learn Bar */}
      {showMidiLearn && (
        <div className="border-b border-amber-600/70 bg-zinc-950 px-4 py-2 flex flex-col gap-2 text-[10px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-amber-400">
              {learningAction
                ? `MOVE CONTROL ON DJ-202 FOR: ${learningAction}`
                : 'PRE-MAPPED TO ROLAND DJ-202 — CLICK ANY TARGET BELOW TO REMAP:'}
            </span>
            <div className="flex items-center gap-2">
              {midiLastMsg && <span className="text-cyan-300">LAST: {midiLastMsg}</span>}
              <button
                type="button"
                onClick={() => {
                  midiRef.current?.resetBindings();
                  setLearningAction(null);
                  pushDiag('MIDI bindings reset to Roland DJ-202 hardware defaults');
                }}
                className="px-2 py-0.5 border border-red-700 text-red-400 hover:bg-red-600 hover:text-white"
              >
                RESET MAP
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            {MIDI_LEARN_GROUPS.map((group) => (
              <div key={group.label} className="flex flex-wrap items-center gap-1">
                <span className="text-[9px] font-bold text-zinc-500 w-36 shrink-0">
                  {group.label}
                </span>
                {group.actions.map((act) => (
                  <button
                    key={act}
                    type="button"
                    onClick={() => {
                      setLearningAction(act);
                      midiRef.current?.armLearn(act);
                    }}
                    className={`px-1.5 py-0.5 border text-[9px] ${
                      learningAction === act
                        ? 'border-amber-400 bg-amber-500 text-black font-bold'
                        : 'border-zinc-800 text-zinc-300 hover:border-amber-500'
                    }`}
                  >
                    {act.split('.')[1]}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="mx-3 mt-2 border border-red-500 bg-red-950/40 px-3 py-2 text-xs text-red-200">
          {errorMsg}
        </div>
      )}

      {showDiag && (
        <div className="mx-3 mt-2 border border-amber-500/70 bg-zinc-950 p-2.5 text-[11px] flex flex-col gap-1 max-h-40 overflow-y-auto">
          <div className="flex justify-between items-center border-b border-zinc-800 pb-1">
            <span className="font-bold text-amber-400">RUNTIME DIAGNOSTICS & ERROR LOG</span>
            <button
              type="button"
              onClick={() => setDiagLogs([])}
              className="text-[10px] text-zinc-400 hover:text-white"
            >
              CLEAR
            </button>
          </div>
          {diagLogs.length === 0 ? (
            <span className="text-emerald-400">No runtime errors detected.</span>
          ) : (
            diagLogs.map((log, i) => (
              <div
                key={i}
                className={log.includes('ERROR') ? 'text-red-400' : 'text-zinc-300'}
              >
                {log}
              </div>
            ))
          )}
        </div>
      )}

      {/* Main Workstation */}
      <main className="flex-1 p-3 flex flex-col gap-3 max-w-[1600px] w-full mx-auto">
        {/* Top Row: Deck A | Center Mixer | Deck B */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_270px_1fr] gap-3 items-stretch">
          <DeckPanel
            deckId={0}
            label="DECK A"
            accentColor="#ff002b"
            track={tracks[0]}
            telemetry={telemetry.decks[0]}
            sampleRate={telemetry.sampleRate}
            pitchPct={pitchPct[0]}
            pitchRange={pitchRange[0]}
            onLoadFile={handleLoadFile}
            onTogglePlay={() => {
              void engineRef.current?.ensureResumed().then(() => {
                engineRef.current?.togglePlay(0);
              });
            }}
            onCuePress={(pressed) => {
              void engineRef.current?.ensureResumed().then(() => {
                engineRef.current?.triggerCue(pressed, 0);
              });
            }}
            onSetCueHere={() => engineRef.current?.setCueHere(0)}
            onRtz={() => engineRef.current?.seekSeconds(0, 0)}
            onPitchChange={(pct) => {
              setPitchPct((p) => [pct, p[1]]);
              engineRef.current?.setPitch(1 + pct / 100, 0);
            }}
            onPitchRangeChange={(r) => {
              setPitchRange((pr) => [r, pr[1]]);
              const clamped = Math.max(-r, Math.min(r, pitchPct[0]));
              setPitchPct((p) => [clamped, p[1]]);
              engineRef.current?.setPitch(1 + clamped / 100, 0);
            }}
            canSync={Boolean(tracks[0]?.bpm && tracks[1]?.bpm)}
            onSync={() => handleSyncDeck(0)}
            onEditBpm={(bpm) => handleEditBpm(0, bpm)}
            stemsReady={stemsReady[0]}
            stemsProgress={stemsProgress[0]}
            stemEnabled={stemEnabled[0]}
            onPrepareStems={() => void handlePrepareStems(0)}
            onToggleStem={(idx) => handleToggleStem(0, idx)}
            onStemPreset={(p) => handleStemPreset(0, p)}
            activeLoopBeats={activeLoopBeats[0]}
            onToggleLoop={(b) => handleToggleLoop(0, b)}
            hotCues={hotCues[0]}
            onTriggerHotCue={(s) => handleTriggerHotCue(0, s)}
            onClearHotCue={(s) => handleClearHotCue(0, s)}
            onScratchStart={() => engineRef.current?.setScratchTouch(true, 0)}
            onScratchDelta={(d) => engineRef.current?.addScratchDelta(d, 0)}
            onScratchEnd={() => engineRef.current?.setScratchTouch(false, 0)}
          />

          <MixerPanel
            chA={chA}
            chB={chB}
            crossfader={crossfader}
            xfaderCurve={xfaderCurve}
            xfaderReverse={xfaderReverse}
            cueMix={cueMix}
            masterGain={masterGain}
            masterPeakL={telemetry.masterPeakL}
            masterPeakR={telemetry.masterPeakR}
            onChannelChange={handleChannelChange}
            onCrossfader={(v) => {
              setCrossfader(v);
              engineRef.current?.setCrossfader(v);
            }}
            onXfaderCurve={(v) => {
              setXfaderCurve(v);
              engineRef.current?.setXfaderCurve(v);
            }}
            onXfaderReverse={(rev) => {
              setXfaderReverse(rev);
              engineRef.current?.setXfaderReverse(rev);
            }}
            onCueMix={(v) => {
              setCueMix(v);
              engineRef.current?.setCueMix(v);
            }}
            onMasterGain={(v) => {
              setMasterGain(v);
              engineRef.current?.setMasterGain(v);
            }}
          />

          <DeckPanel
            deckId={1}
            label="DECK B"
            accentColor="#00d8ff"
            track={tracks[1]}
            telemetry={telemetry.decks[1]}
            sampleRate={telemetry.sampleRate}
            pitchPct={pitchPct[1]}
            pitchRange={pitchRange[1]}
            onLoadFile={handleLoadFile}
            onTogglePlay={() => {
              void engineRef.current?.ensureResumed().then(() => {
                engineRef.current?.togglePlay(1);
              });
            }}
            onCuePress={(pressed) => {
              void engineRef.current?.ensureResumed().then(() => {
                engineRef.current?.triggerCue(pressed, 1);
              });
            }}
            onSetCueHere={() => engineRef.current?.setCueHere(1)}
            onRtz={() => engineRef.current?.seekSeconds(0, 1)}
            onPitchChange={(pct) => {
              setPitchPct((p) => [p[0], pct]);
              engineRef.current?.setPitch(1 + pct / 100, 1);
            }}
            onPitchRangeChange={(r) => {
              setPitchRange((pr) => [pr[0], r]);
              const clamped = Math.max(-r, Math.min(r, pitchPct[1]));
              setPitchPct((p) => [p[0], clamped]);
              engineRef.current?.setPitch(1 + clamped / 100, 1);
            }}
            canSync={Boolean(tracks[0]?.bpm && tracks[1]?.bpm)}
            onSync={() => handleSyncDeck(1)}
            onEditBpm={(bpm) => handleEditBpm(1, bpm)}
            stemsReady={stemsReady[1]}
            stemsProgress={stemsProgress[1]}
            stemEnabled={stemEnabled[1]}
            onPrepareStems={() => void handlePrepareStems(1)}
            onToggleStem={(idx) => handleToggleStem(1, idx)}
            onStemPreset={(p) => handleStemPreset(1, p)}
            activeLoopBeats={activeLoopBeats[1]}
            onToggleLoop={(b) => handleToggleLoop(1, b)}
            hotCues={hotCues[1]}
            onTriggerHotCue={(s) => handleTriggerHotCue(1, s)}
            onClearHotCue={(s) => handleClearHotCue(1, s)}
            onScratchStart={() => engineRef.current?.setScratchTouch(true, 1)}
            onScratchDelta={(d) => engineRef.current?.addScratchDelta(d, 1)}
            onScratchEnd={() => engineRef.current?.setScratchTouch(false, 1)}
          />
        </div>

        {/* Middle: Stacked 60fps RGB Waveforms */}
        <section className="sob-box p-2 flex flex-col gap-1">
          <div className="flex items-center justify-between text-[10px] px-1 pb-1">
            <span className="font-bold tracking-widest text-red-500">
              RGB WAVEFORMS // LOW(R) MID(G) HIGH(B)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setZoomSec((z) => Math.max(4, z - 2))}
                className="border border-zinc-800 px-1.5 py-0.5 hover:border-red-500 text-zinc-300"
                title="Zoom In"
              >
                <ZoomIn className="h-3 w-3" />
              </button>
              <span className="text-zinc-500">{zoomSec}s</span>
              <button
                type="button"
                onClick={() => setZoomSec((z) => Math.min(40, z + 2))}
                className="border border-zinc-800 px-1.5 py-0.5 hover:border-red-500 text-zinc-300"
                title="Zoom Out"
              >
                <ZoomOut className="h-3 w-3" />
              </button>
            </div>
          </div>

          <RgbWaveformTrack
            rgbPeaks={tracks[0]?.rgbPeaks ?? null}
            playheadSec={telemetry.decks[0].playheadSec}
            durationSec={tracks[0]?.durationSec ?? 0}
            bpm={tracks[0]?.bpm}
            firstBeatSec={tracks[0]?.firstBeatSec}
            deckLabel="A"
            accentColor="#ff002b"
            zoomSec={zoomSec}
            onSeek={(sec) => engineRef.current?.seekSeconds(sec, 0)}
          />
          <RgbWaveformTrack
            rgbPeaks={tracks[1]?.rgbPeaks ?? null}
            playheadSec={telemetry.decks[1].playheadSec}
            durationSec={tracks[1]?.durationSec ?? 0}
            bpm={tracks[1]?.bpm}
            firstBeatSec={tracks[1]?.firstBeatSec}
            deckLabel="B"
            accentColor="#00d8ff"
            zoomSec={zoomSec}
            onSeek={(sec) => engineRef.current?.seekSeconds(sec, 1)}
          />
        </section>

        {/* Rust DSP FX Rack */}
        {showFxStrip && (
          <FxRackPanel
            target={fxTarget}
            onTargetChange={setFxTarget}
            fxState={fxState}
            onUpdateFx={handleUpdateFx}
          />
        )}

        {/* TR-S 16-Step Sequencer */}
        {showSeqStrip && (
          <SequencerPanel
            playing={seqPlaying}
            bpm={seqBpm}
            level={seqLevel}
            cueEnabled={seqCue}
            currentStep={seqStep}
            grid={seqGrid}
            onTogglePlay={() => handleSeqTogglePlay()}
            onBpmChange={(v) => {
              setSeqBpm(v);
              midiRef.current?.sendSequencerBpm(v);
            }}
            onSyncToDeck={handleSeqSyncToDeck}
            onLevelChange={setSeqLevel}
            onCueToggle={() => setSeqCue((v) => !v)}
            onToggleStep={(vIdx, sIdx) =>
              setSeqGrid((prev) =>
                prev.map((row, r) =>
                  r === vIdx ? row.map((cell, c) => (c === sIdx ? !cell : cell)) : row
                )
              )
            }
            onTriggerVoice={handleSeqTriggerVoice}
            onLoadPreset={(preset) =>
              setSeqGrid(SEQ_PRESETS[preset].map((row) => [...row]))
            }
          />
        )}

        {/* Bottom: Serato-style File Manager / Crate */}
        <FileManagerCrate
          tracks={crateTracks}
          activeDeckATrack={tracks[0]?.name}
          activeDeckBTrack={tracks[1]?.name}
          onAddFiles={addFilesToCrate}
          onLoadToDeck={(t, deck) => void handleLoadFile(t.file, deck)}
          onDeleteTrack={handleDeleteCrateTrack}
        />
      </main>
    </div>
  );
}

export default App;
