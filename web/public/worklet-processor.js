import '/worklet-polyfill.js';
import { initSync, DspEngine } from '/wasm/dj_dsp.js';

const HDR_WRITE_IDX = 0;
const HDR_READ_IDX = 1;
const HDR_CAPACITY = 2;

const DECK_A_PLAYING = 16;
const DECK_A_SCRATCHING = 17;
const DECK_A_LOADED = 18;
const DECK_A_TOTAL_SAMPLES = 19;

const DECK_B_PLAYING = 20;
const DECK_B_SCRATCHING = 21;
const DECK_B_LOADED = 22;
const DECK_B_TOTAL_SAMPLES = 23;

const TELEM_A_PLAYHEAD_SEC = 32;
const TELEM_A_VELOCITY = 33;
const TELEM_A_PEAK_L = 34;
const TELEM_A_PEAK_R = 35;

const TELEM_B_PLAYHEAD_SEC = 36;
const TELEM_B_VELOCITY = 37;
const TELEM_B_PEAK_L = 38;
const TELEM_B_PEAK_R = 39;

const TELEM_MASTER_PEAK_L = 40;
const TELEM_MASTER_PEAK_R = 41;

const RING_OFFSET_32 = 64;

class SobinDjProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.engine = null;
    this.wasmMemory = null;
    this.memBuffer = null;
    this.memF32 = null;
    this.sabI32 = null;
    this.sabF32 = null;
    this.capacityMask = 255;

    this.port.onmessage = (event) => {
      const msg = event.data;
      if (!msg) return;

      if (msg.type === 'INIT') {
        const exports = initSync({ module: msg.wasmBytes });
        this.wasmMemory = exports.memory;
        this.engine = new DspEngine(msg.sampleRate);
        this.sabI32 = new Int32Array(msg.sab);
        this.sabF32 = new Float32Array(msg.sab);
        this.capacityMask = Atomics.load(this.sabI32, HDR_CAPACITY) - 1;
        this.port.postMessage({ type: 'READY' });
      } else if (msg.type === 'LOAD_TRACK' && this.engine) {
        this.engine.load_track(msg.deckId, msg.left, msg.right);
        const total = this.engine.total_samples(msg.deckId);
        if (this.sabI32) {
          if (msg.deckId === 0) {
            Atomics.store(this.sabI32, DECK_A_TOTAL_SAMPLES, total);
            Atomics.store(this.sabI32, DECK_A_LOADED, total > 0 ? 1 : 0);
          } else if (msg.deckId === 1) {
            Atomics.store(this.sabI32, DECK_B_TOTAL_SAMPLES, total);
            Atomics.store(this.sabI32, DECK_B_LOADED, total > 0 ? 1 : 0);
          }
        }
        this.port.postMessage({ type: 'TRACK_LOADED', deckId: msg.deckId, totalSamples: total });
      } else if (msg.type === 'LOAD_STEMS' && this.engine) {
        this.engine.load_stems(
          msg.deckId,
          msg.vocL,
          msg.vocR,
          msg.instL,
          msg.instR,
          msg.bassL,
          msg.bassR,
          msg.drumL,
          msg.drumR
        );
        this.port.postMessage({ type: 'STEMS_LOADED', deckId: msg.deckId });
      }
    };
  }

  process(_inputs, outputs) {
    const output = outputs[0];
    if (!output || output.length < 2) {
      return true;
    }

    const outML = output[0];
    const outMR = output[1];
    const hasCueCh = output.length >= 4;
    const outCL = hasCueCh ? output[2] : null;
    const outCR = hasCueCh ? output[3] : null;

    if (!this.engine || !this.wasmMemory || !this.sabI32 || !this.sabF32) {
      for (let c = 0; c < output.length; c++) {
        output[c].fill(0);
      }
      return true;
    }

    // 1. Drain lock-free SPSC ring buffer
    let read = Atomics.load(this.sabI32, HDR_READ_IDX);
    const write = Atomics.load(this.sabI32, HDR_WRITE_IDX);

    while (read !== write) {
      const base = RING_OFFSET_32 + read * 4;
      const cmd = this.sabI32[base];
      const deckId = this.sabI32[base + 1];
      const iVal = this.sabI32[base + 2];
      const fVal = this.sabF32[base + 3];

      this.engine.apply_control(cmd, deckId, iVal, fVal);
      read = (read + 1) & this.capacityMask;
    }
    Atomics.store(this.sabI32, HDR_READ_IDX, read);

    // 2. Render 128-sample block in Rust/Wasm (zero heap allocations)
    this.engine.process_block();

    // 3. Copy directly from Wasm linear memory
    if (this.memBuffer !== this.wasmMemory.buffer) {
      this.memBuffer = this.wasmMemory.buffer;
      this.memF32 = new Float32Array(this.memBuffer);
    }

    const mlOff = this.engine.out_m_l_ptr() >>> 2;
    const mrOff = this.engine.out_m_r_ptr() >>> 2;
    const blockLen = outML.length;

    for (let i = 0; i < blockLen; i++) {
      outML[i] = this.memF32[mlOff + i];
      outMR[i] = this.memF32[mrOff + i];
    }

    if (hasCueCh && outCL && outCR) {
      const clOff = this.engine.out_c_l_ptr() >>> 2;
      const crOff = this.engine.out_c_r_ptr() >>> 2;
      for (let i = 0; i < blockLen; i++) {
        outCL[i] = this.memF32[clOff + i];
        outCR[i] = this.memF32[crOff + i];
      }
    }

    // 4. Publish lock-free telemetry for Deck A, Deck B, and Master
    this.sabF32[TELEM_A_PLAYHEAD_SEC] = this.engine.playhead_seconds(0);
    this.sabF32[TELEM_A_VELOCITY] = this.engine.velocity(0);
    this.sabF32[TELEM_A_PEAK_L] = this.engine.peak_l(0);
    this.sabF32[TELEM_A_PEAK_R] = this.engine.peak_r(0);
    Atomics.store(this.sabI32, DECK_A_PLAYING, this.engine.is_playing(0));
    Atomics.store(this.sabI32, DECK_A_SCRATCHING, this.engine.is_scratching(0));

    this.sabF32[TELEM_B_PLAYHEAD_SEC] = this.engine.playhead_seconds(1);
    this.sabF32[TELEM_B_VELOCITY] = this.engine.velocity(1);
    this.sabF32[TELEM_B_PEAK_L] = this.engine.peak_l(1);
    this.sabF32[TELEM_B_PEAK_R] = this.engine.peak_r(1);
    Atomics.store(this.sabI32, DECK_B_PLAYING, this.engine.is_playing(1));
    Atomics.store(this.sabI32, DECK_B_SCRATCHING, this.engine.is_scratching(1));

    this.sabF32[TELEM_MASTER_PEAK_L] = this.engine.master_peak_l();
    this.sabF32[TELEM_MASTER_PEAK_R] = this.engine.master_peak_r();

    return true;
  }
}

registerProcessor('sobin-dj-processor', SobinDjProcessor);
