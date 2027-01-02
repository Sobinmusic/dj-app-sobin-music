// Lightweight zero-asset TR-S style Web Audio drum synthesizer for the 16-step sequencer.

export const DRUM_VOICES = ['KICK', 'SNARE', 'CLAP', 'HAT'] as const;
export type DrumVoiceName = (typeof DRUM_VOICES)[number];

let noiseBuffer: AudioBuffer | null = null;

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const len = Math.floor(ctx.sampleRate * 0.4);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buf;
  return buf;
}

export function triggerDrumVoice(
  ctx: AudioContext,
  voiceIdx: number,
  level: number,
  when = ctx.currentTime
): void {
  if (level <= 0.001) return;
  const master = ctx.createGain();
  master.gain.setValueAtTime(level, when);
  master.connect(ctx.destination);

  switch (voiceIdx) {
    case 0: {
      // TR-909 style punchy kick
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160, when);
      osc.frequency.exponentialRampToValueAtTime(44, when + 0.09);
      gain.gain.setValueAtTime(1.0, when);
      gain.gain.exponentialRampToValueAtTime(0.001, when + 0.32);
      osc.connect(gain);
      gain.connect(master);
      osc.start(when);
      osc.stop(when + 0.34);
      break;
    }
    case 1: {
      // Snare (noise + body tone)
      const noise = ctx.createBufferSource();
      noise.buffer = getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(1100, when);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.65, when);
      nGain.gain.exponentialRampToValueAtTime(0.001, when + 0.16);
      noise.connect(hp);
      hp.connect(nGain);
      nGain.connect(master);
      noise.start(when);
      noise.stop(when + 0.18);

      const body = ctx.createOscillator();
      const bGain = ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(195, when);
      body.frequency.exponentialRampToValueAtTime(110, when + 0.08);
      bGain.gain.setValueAtTime(0.55, when);
      bGain.gain.exponentialRampToValueAtTime(0.001, when + 0.11);
      body.connect(bGain);
      bGain.connect(master);
      body.start(when);
      body.stop(when + 0.12);
      break;
    }
    case 2: {
      // Clap (layered bandpass bursts)
      const noise = ctx.createBufferSource();
      noise.buffer = getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1400, when);
      bp.Q.setValueAtTime(1.8, when);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, when);
      [0, 0.012, 0.024].forEach((off) => {
        g.gain.setValueAtTime(0.6, when + off);
        g.gain.exponentialRampToValueAtTime(0.05, when + off + 0.01);
      });
      g.gain.setValueAtTime(0.7, when + 0.036);
      g.gain.exponentialRampToValueAtTime(0.001, when + 0.19);
      noise.connect(bp);
      bp.connect(g);
      g.connect(master);
      noise.start(when);
      noise.stop(when + 0.21);
      break;
    }
    default: {
      // Crisp closed hi-hat
      const noise = ctx.createBufferSource();
      noise.buffer = getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(7500, when);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.45, when);
      g.gain.exponentialRampToValueAtTime(0.001, when + 0.055);
      noise.connect(hp);
      hp.connect(g);
      g.connect(master);
      noise.start(when);
      noise.stop(when + 0.065);
      break;
    }
  }
}
