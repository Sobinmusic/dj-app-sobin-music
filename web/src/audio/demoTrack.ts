/**
 * Generates an in-memory 124 BPM stereo WAV File (kick, hi-hat, bassline, chord stab)
 * so the DJ engine, Rust MIR analyzer, scratching, and FX can be tested with zero external files.
 */
export function createDemoBeatFile(bpm = 124, bars = 8, variant: 'A' | 'B' = 'A'): File {
  const sampleRate = 48000;
  const beatSec = 60 / bpm;
  const totalBeats = bars * 4;
  const durationSec = totalBeats * beatSec;
  const numSamples = Math.floor(durationSec * sampleRate);

  const left = new Float32Array(numSamples);
  const right = new Float32Array(numSamples);

  const rootFreq = variant === 'A' ? 55.0 : 65.41; // A1 or C2

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const beatPos = t / beatSec;
    const inBeat = beatPos - Math.floor(beatPos);
    const beatIdx = Math.floor(beatPos) % 4;

    // 1. Punchy 4-on-the-floor kick
    const kickEnv = Math.exp(-inBeat * 14);
    const kickFreq = 48 + 110 * Math.exp(-inBeat * 28);
    const kick = Math.sin(2 * Math.PI * kickFreq * (inBeat * beatSec)) * kickEnv * 0.65;

    // 2. Off-beat crisp hi-hat
    const hatPhase = (beatPos + 0.5) - Math.floor(beatPos + 0.5);
    const hatEnv = Math.exp(-hatPhase * 32);
    const noise = Math.sin(i * 12.9898) * 43758.5453;
    const white = (noise - Math.floor(noise)) * 2 - 1;
    const hat = white * hatEnv * 0.16;

    // 3. Rolling bassline
    const bassEnv = 0.4 + 0.6 * Math.exp(-inBeat * 6);
    const bass = Math.sin(2 * Math.PI * rootFreq * t) * bassEnv * 0.3;

    // 4. Stereo synth stab on beat 1 & 3
    let stabL = 0;
    let stabR = 0;
    if (beatIdx === 0 || beatIdx === 2) {
      const stabEnv = Math.exp(-inBeat * 7);
      const f1 = rootFreq * 4;
      const f2 = rootFreq * 6;
      stabL = Math.sin(2 * Math.PI * f1 * t) * stabEnv * 0.18;
      stabR = Math.sin(2 * Math.PI * f2 * t) * stabEnv * 0.18;
    }

    left[i] = Math.max(-0.95, Math.min(0.95, kick + hat + bass + stabL));
    right[i] = Math.max(-0.95, Math.min(0.95, kick + hat + bass + stabR));
  }

  // Encode as 16-bit PCM WAV
  const wavBuffer = new ArrayBuffer(44 + numSamples * 4);
  const view = new DataView(wavBuffer);
  const writeStr = (off: number, s: string) => {
    for (let k = 0; k < s.length; k++) view.setUint8(off + k, s.charCodeAt(k));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 4, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 2, true); // Stereo
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 4, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    view.setInt16(offset, Math.round(left[i] * 32767), true);
    view.setInt16(offset + 2, Math.round(right[i] * 32767), true);
    offset += 4;
  }

  return new File([wavBuffer], `SOB_DEMO_${bpm}BPM_DECK_${variant}.wav`, { type: 'audio/wav' });
}
