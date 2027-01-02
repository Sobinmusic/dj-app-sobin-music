import { DeckId } from '../audio/audioEngine';

export type MidiAction =
  // Deck A
  | 'deckA.play'
  | 'deckA.cue'
  | 'deckA.sync'
  | 'deckA.cueMonitor'
  | 'deckA.volume'
  | 'deckA.pitch'
  | 'deckA.eqHigh'
  | 'deckA.eqMid'
  | 'deckA.eqLow'
  | 'deckA.filter'
  | 'deckA.gain'
  | 'deckA.platterTouch'
  | 'deckA.platterJog'
  | 'deckA.loopHalf'
  | 'deckA.loop1'
  | 'deckA.loop2'
  | 'deckA.loop4'
  | 'deckA.loop8'
  | 'deckA.loop16'
  | 'deckA.loopQuarter'
  | 'deckA.loopEighth'
  | 'deckA.hotCue1'
  | 'deckA.hotCue2'
  | 'deckA.hotCue3'
  | 'deckA.hotCue4'
  | 'deckA.hotCue5'
  | 'deckA.hotCue6'
  | 'deckA.hotCue7'
  | 'deckA.hotCue8'
  | 'deckA.hotCueClear1'
  | 'deckA.hotCueClear2'
  | 'deckA.hotCueClear3'
  | 'deckA.hotCueClear4'
  | 'deckA.hotCueClear5'
  | 'deckA.hotCueClear6'
  | 'deckA.hotCueClear7'
  | 'deckA.hotCueClear8'
  // Deck B
  | 'deckB.play'
  | 'deckB.cue'
  | 'deckB.sync'
  | 'deckB.cueMonitor'
  | 'deckB.volume'
  | 'deckB.pitch'
  | 'deckB.eqHigh'
  | 'deckB.eqMid'
  | 'deckB.eqLow'
  | 'deckB.filter'
  | 'deckB.gain'
  | 'deckB.platterTouch'
  | 'deckB.platterJog'
  | 'deckB.loopHalf'
  | 'deckB.loop1'
  | 'deckB.loop2'
  | 'deckB.loop4'
  | 'deckB.loop8'
  | 'deckB.loop16'
  | 'deckB.loopQuarter'
  | 'deckB.loopEighth'
  | 'deckB.hotCue1'
  | 'deckB.hotCue2'
  | 'deckB.hotCue3'
  | 'deckB.hotCue4'
  | 'deckB.hotCue5'
  | 'deckB.hotCue6'
  | 'deckB.hotCue7'
  | 'deckB.hotCue8'
  | 'deckB.hotCueClear1'
  | 'deckB.hotCueClear2'
  | 'deckB.hotCueClear3'
  | 'deckB.hotCueClear4'
  | 'deckB.hotCueClear5'
  | 'deckB.hotCueClear6'
  | 'deckB.hotCueClear7'
  | 'deckB.hotCueClear8'
  // Mixer
  | 'mixer.crossfader'
  | 'mixer.cueMix'
  | 'mixer.masterGain'
  // FX Rack
  | 'fx.targetA'
  | 'fx.targetB'
  | 'fx.targetAB'
  | 'fx.slipToggle'
  | 'fx.brakeHold'
  | 'fx.echoToggle'
  | 'fx.crushToggle'
  | 'fx.gaterToggle'
  | 'fx.gain'
  | 'fx.echoFeedback'
  | 'fx.crushMacro'
  | 'fx.gaterDepth'
  // Sequencer / TR-S
  | 'seq.startStop'
  | 'seq.sync'
  | 'seq.syncOff'
  | 'seq.cueToggle'
  | 'seq.level'
  | 'seq.pad1'
  | 'seq.pad2'
  | 'seq.pad3'
  | 'seq.pad4';

export interface MidiHandlerCallbacks {
  onPlayToggle: (deck: DeckId) => void;
  onCuePress: (deck: DeckId, pressed: boolean) => void;
  onSync: (deck: DeckId) => void;
  onCueMonitorToggle: (deck: DeckId) => void;
  onVolume: (deck: DeckId, val01: number) => void;
  onPitch: (deck: DeckId, ratio: number) => void;
  onEq: (deck: DeckId, band: 'high' | 'mid' | 'low', val02: number) => void;
  onFilter: (deck: DeckId, valNeg1To1: number) => void;
  onGain: (deck: DeckId, val02: number) => void;
  onPlatterTouch: (deck: DeckId, touched: boolean) => void;
  onPlatterJog: (deck: DeckId, ticks: number) => void;
  onLoopToggle: (deck: DeckId, beats: number) => void;
  onHotCueTrigger: (deck: DeckId, slot: number) => void;
  onHotCueClear: (deck: DeckId, slot: number) => void;
  onCrossfader: (valNeg1To1: number) => void;
  onCueMix: (val01: number) => void;
  onMasterGain: (val02: number) => void;
  onFxTarget: (target: 'A' | 'B' | 'AB') => void;
  onFxToggle: (fx: 'slip' | 'echo' | 'crush' | 'gater') => void;
  onFxBrakeHold: (active: boolean) => void;
  onFxParam: (param: 'gain' | 'echoFeedback' | 'crushMacro' | 'gaterDepth', val01: number) => void;
  onSeqStartStop: (playing?: boolean) => void;
  onSeqSync: (enable: boolean) => void;
  onSeqCueToggle: () => void;
  onSeqLevel: (val01: number) => void;
  onSeqPad: (voiceIdx: number) => void;
  onLastMessage?: (summary: string) => void;
  onLearned?: (action: MidiAction, key: string) => void;
}

const STORAGE_KEY = 'sobinmusic_dj202_bindings_v2';

// Roland DJ-202 sends 14-bit LSB companion CCs right after MSB CCs.
// Ignoring LSBs avoids double-firing and prevents MIDI Learn from binding the jitter byte.
const DJ202_LSB_CCS = new Set<string>([
  'cc:0:52', // Deck A Trim LSB
  'cc:0:53', // Deck A EQ Hi LSB
  'cc:0:54', // Deck A EQ Mid LSB
  'cc:0:55', // Deck A EQ Low LSB
  'cc:0:58', // Deck A Volume LSB
  'cc:0:59', // Deck A Tempo LSB
  'cc:1:52', // Deck B Trim LSB
  'cc:1:53', // Deck B EQ Hi LSB
  'cc:1:54', // Deck B EQ Mid LSB
  'cc:1:55', // Deck B EQ Low LSB
  'cc:1:58', // Deck B Volume LSB
  'cc:1:59', // Deck B Tempo LSB
  'cc:15:88', // Crossfader LSB
]);

function makeKey(type: 'cc' | 'note', channel: number, data1: number): string {
  return `${type}:${channel}:${data1}`;
}

/**
 * Verified Roland DJ-202 hardware MIDI defaults (channels are 0-indexed: Ch1=0, Ch2=1, Pads=4/5, FX=8/9, Mixer/Seq=15).
 */
const DEFAULT_DJ202_MAP: Record<string, MidiAction> = {
  // === Deck A (Channel 0 / 0x90, 0xB0) ===
  'note:0:0': 'deckA.play',
  'note:0:1': 'deckA.cue',
  'note:0:2': 'deckA.sync',
  'note:0:6': 'deckA.platterTouch',
  'cc:0:6': 'deckA.platterJog',
  'note:0:27': 'deckA.cueMonitor',
  'cc:0:9': 'deckA.pitch',
  'cc:0:22': 'deckA.gain',
  'cc:0:23': 'deckA.eqHigh',
  'cc:0:24': 'deckA.eqMid',
  'cc:0:25': 'deckA.eqLow',
  'cc:0:26': 'deckA.filter',
  'cc:0:28': 'deckA.volume',

  // === Deck B (Channel 1 / 0x91, 0xB1) ===
  'note:1:0': 'deckB.play',
  'note:1:1': 'deckB.cue',
  'note:1:2': 'deckB.sync',
  'note:1:6': 'deckB.platterTouch',
  'cc:1:6': 'deckB.platterJog',
  'note:1:27': 'deckB.cueMonitor',
  'cc:1:9': 'deckB.pitch',
  'cc:1:22': 'deckB.gain',
  'cc:1:23': 'deckB.eqHigh',
  'cc:1:24': 'deckB.eqMid',
  'cc:1:25': 'deckB.eqLow',
  'cc:1:26': 'deckB.filter',
  'cc:1:28': 'deckB.volume',

  // === Deck A Performance Pads (Channel 4 / 0x94) ===
  // Hot Cue Set/Jump (Pads 1..8)
  'note:4:1': 'deckA.hotCue1',
  'note:4:2': 'deckA.hotCue2',
  'note:4:3': 'deckA.hotCue3',
  'note:4:4': 'deckA.hotCue4',
  'note:4:5': 'deckA.hotCue5',
  'note:4:6': 'deckA.hotCue6',
  'note:4:7': 'deckA.hotCue7',
  'note:4:8': 'deckA.hotCue8',
  // Hot Cue Delete (Shift + Pads 1..8)
  'note:4:9': 'deckA.hotCueClear1',
  'note:4:10': 'deckA.hotCueClear2',
  'note:4:11': 'deckA.hotCueClear3',
  'note:4:12': 'deckA.hotCueClear4',
  'note:4:13': 'deckA.hotCueClear5',
  'note:4:14': 'deckA.hotCueClear6',
  'note:4:15': 'deckA.hotCueClear7',
  'note:4:16': 'deckA.hotCueClear8',
  // Auto-Loop Pads (Pads 1..8 in Loop mode: 1/8..16 beats)
  'note:4:17': 'deckA.loopEighth',
  'note:4:18': 'deckA.loopQuarter',
  'note:4:19': 'deckA.loopHalf',
  'note:4:20': 'deckA.loop1',
  'note:4:21': 'deckA.loop2',
  'note:4:22': 'deckA.loop4',
  'note:4:23': 'deckA.loop8',
  'note:4:24': 'deckA.loop16',
  // Roll / Slip Pads -> Slip Roll & Brake FX
  'note:4:25': 'fx.slipToggle',
  'note:4:26': 'fx.brakeHold',
  'note:4:27': 'fx.gaterToggle',
  'note:4:28': 'fx.echoToggle',
  // Sampler / TR-S Pads (Pads 1..4)
  'note:4:33': 'seq.pad1',
  'note:4:34': 'seq.pad2',
  'note:4:35': 'seq.pad3',
  'note:4:36': 'seq.pad4',

  // === Deck B Performance Pads (Channel 5 / 0x95) ===
  'note:5:1': 'deckB.hotCue1',
  'note:5:2': 'deckB.hotCue2',
  'note:5:3': 'deckB.hotCue3',
  'note:5:4': 'deckB.hotCue4',
  'note:5:5': 'deckB.hotCue5',
  'note:5:6': 'deckB.hotCue6',
  'note:5:7': 'deckB.hotCue7',
  'note:5:8': 'deckB.hotCue8',
  'note:5:9': 'deckB.hotCueClear1',
  'note:5:10': 'deckB.hotCueClear2',
  'note:5:11': 'deckB.hotCueClear3',
  'note:5:12': 'deckB.hotCueClear4',
  'note:5:13': 'deckB.hotCueClear5',
  'note:5:14': 'deckB.hotCueClear6',
  'note:5:15': 'deckB.hotCueClear7',
  'note:5:16': 'deckB.hotCueClear8',
  'note:5:17': 'deckB.loopEighth',
  'note:5:18': 'deckB.loopQuarter',
  'note:5:19': 'deckB.loopHalf',
  'note:5:20': 'deckB.loop1',
  'note:5:21': 'deckB.loop2',
  'note:5:22': 'deckB.loop4',
  'note:5:23': 'deckB.loop8',
  'note:5:24': 'deckB.loop16',
  'note:5:25': 'fx.slipToggle',
  'note:5:26': 'fx.brakeHold',
  'note:5:27': 'fx.gaterToggle',
  'note:5:28': 'fx.echoToggle',
  'note:5:33': 'seq.pad1',
  'note:5:34': 'seq.pad2',
  'note:5:35': 'seq.pad3',
  'note:5:36': 'seq.pad4',

  // === FX Units (Channel 8 = Deck A FX, Channel 9 = Deck B FX) ===
  'note:8:0': 'fx.slipToggle',
  'note:8:1': 'fx.echoToggle',
  'note:8:2': 'fx.crushToggle',
  'note:8:4': 'fx.gaterToggle',
  'cc:8:0': 'fx.gain',
  'cc:8:1': 'fx.echoFeedback',
  'cc:8:2': 'fx.crushMacro',
  'note:9:0': 'fx.slipToggle',
  'note:9:1': 'fx.echoToggle',
  'note:9:2': 'fx.crushToggle',
  'note:9:4': 'fx.gaterToggle',
  'cc:9:0': 'fx.gain',
  'cc:9:1': 'fx.echoFeedback',
  'cc:9:2': 'fx.crushMacro',

  // === Global Mixer & TR-S Sequencer (Channel 15 / 0x9F, 0xBF) ===
  'cc:15:8': 'mixer.crossfader',
  'cc:15:13': 'mixer.cueMix',
  'cc:15:14': 'mixer.masterGain',
  'cc:15:26': 'seq.level',
  'note:15:29': 'seq.cueToggle',
  'note:15:83': 'seq.sync',
  'note:15:85': 'seq.syncOff',
};

export interface MidiLearnGroup {
  label: string;
  actions: MidiAction[];
}

export const MIDI_LEARN_GROUPS: MidiLearnGroup[] = [
  {
    label: 'DECK A',
    actions: [
      'deckA.play',
      'deckA.cue',
      'deckA.sync',
      'deckA.cueMonitor',
      'deckA.platterTouch',
      'deckA.platterJog',
      'deckA.pitch',
      'deckA.volume',
      'deckA.gain',
      'deckA.eqHigh',
      'deckA.eqMid',
      'deckA.eqLow',
      'deckA.filter',
    ],
  },
  {
    label: 'DECK A LOOPS & HOT CUES',
    actions: [
      'deckA.loopHalf',
      'deckA.loop1',
      'deckA.loop2',
      'deckA.loop4',
      'deckA.loop8',
      'deckA.hotCue1',
      'deckA.hotCue2',
      'deckA.hotCue3',
      'deckA.hotCue4',
      'deckA.hotCue5',
      'deckA.hotCue6',
      'deckA.hotCue7',
      'deckA.hotCue8',
    ],
  },
  {
    label: 'DECK B',
    actions: [
      'deckB.play',
      'deckB.cue',
      'deckB.sync',
      'deckB.cueMonitor',
      'deckB.platterTouch',
      'deckB.platterJog',
      'deckB.pitch',
      'deckB.volume',
      'deckB.gain',
      'deckB.eqHigh',
      'deckB.eqMid',
      'deckB.eqLow',
      'deckB.filter',
    ],
  },
  {
    label: 'DECK B LOOPS & HOT CUES',
    actions: [
      'deckB.loopHalf',
      'deckB.loop1',
      'deckB.loop2',
      'deckB.loop4',
      'deckB.loop8',
      'deckB.hotCue1',
      'deckB.hotCue2',
      'deckB.hotCue3',
      'deckB.hotCue4',
      'deckB.hotCue5',
      'deckB.hotCue6',
      'deckB.hotCue7',
      'deckB.hotCue8',
    ],
  },
  {
    label: 'MIXER & FX RACK',
    actions: [
      'mixer.crossfader',
      'mixer.cueMix',
      'mixer.masterGain',
      'fx.targetA',
      'fx.targetB',
      'fx.targetAB',
      'fx.slipToggle',
      'fx.brakeHold',
      'fx.echoToggle',
      'fx.crushToggle',
      'fx.gaterToggle',
      'fx.gain',
      'fx.echoFeedback',
      'fx.crushMacro',
      'fx.gaterDepth',
    ],
  },
  {
    label: 'TR-S SEQUENCER',
    actions: [
      'seq.startStop',
      'seq.sync',
      'seq.cueToggle',
      'seq.level',
      'seq.pad1',
      'seq.pad2',
      'seq.pad3',
      'seq.pad4',
    ],
  },
];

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

  public getBindingCount(): number {
    return Object.keys(this.bindings).length;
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
    if (!data || data.length === 0) return;

    const status = data[0];

    // System Real-Time messages from DJ-202 TR-S Sequencer
    if (status === 0xfa || status === 0xfb) {
      this.callbacks.onLastMessage?.('rt:START');
      this.callbacks.onSeqStartStop(true);
      return;
    }
    if (status === 0xfc) {
      this.callbacks.onLastMessage?.('rt:STOP');
      this.callbacks.onSeqStartStop(false);
      return;
    }
    if (status === 0xf8 || data.length < 2) {
      // Ignore 24ppqn clock spam
      return;
    }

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

    // Ignore 14-bit LSB companion bytes so MSB controls aren't clobbered
    if (DJ202_LSB_CCS.has(key)) return;

    this.callbacks.onLastMessage?.(`${key} val=${data2}`);

    if (this.learnTarget) {
      // Only learn on Note On (not release) for buttons
      if (keyType === 'note' && !isNoteOn) return;
      const target = this.learnTarget;
      this.bindings[key] = target;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.bindings));
      } catch {
        // Ignore
      }
      this.learnTarget = null;
      this.callbacks.onLearned?.(target, key);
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
    const pressedEdge = keyType === 'note' ? isNoteOn : val >= 64;

    switch (action) {
      // Transport
      case 'deckA.play':
        if (pressedEdge) this.callbacks.onPlayToggle(0);
        break;
      case 'deckB.play':
        if (pressedEdge) this.callbacks.onPlayToggle(1);
        break;
      case 'deckA.cue':
        this.callbacks.onCuePress(0, isNoteOn);
        break;
      case 'deckB.cue':
        this.callbacks.onCuePress(1, isNoteOn);
        break;
      case 'deckA.sync':
        if (pressedEdge) this.callbacks.onSync(0);
        break;
      case 'deckB.sync':
        if (pressedEdge) this.callbacks.onSync(1);
        break;
      case 'deckA.cueMonitor':
        if (pressedEdge) this.callbacks.onCueMonitorToggle(0);
        break;
      case 'deckB.cueMonitor':
        if (pressedEdge) this.callbacks.onCueMonitorToggle(1);
        break;

      // Platter / DJ Disc
      case 'deckA.platterTouch':
        this.callbacks.onPlatterTouch(0, isNoteOn);
        break;
      case 'deckB.platterTouch':
        this.callbacks.onPlatterTouch(1, isNoteOn);
        break;
      case 'deckA.platterJog': {
        const rel = val - 64;
        if (rel !== 0) this.callbacks.onPlatterJog(0, rel);
        break;
      }
      case 'deckB.platterJog': {
        const rel = val - 64;
        if (rel !== 0) this.callbacks.onPlatterJog(1, rel);
        break;
      }

      // Channel strips & EQ / Filter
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
      case 'deckA.filter':
        this.callbacks.onFilter(0, normNeg1To1);
        break;
      case 'deckB.filter':
        this.callbacks.onFilter(1, normNeg1To1);
        break;
      case 'deckA.gain':
        this.callbacks.onGain(0, norm02);
        break;
      case 'deckB.gain':
        this.callbacks.onGain(1, norm02);
        break;

      // Auto-Loops (Deck A)
      case 'deckA.loopEighth':
        if (pressedEdge) this.callbacks.onLoopToggle(0, 0.125);
        break;
      case 'deckA.loopQuarter':
        if (pressedEdge) this.callbacks.onLoopToggle(0, 0.25);
        break;
      case 'deckA.loopHalf':
        if (pressedEdge) this.callbacks.onLoopToggle(0, 0.5);
        break;
      case 'deckA.loop1':
        if (pressedEdge) this.callbacks.onLoopToggle(0, 1);
        break;
      case 'deckA.loop2':
        if (pressedEdge) this.callbacks.onLoopToggle(0, 2);
        break;
      case 'deckA.loop4':
        if (pressedEdge) this.callbacks.onLoopToggle(0, 4);
        break;
      case 'deckA.loop8':
        if (pressedEdge) this.callbacks.onLoopToggle(0, 8);
        break;
      case 'deckA.loop16':
        if (pressedEdge) this.callbacks.onLoopToggle(0, 16);
        break;

      // Auto-Loops (Deck B)
      case 'deckB.loopEighth':
        if (pressedEdge) this.callbacks.onLoopToggle(1, 0.125);
        break;
      case 'deckB.loopQuarter':
        if (pressedEdge) this.callbacks.onLoopToggle(1, 0.25);
        break;
      case 'deckB.loopHalf':
        if (pressedEdge) this.callbacks.onLoopToggle(1, 0.5);
        break;
      case 'deckB.loop1':
        if (pressedEdge) this.callbacks.onLoopToggle(1, 1);
        break;
      case 'deckB.loop2':
        if (pressedEdge) this.callbacks.onLoopToggle(1, 2);
        break;
      case 'deckB.loop4':
        if (pressedEdge) this.callbacks.onLoopToggle(1, 4);
        break;
      case 'deckB.loop8':
        if (pressedEdge) this.callbacks.onLoopToggle(1, 8);
        break;
      case 'deckB.loop16':
        if (pressedEdge) this.callbacks.onLoopToggle(1, 16);
        break;

      // Hot Cues (Deck A & B)
      case 'deckA.hotCue1':
      case 'deckA.hotCue2':
      case 'deckA.hotCue3':
      case 'deckA.hotCue4':
      case 'deckA.hotCue5':
      case 'deckA.hotCue6':
      case 'deckA.hotCue7':
      case 'deckA.hotCue8':
        if (pressedEdge) this.callbacks.onHotCueTrigger(0, Number(action.slice(-1)) - 1);
        break;
      case 'deckA.hotCueClear1':
      case 'deckA.hotCueClear2':
      case 'deckA.hotCueClear3':
      case 'deckA.hotCueClear4':
      case 'deckA.hotCueClear5':
      case 'deckA.hotCueClear6':
      case 'deckA.hotCueClear7':
      case 'deckA.hotCueClear8':
        if (pressedEdge) this.callbacks.onHotCueClear(0, Number(action.slice(-1)) - 1);
        break;
      case 'deckB.hotCue1':
      case 'deckB.hotCue2':
      case 'deckB.hotCue3':
      case 'deckB.hotCue4':
      case 'deckB.hotCue5':
      case 'deckB.hotCue6':
      case 'deckB.hotCue7':
      case 'deckB.hotCue8':
        if (pressedEdge) this.callbacks.onHotCueTrigger(1, Number(action.slice(-1)) - 1);
        break;
      case 'deckB.hotCueClear1':
      case 'deckB.hotCueClear2':
      case 'deckB.hotCueClear3':
      case 'deckB.hotCueClear4':
      case 'deckB.hotCueClear5':
      case 'deckB.hotCueClear6':
      case 'deckB.hotCueClear7':
      case 'deckB.hotCueClear8':
        if (pressedEdge) this.callbacks.onHotCueClear(1, Number(action.slice(-1)) - 1);
        break;

      // Mixer
      case 'mixer.crossfader':
        this.callbacks.onCrossfader(normNeg1To1);
        break;
      case 'mixer.cueMix':
        this.callbacks.onCueMix(norm01);
        break;
      case 'mixer.masterGain':
        this.callbacks.onMasterGain(norm02);
        break;

      // FX Rack
      case 'fx.targetA':
        if (pressedEdge) this.callbacks.onFxTarget('A');
        break;
      case 'fx.targetB':
        if (pressedEdge) this.callbacks.onFxTarget('B');
        break;
      case 'fx.targetAB':
        if (pressedEdge) this.callbacks.onFxTarget('AB');
        break;
      case 'fx.slipToggle':
        if (pressedEdge) this.callbacks.onFxToggle('slip');
        break;
      case 'fx.brakeHold':
        this.callbacks.onFxBrakeHold(keyType === 'note' ? isNoteOn : val >= 64);
        break;
      case 'fx.echoToggle':
        if (pressedEdge) this.callbacks.onFxToggle('echo');
        break;
      case 'fx.crushToggle':
        if (pressedEdge) this.callbacks.onFxToggle('crush');
        break;
      case 'fx.gaterToggle':
        if (pressedEdge) this.callbacks.onFxToggle('gater');
        break;
      case 'fx.gain':
        this.callbacks.onFxParam('gain', norm01);
        break;
      case 'fx.echoFeedback':
        this.callbacks.onFxParam('echoFeedback', norm01);
        break;
      case 'fx.crushMacro':
        this.callbacks.onFxParam('crushMacro', norm01);
        break;
      case 'fx.gaterDepth':
        this.callbacks.onFxParam('gaterDepth', norm01);
        break;

      // TR-S Sequencer
      case 'seq.startStop':
        if (pressedEdge) this.callbacks.onSeqStartStop();
        break;
      case 'seq.sync':
        if (pressedEdge) this.callbacks.onSeqSync(true);
        break;
      case 'seq.syncOff':
        if (pressedEdge) this.callbacks.onSeqSync(false);
        break;
      case 'seq.cueToggle':
        if (pressedEdge) this.callbacks.onSeqCueToggle();
        break;
      case 'seq.level':
        this.callbacks.onSeqLevel(norm01);
        break;
      case 'seq.pad1':
      case 'seq.pad2':
      case 'seq.pad3':
      case 'seq.pad4':
        if (pressedEdge) this.callbacks.onSeqPad(Number(action.slice(-1)) - 1);
        break;
    }
  }

  /**
   * Sends the active BPM to the Roland DJ-202 hardware TR-S sequencer (0xEA tempo message).
   */
  public sendSequencerBpm(bpm: number): void {
    if (!this.activeOutput || !(bpm >= 5 && bpm <= 800)) return;
    const bpmValue = Math.round(bpm * 10);
    try {
      this.activeOutput.send([0xea, bpmValue & 0x7f, (bpmValue >> 7) & 0x7f]);
    } catch {
      // Ignore send errors on disconnect
    }
  }

  /**
   * Sends beat indicator step (1..4) to DJ-202 TR-S LED strip (0xBA 0x02).
   */
  public sendSequencerBeat(beat1to4: number): void {
    if (!this.activeOutput) return;
    try {
      this.activeOutput.send([0xba, 0x02, beat1to4]);
    } catch {
      // Ignore send errors
    }
  }

  /**
   * Sends bidirectional LED & Hot Cue pad feedback to the Roland DJ-202 (throttled ~25fps).
   */
  public syncLeds(state: {
    deckAPlaying: boolean;
    deckBPlaying: boolean;
    deckACue: boolean;
    deckBCue: boolean;
    hotCuesA?: boolean[];
    hotCuesB?: boolean[];
    peakA: number;
    peakB: number;
  }): void {
    if (!this.activeOutput) return;
    const now = performance.now();
    if (now - this.lastLedSend < 40) return;
    this.lastLedSend = now;

    try {
      // Transport Play LEDs (Ch 0/1 Note 0x00)
      this.activeOutput.send([0x90, 0x00, state.deckAPlaying ? 0x7f : 0x00]);
      this.activeOutput.send([0x91, 0x00, state.deckBPlaying ? 0x7f : 0x00]);
      // Headphone Cue / PFL LEDs (Ch 0/1 Note 0x1B)
      this.activeOutput.send([0x90, 0x1b, state.deckACue ? 0x7f : 0x00]);
      this.activeOutput.send([0x91, 0x1b, state.deckBCue ? 0x7f : 0x00]);
      // Channel VU meters (Ch 0/1 CC 0x1F)
      this.activeOutput.send([0xb0, 0x1f, Math.min(127, Math.round(state.peakA * 127))]);
      this.activeOutput.send([0xb1, 0x1f, Math.min(127, Math.round(state.peakB * 127))]);
      // Hot Cue pad LEDs (0x94/0x95 Notes 0x01..0x08 -> 0x04 amber / 0x00 off)
      if (state.hotCuesA) {
        for (let i = 0; i < 8; i++) {
          this.activeOutput.send([0x94, 0x01 + i, state.hotCuesA[i] ? 0x04 : 0x00]);
        }
      }
      if (state.hotCuesB) {
        for (let i = 0; i < 8; i++) {
          this.activeOutput.send([0x95, 0x01 + i, state.hotCuesB[i] ? 0x04 : 0x00]);
        }
      }
    } catch {
      // Ignore transient MIDI send errors on unplug
    }
  }
}
