import React, { useEffect, useRef } from 'react';

interface WaveformOverviewProps {
  peaks: Float32Array | null;
  playheadSec: number;
  durationSec: number;
  onSeek: (seconds: number) => void;
}

export const WaveformOverview: React.FC<WaveformOverviewProps> = ({
  peaks,
  playheadSec,
  durationSec,
  onSeek,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 600;
    const h = canvas.clientHeight || 72;
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    // Center line
    ctx.fillStyle = '#1e2433';
    ctx.fillRect(0, h / 2 - 0.5, w, 1);

    const progress = durationSec > 0 ? Math.min(1, Math.max(0, playheadSec / durationSec)) : 0;
    const playX = progress * w;

    if (peaks && peaks.length > 0) {
      const barW = w / peaks.length;
      for (let i = 0; i < peaks.length; i++) {
        const x = i * barW;
        const amp = Math.min(1, peaks[i]) * (h * 0.44);
        ctx.fillStyle = x <= playX ? '#00d8ff' : '#475569';
        ctx.fillRect(x, h / 2 - amp, Math.max(1, barW - 0.4), Math.max(2, amp * 2));
      }
    }

    // Playhead needle
    if (durationSec > 0) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(playX - 1, 0, 2, h);
    }

    ctx.restore();
  }, [peaks, playheadSec, durationSec]);

  const seekAtEvent = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (durationSec <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    onSeek(ratio * durationSec);
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={(e) => {
        if (durationSec <= 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        draggingRef.current = true;
        seekAtEvent(e);
      }}
      onPointerMove={(e) => {
        if (draggingRef.current) seekAtEvent(e);
      }}
      onPointerUp={(e) => {
        draggingRef.current = false;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      className="h-[72px] w-full cursor-pointer rounded-lg border border-serato-border bg-[#0c0e14]"
    />
  );
};
