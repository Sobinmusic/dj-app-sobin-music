import { DeckId } from '../audio/audioEngine';

export type MidiAction =
  | 'deckA.play'
  | 'deckA.cue'
  | 'deckA.cueMonitor'
  | 'deckA.volume'
  | 'deckA.pitch'
  | 'deckA.eqHigh'
  | 'deckA.eqMid'
  | 'deckA.eqLow'
  | 'deckA.gain'
  | 'deckA.platterTouch'
  | 'deckA.platterJog'
  | 'deckB.play'
  | 'deckB.cue'
  | 'deckB.cueMonitor'
  | 'deckB.volume'
  | 'deckB.pitch'
  | 'deckB.eqHigh'
  | 'deckB.eqMid'
  | 'deckB.eqLow'
  | 'deckB.gain'
  | 'deckB.platterTouch'
  | 'deckB.platterJog'
  | 'mixer.crossfader'
  | 'mixer.cueMix'
  | 'mixer.masterGain';

export interface MidiHandlerCallbacks {
  onPlayToggle: (deck: DeckId) => void;
  onCuePress: (deck: DeckId, pressed: boolean) => void;
  onCueMonitorToggle: (deck: DeckId) => void;
  onVolume: (deck: DeckId, val01: number) => void;
  onPitch: (deck: DeckId, ratio: number) => void;
  onEq: (deck: DeckId, band: 'high' | 'mid' | 'low', val02: number) => void;
  onGain: (deck: DeckId, val02: number) => void;
  onPlatterTouch: (deck: DeckId, touched: boolean) => void;
  onPlatterJog: (deck: DeckId, ticks: number) => void;
  onCrossfader: (valNeg1To1: number) => void;
  onCueMix: (val01: number) => void;
  onMasterGain: (val02: number) => void;
  onLastMessage?: (summary: string) => void;
}

const STORAGE_KEY = 'sobinmusic_dj202_bindings_v1';

// Key format: `${statusType}:${channel}:${data1}` where statusType is 'cc' | 'note'
function makeKey(type: 'cc' | 'note', channel: number, data1: number): string {
  return `${type}:${channel}:${data1}`;
}

const DEFAULT_DJ202_MAP: Record<string, MidiAction> = {
  // Deck A (Channel 0)
  'note:0:11': 'deckA.play',
  'note:0:12': 'deckA.cue',
  'note:0:27': 'deckA.cueMonitor',
  'note:0:34': 'deckA.platterTouch',
  'note:0:35': 'deckA.platterTouch',
  'cc:0:34': 'deckA.platterJog',
  'cc:0:33': 'deckA.platterJog',
  'cc:0:19': 'deckA.volume',
  'cc:0:9': 'deckA.pitch',
  'cc:0:7': 'deckA.eqHigh',
  'cc:0:11': 'deckA.eqMid',
  'cc:0:15': 'deckA.eqLow',
  'cc:0:22': 'deckA.gain',

  // Deck B (Channel 1)
  'note:1:11': 'deckB.play',
  'note:1:12': 'deckB.cue',
  'note:1:27': 'deckB.cueMonitor',
  'note:1:34': 'deckB.platterTouch',
  'note:1:35': 'deckB.platterTouch',
  'cc:1:34': 'deckB.platterJog',
  'cc:1:33': 'deckB.platterJog',
  'cc:1:19': 'deckB.volume',
  'cc:1:9': 'deckB.pitch',
  'cc:1:7': 'deckB.eqHigh',
  'cc:1:11': 'deckB.eqMid',
  'cc:1:15': 'deckB.eqLow',
  'cc:1:22': 'deckB.gain',

  // Mixer (Channel 6 = 0xB6)
  'cc:6:8': 'mixer.crossfader',
  'cc:6:10': 'mixer.cueMix',
  'cc:6:12': 'mixer.masterGain',
};

export class RolandDj202Midi {
  private access: MIDIAccess | null = null;
  private activeInput: MIDIInput | null = null;
  private activeOutput: MIDIOutput | null = null;
  private bindings: Record<string, MidiAction>;
  private learnTarget: MidiAction | null = null;
  private callbacks: MidiHandlerCallbacks;
  private lastLedSend = 0;

  constructor(callbacks: MidiHandlerCallbacks) {
    this.callbacks = callbacks;
    this.bindings = { ...DEFAULT_DJ202_MAP };
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        Object.assign(this.bindings, JSON.parse(saved));
      }
    } catch {
      // Ignore storage errors
    }
  }

  public get isSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
  }

  public get connectedDeviceName(): string | null {
    return this.activeInput?.name ?? null;
  }

  public armLearn(action: MidiAction | null): void {
    this.learnTarget = action;
  }

  public resetBindings(): void {
    this.bindings = { ...DEFAULT_DJ202_MAP };
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }

  public async connect(): Promise<{ inputs: string[]; connected: string | null }> {
    if (!this.isSupported) {
      throw new Error('Web MIDI API is not supported in this browser (use Chrome or Edge).');
    }

    this.access = await navigator.requestMIDIAccess({ sysex: false });
    const inputs = Array.from(this.access.inputs.values());
    const outputs = Array.from(this.access.outputs.values());

    // Prefer Roland DJ-202 if present, otherwise first available port
    const djInput =
      inputs.find((i) => /dj-?202|roland/i.test(i.name ?? '')) ?? inputs[0] ?? null;
    const djOutput =
      outputs.find((o) => /dj-?202|roland/i.test(o.name ?? '')) ?? outputs[0] ?? null;

    if (this.activeInput) {
      this.activeInput.onmidimessage = null;
    }
    this.activeInput = djInput;
    this.activeOutput = djOutput;

    if (this.activeInput) {
      this.activeInput.onmidimessage = (e) => this.handleMessage(e);
    }

    return {
      inputs: inputs.map((i) => i.name ?? i.id),
      connected: this.activeInput?.name ?? null,
    };
  }

  private handleMessage(event: MIDIMessageEvent): void {
    const data = event.data;
    if (!data || data.length < 2) return;

    const status = data[0];
    const msgType = status & 0xf0;
    const channel = status & 0x0f;
    const data1 = data[1];
    const data2 = data.length > 2 ? data[2] : 0;

    let keyType: 'cc' | 'note' | null = null;
    let isNoteOn = false;

    if (msgType === 0xb0) {
      keyType = 'cc';
    } else if (msgType === 0x90) {
      keyType = 'note';
      isNoteOn = data2 > 0;
    } else if (msgType === 0x80) {
      keyType = 'note';
      isNoteOn = false;
    } else {
      return;
    }

    const key = makeKey(keyType, channel, data1);
    this.callbacks.onLastMessage?.(`${key} val=${data2}`);

    if (this.learnTarget) {
      this.bindings[key] = this.learnTarget;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.bindings));
      } catch {
        // Ignore
      }
      this.learnTarget = null;
      return;
    }

    const action = this.bindings[key];
    if (!action) return;

    this.dispatchAction(action, keyType, isNoteOn, data2);
  }

  private dispatchAction(
    action: MidiAction,
    keyType: 'cc' | 'note',
    isNoteOn: boolean,
    val: number
  ): void {
    const norm01 = val / 127;
    const norm02 = (val / 127) * 2;
    const normNeg1To1 = (val / 127) * 2 - 1;

    switch (action) {
      case 'deckA.play':
        if (keyType === 'note' && isNoteOn) this.callbacks.onPlayToggle(0);
        break;
      case 'deckB.play':
        if (keyType === 'note' && isNoteOn) this.callbacks.onPlayToggle(1);
        break;
      case 'deckA.cue':
        this.callbacks.onCuePress(0, isNoteOn);
        break;
      case 'deckB.cue':
        this.callbacks.onCuePress(1, isNoteOn);
        break;
      case 'deckA.cueMonitor':
        if (isNoteOn) this.callbacks.onCueMonitorToggle(0);
        break;
      case 'deckB.cueMonitor':
        if (isNoteOn) this.callbacks.onCueMonitorToggle(1);
        break;
      case 'deckA.platterTouch':
        this.callbacks.onPlatterTouch(0, isNoteOn);
        break;
      case 'deckB.platterTouch':
        this.callbacks.onPlatterTouch(1, isNoteOn);
        break;
      case 'deckA.platterJog': {
        const ticks = val >= 64 ? val - 128 : val; // relative 2's complement / >64 backward or <64 forward
        // Standard DJ-202 relative: >64 forward (val-64), <64 backward (val-64) or 1..63 / 65..127
        const rel = val > 64 ? val - 64 : val < 64 ? val - 64 : 0;
        void ticks;
        if (rel !== 0) this.callbacks.onPlatterJog(0, rel);
        break;
      }
      case 'deckB.platterJog': {
        const rel = val > 64 ? val - 64 : val < 64 ? val - 64 : 0;
        if (rel !== 0) this.callbacks.onPlatterJog(1, rel);
        break;
      }
      case 'deckA.volume':
        this.callbacks.onVolume(0, norm01 * 1.15);
        break;
      case 'deckB.volume':
        this.callbacks.onVolume(1, norm01 * 1.15);
        break;
      case 'deckA.pitch':
        this.callbacks.onPitch(0, 1 + normNeg1To1 * 0.08);
        break;
      case 'deckB.pitch':
        this.callbacks.onPitch(1, 1 + normNeg1To1 * 0.08);
        break;
      case 'deckA.eqHigh':
        this.callbacks.onEq(0, 'high', norm02);
        break;
      case 'deckA.eqMid':
        this.callbacks.onEq(0, 'mid', norm02);
        break;
      case 'deckA.eqLow':
        this.callbacks.onEq(0, 'low', norm02);
        break;
      case 'deckB.eqHigh':
        this.callbacks.onEq(1, 'high', norm02);
        break;
      case 'deckB.eqMid':
        this.callbacks.onEq(1, 'mid', norm02);
        break;
      case 'deckB.eqLow':
        this.callbacks.onEq(1, 'low', norm02);
        break;
      case 'deckA.gain':
        this.callbacks.onGain(0, norm02);
        break;
      case 'deckB.gain':
        this.callbacks.onGain(1, norm02);
        break;
      case 'mixer.crossfader':
        this.callbacks.onCrossfader(normNeg1To1);
        break;
      case 'mixer.cueMix':
        this.callbacks.onCueMix(norm01);
        break;
      case 'mixer.masterGain':
        this.callbacks.onMasterGain(norm02);
        break;
    }
  }

  /**
   * Sends bidirectional LED & VU feedback to the Roland DJ-202 (throttled ~25fps).
   */
  public syncLeds(state: {
    deckAPlaying: boolean;
    deckBPlaying: boolean;
    deckACue: boolean;
    deckBCue: boolean;
    peakA: number;
    peakB: number;
  }): void {
    if (!this.activeOutput) return;
    const now = performance.now();
    if (now - this.lastLedSend < 40) return;
    this.lastLedSend = now;

    try {
      // Play LEDs (Ch 0/1 Note 0x0B)
      this.activeOutput.send([0x90, 0x0b, state.deckAPlaying ? 0x7f : 0x00]);
      this.activeOutput.send([0x91, 0x0b, state.deckBPlaying ? 0x7f : 0x00]);
      // Headphone Cue LEDs (Ch 0/1 Note 0x1B)
      this.activeOutput.send([0x90, 0x1b, state.deckACue ? 0x7f : 0x00]);
      this.activeOutput.send([0x91, 0x1b, state.deckBCue ? 0x7f : 0x00]);
      // Channel VU meters (Ch 0/1 CC 0x1F)
      this.activeOutput.send([0xb0, 0x1f, Math.min(127, Math.round(state.peakA * 127))]);
      this.activeOutput.send([0xb1, 0x1f, Math.min(127, Math.round(state.peakB * 127))]);
    } catch {
      // Ignore transient MIDI send errors on unplug
    }
  }
}
