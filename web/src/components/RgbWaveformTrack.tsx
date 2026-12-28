import React, { useEffect, useRef } from 'react';
import { RgbPeaks } from '../audio/audioEngine';

interface RgbWaveformTrackProps {
  rgbPeaks: RgbPeaks | null;
  playheadSec: number;
  durationSec: number;
  bpm?: number | null;
  firstBeatSec?: number;
  deckLabel: string;
  accentColor: string;
  zoomSec?: number;
  onSeek: (seconds: number) => void;
}

/**
 * 60fps scrolling Serato-style RGB waveform (Red = Lows, Green = Mids, Blue = Highs)
 * with beatgrid markers and a centered playhead needle.
 */
export const RgbWaveformTrack: React.FC<RgbWaveformTrackProps> = ({
  rgbPeaks,
  playheadSec,
  durationSec,
  bpm,
  firstBeatSec = 0,
  deckLabel,
  accentColor,
  zoomSec = 14,
  onSeek,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartSecRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 800;
    const h = canvas.clientHeight || 64;
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#030305';
    ctx.fillRect(0, 0, w, h);

    const midY = h / 2;
    const centerX = w / 2;

    // Subtle beat/second grid lines
    ctx.strokeStyle = 'rgba(255, 0, 43, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(w, midY);
    ctx.stroke();

    if (rgbPeaks && durationSec > 0) {
      const { data, buckets } = rgbPeaks;
      const pxPerSec = w / zoomSec;
      const startSec = playheadSec - zoomSec / 2;
      const endSec = playheadSec + zoomSec / 2;

      // Beatgrid lines (if BPM analyzed) or 1-second ticks
      if (bpm && bpm > 0) {
        const beatSec = 60 / bpm;
        const firstIdx = Math.floor((startSec - firstBeatSec) / beatSec);
        const lastIdx = Math.ceil((endSec - firstBeatSec) / beatSec);
        for (let bi = firstIdx; bi <= lastIdx; bi++) {
          const t = firstBeatSec + bi * beatSec;
          if (t < 0 || t > durationSec) continue;
          const x = centerX + (t - playheadSec) * pxPerSec;
          const isBar = bi % 4 === 0;
          ctx.fillStyle = isBar ? 'rgba(255, 255, 255, 0.45)' : 'rgba(255, 255, 255, 0.16)';
          ctx.fillRect(x, 0, isBar ? 1.5 : 1, h);
        }
      } else {
        const firstTick = Math.floor(startSec);
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        for (let s = firstTick; s <= endSec; s++) {
          if (s < 0 || s > durationSec) continue;
          const x = centerX + (s - playheadSec) * pxPerSec;
          ctx.fillRect(x, 0, 1, 6);
          ctx.fillRect(x, h - 6, 1, 6);
        }
      }

      // Render RGB bars across screen pixels
      const barStep = 2;
      for (let x = 0; x < w; x += barStep) {
        const t = startSec + (x / w) * zoomSec;
        if (t < 0 || t >= durationSec) continue;

        const bucket = Math.min(buckets - 1, Math.max(0, Math.floor((t / durationSec) * buckets)));
        const idx = bucket * 3;
        const low = data[idx];
        const mid = data[idx + 1];
        const high = data[idx + 2];

        const energy = Math.min(1, Math.max(low, mid, high));
        if (energy < 0.01) continue;

        const r = Math.min(255, Math.round(low * 255 + mid * 40));
        const g = Math.min(255, Math.round(mid * 245 + high * 30));
        const b = Math.min(255, Math.round(high * 255 + mid * 40));

        const amp = energy * (h * 0.45);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(x, midY - amp, barStep - 0.3, Math.max(2, amp * 2));
      }
    } else {
      ctx.fillStyle = '#52525b';
      ctx.font = '11px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${deckLabel} — NO TRACK LOADED`, centerX, midY + 4);
    }

    // Centered playhead needle
    ctx.fillStyle = accentColor;
    ctx.fillRect(centerX - 1, 0, 2, h);

    // Deck badge
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(6, 5, 22, 16);
    ctx.strokeStyle = accentColor;
    ctx.strokeRect(6, 5, 22, 16);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(deckLabel, 17, 16);

    ctx.restore();
  }, [rgbPeaks, playheadSec, durationSec, bpm, firstBeatSec, deckLabel, accentColor, zoomSec]);

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={(e) => {
        if (durationSec <= 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        draggingRef.current = true;
        dragStartXRef.current = e.clientX;
        dragStartSecRef.current = playheadSec;
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current || durationSec <= 0) return;
        const w = e.currentTarget.clientWidth || 800;
        const dx = e.clientX - dragStartXRef.current;
        const dt = -(dx / w) * zoomSec;
        onSeek(Math.min(durationSec, Math.max(0, dragStartSecRef.current + dt)));
      }}
      onPointerUp={(e) => {
        draggingRef.current = false;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      className="h-[64px] w-full cursor-ew-resize border border-red-900/70 bg-black block"
      title="Drag waveform to scrub track"
    />
  );
};
