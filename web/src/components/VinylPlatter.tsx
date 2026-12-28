import React, { useEffect, useRef } from 'react';

interface VinylPlatterProps {
  playheadSec: number;
  velocity: number;
  isPlaying: boolean;
  isScratching: boolean;
  trackLoaded: boolean;
  sampleRate: number;
  trackName?: string;
  size?: number;
  accentColor?: string;
  onScratchStart: () => void;
  onScratchDelta: (deltaSamples: number) => void;
  onScratchEnd: () => void;
}

const RPM = 33.3333;
const SEC_PER_REV = 60 / RPM;

export const VinylPlatter: React.FC<VinylPlatterProps> = ({
  playheadSec,
  velocity,
  isPlaying,
  isScratching,
  trackLoaded,
  sampleRate,
  trackName,
  size = 210,
  accentColor = '#ff002b',
  onScratchStart,
  onScratchDelta,
  onScratchEnd,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);
  const lastAngleRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
      canvas.width = size * dpr;
      canvas.height = size * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;
    const outerR = size / 2 - 6;
    const angle = (playheadSec / SEC_PER_REV) * Math.PI * 2;

    // Outer platter metallic ring
    ctx.beginPath();
    ctx.arc(cx, cy, outerR + 3, 0, Math.PI * 2);
    ctx.fillStyle = '#050507';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = isScratching ? '#ff9d00' : isPlaying ? accentColor : '#3f3f46';
    ctx.stroke();

    // Rotating vinyl & strobe dots
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    const dotCount = 32;
    for (let i = 0; i < dotCount; i++) {
      const a = (i / dotCount) * Math.PI * 2;
      const dx = Math.cos(a) * (outerR - 3);
      const dy = Math.sin(a) * (outerR - 3);
      ctx.beginPath();
      ctx.arc(dx, dy, 1.4, 0, Math.PI * 2);
      ctx.fillStyle = isScratching ? '#ff9d00' : isPlaying ? accentColor : '#52525b';
      ctx.fill();
    }

    const discR = outerR - 9;
    const grad = ctx.createRadialGradient(0, 0, 12, 0, 0, discR);
    grad.addColorStop(0, '#141418');
    grad.addColorStop(0.6, '#050507');
    grad.addColorStop(1, '#111115');
    ctx.beginPath();
    ctx.arc(0, 0, discR, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Grooves
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    for (let r = 34; r < discR - 4; r += 7) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Cue needle marker
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.lineTo(0, -discR + 3);
    ctx.strokeStyle = isScratching ? '#ff9d00' : '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Center label
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.fillStyle = '#09090b';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = isScratching ? '#ff9d00' : accentColor;
    ctx.stroke();

    // Spindle
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();

    ctx.restore();

    ctx.fillStyle = isScratching ? '#ff9d00' : isPlaying ? '#ffffff' : '#71717a';
    ctx.font = 'bold 9px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(isScratching ? 'SCRATCH' : isPlaying ? 'PLAY' : 'STOP', cx, cy + 19);

    if (trackName) {
      ctx.fillStyle = '#a1a1aa';
      ctx.font = '8px ui-monospace, monospace';
      const label = trackName.length > 10 ? trackName.slice(0, 9) + '…' : trackName;
      ctx.fillText(label, cx, cy - 13);
    }

    ctx.restore();
  }, [playheadSec, velocity, isPlaying, isScratching, trackLoaded, trackName, size, accentColor]);

  const getPointerAngle = (e: React.PointerEvent<HTMLCanvasElement>): number => {
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return Math.atan2(e.clientY - cy, e.clientX - cx);
  };

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      onPointerDown={(e) => {
        if (!trackLoaded) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        draggingRef.current = true;
        lastAngleRef.current = getPointerAngle(e);
        onScratchStart();
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current || !trackLoaded) return;
        const angle = getPointerAngle(e);
        let dTheta = angle - lastAngleRef.current;
        if (dTheta > Math.PI) dTheta -= Math.PI * 2;
        if (dTheta < -Math.PI) dTheta += Math.PI * 2;
        lastAngleRef.current = angle;

        const deltaSamples = (dTheta / (Math.PI * 2)) * (sampleRate * SEC_PER_REV);
        if (Math.abs(deltaSamples) > 0.01) {
          onScratchDelta(deltaSamples);
        }
      }}
      onPointerUp={(e) => {
        if (!draggingRef.current) return;
        draggingRef.current = false;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
        onScratchEnd();
      }}
      onPointerCancel={() => {
        if (!draggingRef.current) return;
        draggingRef.current = false;
        onScratchEnd();
      }}
      className={`touch-none rounded-full ${
        trackLoaded ? 'cursor-grab active:cursor-grabbing' : 'cursor-not-allowed opacity-50'
      }`}
      title={trackLoaded ? 'Drag platter to scratch' : 'Load a track first'}
    />
  );
};
