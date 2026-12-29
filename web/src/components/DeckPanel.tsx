import React, { useState } from 'react';
import { FolderOpen, Pause, Play, RotateCcw } from 'lucide-react';
import { DeckId, LoadedTrackInfo } from '../audio/audioEngine';
import { DeckTelemetry } from '../audio/sabRingBuffer';
import { VinylPlatter } from './VinylPlatter';

interface DeckPanelProps {
  deckId: DeckId;
  label: string;
  accentColor: string;
  track: LoadedTrackInfo | null;
  telemetry: DeckTelemetry;
  sampleRate: number;
  pitchPct: number;
  pitchRange: 8 | 16 | 50;
  onLoadFile: (file: File, deckId: DeckId) => void;
  onTogglePlay: () => void;
  onCuePress: (pressed: boolean) => void;
  onSetCueHere: () => void;
  onRtz: () => void;
  onPitchChange: (pct: number) => void;
  onPitchRangeChange: (r: 8 | 16 | 50) => void;
  onSync: () => void;
  canSync: boolean;
  onEditBpm: (newBpm: number) => void;
  stemsReady: boolean;
  stemsProgress: string | null;
  stemEnabled: [boolean, boolean, boolean, boolean];
  onPrepareStems: () => void;
  onToggleStem: (idx: number) => void;
  onStemPreset: (preset: 'acapella' | 'instrumental' | 'voc_echo' | 'all') => void;
  activeLoopBeats: number | null;
  onToggleLoop: (beats: number) => void;
  hotCues: boolean[];
  onTriggerHotCue: (slot: number) => void;
  onClearHotCue: (slot: number) => void;
  onScratchStart: () => void;
  onScratchDelta: (delta: number) => void;
  onScratchEnd: () => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00.0';
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${tenths}`;
}

export const DeckPanel: React.FC<DeckPanelProps> = ({
  deckId,
  label,
  accentColor,
  track,
  telemetry,
  sampleRate,
  pitchPct,
  pitchRange,
  onLoadFile,
  onTogglePlay,
  onCuePress,
  onSetCueHere,
  onRtz,
  onPitchChange,
  onPitchRangeChange,
  onSync,
  canSync,
  onEditBpm,
  stemsReady,
  stemsProgress,
  stemEnabled,
  onPrepareStems,
  onToggleStem,
  onStemPreset,
  activeLoopBeats,
  onToggleLoop,
  hotCues,
  onTriggerHotCue,
  onClearHotCue,
  onScratchStart,
  onScratchDelta,
  onScratchEnd,
}) => {
  const isDeckB = deckId === 1;
  const peakPct = Math.min(100, Math.round(Math.max(telemetry.peakL, telemetry.peakR) * 100));
  const liveBpm = track?.bpm ? track.bpm * (1 + pitchPct / 100) : null;
  const [editingBpm, setEditingBpm] = useState(false);
  const [bpmDraft, setBpmDraft] = useState('');

  const commitBpm = () => {
    const val = parseFloat(bpmDraft);
    if (Number.isFinite(val) && val >= 40 && val <= 240) {
      // Store unpitched base BPM so current pitchPct scales from it accurately
      const baseBpm = val / (1 + pitchPct / 100);
      onEditBpm(Math.round(baseBpm * 10) / 10);
    }
    setEditingBpm(false);
  };

  return (
    <div
      className={`sob-box p-3 flex flex-col gap-3 ${telemetry.isPlaying ? 'sob-box-active' : ''}`}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const file = e.dataTransfer.files?.[0];
        if (file) onLoadFile(file, deckId);
      }}
    >
      {/* Top Track Readout Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-red-900/60 pb-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="px-2 py-0.5 text-[11px] font-bold tracking-widest border"
            style={{ borderColor: accentColor, color: accentColor }}
          >
            {label}
          </span>
          <span className="truncate text-xs font-bold uppercase text-white">
            {track ? track.name : 'DROP AUDIO OR LOAD FROM CRATE'}
          </span>
        </div>

        <label className="shrink-0 cursor-pointer border border-red-700 bg-red-950/30 hover:bg-red-700 hover:text-white px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-red-300 flex items-center gap-1 transition">
          <FolderOpen className="h-3 w-3" />
          LOAD
          <input
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onLoadFile(f, deckId);
            }}
          />
        </label>
      </div>

      {/* Time + Velocity + Pitch Readout */}
      <div className="flex items-center justify-between text-xs bg-black border border-zinc-800 px-2.5 py-1.5">
        <div>
          <span className="text-lg font-bold text-white">{formatTime(telemetry.playheadSec)}</span>
          <span className="text-zinc-500 text-[11px] ml-1.5">
            / {track ? formatTime(track.durationSec) : '00:00.0'}
          </span>
        </div>
        <div className="flex items-center gap-2 text-[11px]">
          {track?.camelot && (
            <span className="px-1.5 py-0.5 border border-cyan-500/60 bg-cyan-950/30 text-cyan-300 font-bold">
              {track.camelot}
            </span>
          )}
          {editingBpm && track ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                commitBpm();
              }}
              className="flex items-center gap-1"
            >
              <input
                type="number"
                step="0.1"
                min="40"
                max="240"
                autoFocus
                value={bpmDraft}
                onChange={(e) => setBpmDraft(e.target.value)}
                onBlur={commitBpm}
                className="w-16 bg-zinc-950 border border-cyan-400 px-1 py-0.5 text-[11px] text-white outline-none"
              />
            </form>
          ) : (
            <button
              type="button"
              disabled={!track}
              onClick={() => {
                if (!track) return;
                setBpmDraft((liveBpm ?? track.bpm ?? 120).toFixed(1));
                setEditingBpm(true);
              }}
              className="font-bold text-white hover:text-cyan-300 underline decoration-dotted decoration-zinc-600 disabled:no-underline"
              title="Click to type exact BPM"
            >
              {liveBpm ? `${liveBpm.toFixed(1)} BPM` : track ? 'SET BPM' : '— BPM'}
            </button>
          )}
          {track?.bpm && (
            <div className="flex gap-0.5">
              <button
                type="button"
                onClick={() => onEditBpm(Math.max(40, Math.round((track.bpm! / 2) * 10) / 10))}
                className="px-1 border border-zinc-800 text-[9px] text-zinc-400 hover:border-cyan-400 hover:text-white"
                title="Halve BPM (÷2)"
              >
                ÷2
              </button>
              <button
                type="button"
                onClick={() => onEditBpm(Math.min(240, Math.round(track.bpm! * 2 * 10) / 10))}
                className="px-1 border border-zinc-800 text-[9px] text-zinc-400 hover:border-cyan-400 hover:text-white"
                title="Double BPM (×2)"
              >
                ×2
              </button>
            </div>
          )}
          <button
            type="button"
            disabled={!canSync}
            onClick={onSync}
            className="px-1.5 py-0.5 border border-red-700 text-[10px] font-bold text-red-400 hover:bg-red-600 hover:text-white disabled:opacity-30"
            title="Sync tempo to opposite deck"
          >
            SYNC
          </button>
          <span className={telemetry.velocity < -0.01 ? 'text-amber-400 font-bold' : 'text-zinc-500'}>
            {telemetry.velocity.toFixed(2)}x
          </span>
          <span className="text-red-400 font-bold">
            {pitchPct >= 0 ? `+${pitchPct.toFixed(1)}%` : `${pitchPct.toFixed(1)}%`}
          </span>
        </div>
      </div>

      {/* Platter + Transport/Pitch Row */}
      <div
        className={`flex items-center justify-between gap-3 ${
          isDeckB ? 'flex-row-reverse' : 'flex-row'
        }`}
      >
        {/* Left/Right: Platter */}
        <div className="flex flex-col items-center gap-1.5">
          <VinylPlatter
            playheadSec={telemetry.playheadSec}
            velocity={telemetry.velocity}
            isPlaying={telemetry.isPlaying}
            isScratching={telemetry.isScratching}
            trackLoaded={telemetry.trackLoaded}
            sampleRate={sampleRate}
            trackName={track?.name}
            size={196}
            accentColor={accentColor}
            onScratchStart={onScratchStart}
            onScratchDelta={onScratchDelta}
            onScratchEnd={onScratchEnd}
          />
        </div>

        {/* Transport + Performance Pads + Tempo */}
        <div className="flex-1 flex flex-col gap-2.5 min-w-[160px]">
          {/* Play / Cue / Set Cue / RTZ */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={!telemetry.trackLoaded}
              onClick={onTogglePlay}
              className={`flex items-center justify-center gap-1.5 py-2.5 text-[11px] font-bold uppercase tracking-wider border transition disabled:opacity-35 ${
                telemetry.isPlaying
                  ? 'bg-emerald-500 text-black border-emerald-400'
                  : 'bg-zinc-950 text-white border-red-800 hover:border-red-500'
              }`}
            >
              {telemetry.isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {telemetry.isPlaying ? 'PAUSE' : 'PLAY'}
            </button>

            <button
              type="button"
              disabled={!telemetry.trackLoaded}
              onPointerDown={() => onCuePress(true)}
              onPointerUp={() => onCuePress(false)}
              onPointerLeave={() => onCuePress(false)}
              className="py-2.5 text-[11px] font-bold uppercase tracking-wider border border-amber-600/70 bg-amber-950/20 text-amber-300 hover:bg-amber-600 hover:text-black transition disabled:opacity-35"
            >
              CUE
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={!telemetry.trackLoaded}
              onClick={onSetCueHere}
              className="py-1.5 text-[10px] font-bold uppercase border border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-red-700 hover:text-white disabled:opacity-35"
            >
              SET CUE
            </button>
            <button
              type="button"
              disabled={!telemetry.trackLoaded}
              onClick={onRtz}
              className="flex items-center justify-center gap-1 py-1.5 text-[10px] font-bold uppercase border border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-red-700 hover:text-white disabled:opacity-35"
            >
              <RotateCcw className="h-3 w-3" />
              RTZ
            </button>
          </div>

          {/* 4-Stem Isolation Pads + Prepare Stems */}
          <div className="border border-zinc-800 bg-black p-1.5 flex flex-col gap-1">
            <div className="flex items-center justify-between gap-1 text-[9px]">
              <button
                type="button"
                disabled={!telemetry.trackLoaded || Boolean(stemsProgress)}
                onClick={onPrepareStems}
                className={`px-1.5 py-0.5 border font-bold uppercase ${
                  stemsReady
                    ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                    : 'border-red-700 text-red-300 hover:bg-red-600 hover:text-white'
                } disabled:opacity-35`}
              >
                {stemsProgress ? stemsProgress : stemsReady ? 'STEMS READY' : 'PREPARE STEMS'}
              </button>
              <div className="flex gap-1">
                <button
                  type="button"
                  disabled={!stemsReady}
                  onClick={() => onStemPreset('acapella')}
                  className="px-1 border border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-30"
                  title="Instant Acapella (Vocals only)"
                >
                  ACAP
                </button>
                <button
                  type="button"
                  disabled={!stemsReady}
                  onClick={() => onStemPreset('instrumental')}
                  className="px-1 border border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-30"
                  title="Instant Instrumental (Mute Vocals)"
                >
                  INST
                </button>
                <button
                  type="button"
                  disabled={!stemsReady}
                  onClick={() => onStemPreset('voc_echo')}
                  className="px-1 border border-zinc-800 text-amber-400 hover:text-white disabled:opacity-30"
                  title="Vocal Echo Out"
                >
                  V.ECHO
                </button>
                <button
                  type="button"
                  disabled={!stemsReady}
                  onClick={() => onStemPreset('all')}
                  className="px-1 border border-zinc-800 text-cyan-400 hover:text-white disabled:opacity-30"
                  title="Reset all 4 stems ON"
                >
                  ALL
                </button>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {(['VOC', 'INST', 'BASS', 'DRUM'] as const).map((pad, idx) => (
                <button
                  key={pad}
                  type="button"
                  disabled={!stemsReady}
                  onClick={() => onToggleStem(idx)}
                  className={`py-1 text-[9px] font-bold uppercase border transition disabled:opacity-35 ${
                    stemsReady && stemEnabled[idx]
                      ? 'border-red-500 bg-red-600 text-white'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-500 hover:border-red-600'
                  }`}
                >
                  {pad}
                </button>
              ))}
            </div>
          </div>

          {/* Quantized Auto-Loops (1/2, 1, 2, 4, 8 beats) */}
          <div className="grid grid-cols-5 gap-1">
            {[0.5, 1, 2, 4, 8].map((b) => (
              <button
                key={b}
                type="button"
                disabled={!telemetry.trackLoaded}
                onClick={() => onToggleLoop(b)}
                className={`py-1 text-[9px] font-bold border disabled:opacity-35 ${
                  activeLoopBeats === b
                    ? 'border-cyan-400 bg-cyan-500 text-black'
                    : 'border-zinc-800 bg-black text-zinc-400 hover:border-cyan-500'
                }`}
                title={`Toggle ${b}-beat quantized Auto-Loop`}
              >
                {b === 0.5 ? '1/2' : b}L
              </button>
            ))}
          </div>

          {/* 8 Hot Cue Pads (Click = Set/Jump, Right-Click = Clear) */}
          <div className="grid grid-cols-4 gap-1">
            {hotCues.map((isSet, slot) => (
              <button
                key={slot}
                type="button"
                disabled={!telemetry.trackLoaded}
                onClick={(e) => {
                  if (e.shiftKey) onClearHotCue(slot);
                  else onTriggerHotCue(slot);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  onClearHotCue(slot);
                }}
                className={`py-1 text-[9px] font-bold border disabled:opacity-35 ${
                  isSet
                    ? 'border-amber-400 bg-amber-500/25 text-amber-300'
                    : 'border-zinc-800 bg-black text-zinc-500 hover:border-amber-500'
                }`}
                title={isSet ? `Jump to Hot Cue ${slot + 1} (Right-click to clear)` : `Set Hot Cue ${slot + 1}`}
              >
                C{slot + 1}
              </button>
            ))}
          </div>

          {/* Tempo Slider */}
          <div className="border border-zinc-800 bg-black p-2 flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-zinc-400 font-bold">TEMPO</span>
              <div className="flex gap-1">
                {([8, 16, 50] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => onPitchRangeChange(r)}
                    className={`px-1 border text-[9px] ${
                      pitchRange === r
                        ? 'border-red-500 bg-red-600 text-white font-bold'
                        : 'border-zinc-800 text-zinc-500'
                    }`}
                  >
                    ±{r}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => onPitchChange(0)}
                  className="px-1 border border-zinc-800 text-cyan-400 hover:border-cyan-400 text-[9px]"
                >
                  0%
                </button>
              </div>
            </div>
            <input
              type="range"
              min={-pitchRange}
              max={pitchRange}
              step={0.1}
              value={pitchPct}
              onChange={(e) => onPitchChange(parseFloat(e.target.value))}
              className="dj-slider h-1.5 w-full"
            />
          </div>
        </div>

        {/* Vertical Channel VU Meter */}
        <div className="h-[196px] w-2.5 bg-zinc-950 border border-zinc-800 flex flex-col justify-end overflow-hidden">
          <div
            className="w-full bg-gradient-to-t from-emerald-500 via-amber-400 to-red-600 transition-[height] duration-75"
            style={{ height: `${peakPct}%` }}
          />
        </div>
      </div>
    </div>
  );
};
