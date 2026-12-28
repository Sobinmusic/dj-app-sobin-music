import init, { analyze_track } from '/wasm/dj_dsp.js';

let wasmReady = false;

async function ensureWasm() {
  if (!wasmReady) {
    await init('/wasm/dj_dsp_bg.wasm');
    wasmReady = true;
  }
}

self.onmessage = async (event) => {
  const msg = event.data;
  if (!msg || msg.type !== 'ANALYZE') return;

  try {
    await ensureWasm();
    const { id, deckId, left, right, sampleRate, targetBuckets } = msg;
    const res = analyze_track(left, right, sampleRate, targetBuckets);

    const bpm = res.bpm;
    const firstBeatSec = res.first_beat_sec;
    const camelot = res.camelot();
    const keyName = res.key_name();
    const buckets = res.buckets;
    const rgbData = res.take_rgb_peaks();
    res.free();

    self.postMessage(
      {
        type: 'RESULT',
        id,
        deckId,
        bpm,
        firstBeatSec,
        camelot,
        keyName,
        buckets,
        rgbData,
      },
      [rgbData.buffer]
    );
  } catch (err) {
    self.postMessage({
      type: 'ERROR',
      id: msg.id,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
