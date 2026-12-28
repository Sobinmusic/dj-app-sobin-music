// Command opcodes — must match rust-dsp/src/lib.rs
export const CMD_PLAY_PAUSE = 1;
export const CMD_SCRATCH_TOUCH = 2;
export const CMD_SCRATCH_DELTA = 3;
export const CMD_SET_PITCH = 4;
export const CMD_SET_GAIN = 5;
export const CMD_SEEK_SECONDS = 6;
export const CMD_CUE_PRESS = 7;
export const CMD_SET_CUE_HERE = 8;
export const CMD_SET_VOLUME = 9;
export const CMD_SET_EQ_LOW = 10;
export const CMD_SET_EQ_MID = 11;
export const CMD_SET_EQ_HIGH = 12;
export const CMD_SET_CUE_ENABLE = 13;

export const CMD_SET_CROSSFADER = 20;
export const CMD_SET_XFADER_CURVE = 21;
export const CMD_SET_XFADER_REVERSE = 22;
export const CMD_SET_CUE_MIX = 23;
export const CMD_SET_MASTER_GAIN = 24;
export const CMD_SET_SPLIT_MONO = 25;

// Per-deck FX commands
export const CMD_FX_SET_BPM = 30;
export const CMD_FX_SLIP_ACTIVE = 31;
export const CMD_FX_SLIP_DIV = 32;
export const CMD_FX_BRAKE_ACTIVE = 33;
export const CMD_FX_BRAKE_DUR = 34;
export const CMD_FX_ECHO_ACTIVE = 35;
export const CMD_FX_ECHO_WET = 36;
export const CMD_FX_ECHO_FEEDBACK = 37;
export const CMD_FX_CRUSH_ACTIVE = 38;
export const CMD_FX_CRUSH_MACRO = 39;
export const CMD_FX_GATER_ACTIVE = 40;
export const CMD_FX_GATER_DIV = 41;
export const CMD_FX_GATER_DEPTH = 42;

export const CMD_STEM_ENABLE = 50;
export const CMD_TOGGLE_LOOP = 51;
export const CMD_HOT_CUE_TRIGGER = 52;
export const CMD_HOT_CUE_CLEAR = 53;

// SharedArrayBuffer layout (4352 bytes total):
// [0..15]   Header i32 (64 bytes)
// [16..31]  Deck A/B i32 flags (64 bytes)
// [32..63]  Telemetry f32 (128 bytes)
// [64..]    Ring buffer: 256 slots x 16 bytes (4096 bytes)
export const SAB_CAPACITY = 256;
export const SAB_BYTES = 256 + SAB_CAPACITY * 16;

export const HDR_WRITE_IDX = 0;
export const HDR_READ_IDX = 1;
export const HDR_CAPACITY = 2;
export const HDR_SAMPLE_RATE = 3;

// Per-deck i32 flags (indices 16..23)
export const DECK_A_PLAYING = 16;
export const DECK_A_SCRATCHING = 17;
export const DECK_A_LOADED = 18;
export const DECK_A_TOTAL_SAMPLES = 19;

export const DECK_B_PLAYING = 20;
export const DECK_B_SCRATCHING = 21;
export const DECK_B_LOADED = 22;
export const DECK_B_TOTAL_SAMPLES = 23;

// Float32Array telemetry (indices 32..47)
export const TELEM_A_PLAYHEAD_SEC = 32;
export const TELEM_A_VELOCITY = 33;
export const TELEM_A_PEAK_L = 34;
export const TELEM_A_PEAK_R = 35;

export const TELEM_B_PLAYHEAD_SEC = 36;
export const TELEM_B_VELOCITY = 37;
export const TELEM_B_PEAK_L = 38;
export const TELEM_B_PEAK_R = 39;

export const TELEM_MASTER_PEAK_L = 40;
export const TELEM_MASTER_PEAK_R = 41;

// Ring buffer start in Int32Array/Float32Array (byte offset 256 => index 64)
export const RING_OFFSET_32 = 64;

export interface DeckTelemetry {
  playheadSec: number;
  velocity: number;
  peakL: number;
  peakR: number;
  isPlaying: boolean;
  isScratching: boolean;
  trackLoaded: boolean;
  totalSamples: number;
}

export interface EngineTelemetry {
  sampleRate: number;
  masterPeakL: number;
  masterPeakR: number;
  decks: [DeckTelemetry, DeckTelemetry];
}

export class SabControlBridge {
  public readonly sab: SharedArrayBuffer;
  private readonly i32: Int32Array;
  private readonly f32: Float32Array;

  constructor(sampleRate: number) {
    if (typeof SharedArrayBuffer === 'undefined') {
      throw new Error(
        'SharedArrayBuffer is unavailable. Ensure COOP/COEP headers are active.'
      );
    }
    this.sab = new SharedArrayBuffer(SAB_BYTES);
    this.i32 = new Int32Array(this.sab);
    this.f32 = new Float32Array(this.sab);

    Atomics.store(this.i32, HDR_WRITE_IDX, 0);
    Atomics.store(this.i32, HDR_READ_IDX, 0);
    Atomics.store(this.i32, HDR_CAPACITY, SAB_CAPACITY);
    Atomics.store(this.i32, HDR_SAMPLE_RATE, Math.round(sampleRate));
  }

  public push(cmd: number, deckId = 0, iVal = 0, fVal = 0): boolean {
    const write = Atomics.load(this.i32, HDR_WRITE_IDX);
    const read = Atomics.load(this.i32, HDR_READ_IDX);
    const next = (write + 1) & (SAB_CAPACITY - 1);

    if (next === read) {
      return false;
    }

    const base = RING_OFFSET_32 + write * 4;
    this.i32[base] = cmd;
    this.i32[base + 1] = deckId;
    this.i32[base + 2] = iVal;
    this.f32[base + 3] = fVal;

    Atomics.store(this.i32, HDR_WRITE_IDX, next);
    return true;
  }

  public readTelemetry(): EngineTelemetry {
    return {
      sampleRate: Atomics.load(this.i32, HDR_SAMPLE_RATE),
      masterPeakL: this.f32[TELEM_MASTER_PEAK_L],
      masterPeakR: this.f32[TELEM_MASTER_PEAK_R],
      decks: [
        {
          playheadSec: this.f32[TELEM_A_PLAYHEAD_SEC],
          velocity: this.f32[TELEM_A_VELOCITY],
          peakL: this.f32[TELEM_A_PEAK_L],
          peakR: this.f32[TELEM_A_PEAK_R],
          isPlaying: Atomics.load(this.i32, DECK_A_PLAYING) === 1,
          isScratching: Atomics.load(this.i32, DECK_A_SCRATCHING) === 1,
          trackLoaded: Atomics.load(this.i32, DECK_A_LOADED) === 1,
          totalSamples: Atomics.load(this.i32, DECK_A_TOTAL_SAMPLES),
        },
        {
          playheadSec: this.f32[TELEM_B_PLAYHEAD_SEC],
          velocity: this.f32[TELEM_B_VELOCITY],
          peakL: this.f32[TELEM_B_PEAK_L],
          peakR: this.f32[TELEM_B_PEAK_R],
          isPlaying: Atomics.load(this.i32, DECK_B_PLAYING) === 1,
          isScratching: Atomics.load(this.i32, DECK_B_SCRATCHING) === 1,
          trackLoaded: Atomics.load(this.i32, DECK_B_LOADED) === 1,
          totalSamples: Atomics.load(this.i32, DECK_B_TOTAL_SAMPLES),
        },
      ],
    };
  }
}
