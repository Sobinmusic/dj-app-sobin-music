import React from 'react';
import { Headphones, Pause, Play, RefreshCw } from 'lucide-react';
import { DRUM_VOICES } from '../audio/drumSynth';

export type SeqGrid = boolean[][];

export const SEQ_PRESETS: Record<string, SeqGrid> = {
  HOUSE: [
    [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false],
    [false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false],
    [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
    [false, false, true, false, false, false, true, false, false, false, true, false, false, false, true, false],
  ],
  TRAP: [
    [true, false, false, false, false, false, false, true, false, false, true, false, false, false, false, false],
    [false, false, false, false, false, false, false, false, true, false, false, false, false, false, false, false],
    [false, false, false, false, false, false, false, false, true, false, false, false, false, false, false, true],
    [true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true],
  ],
  BREAK: [
    [true, false, false, false, false, false, false, false, false, false, true, false, false, false, false, false],
    [false, false, false, false, true, false, false, true, false, true, false, false, true, false, false, false],
    [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
    [true, false, true, false, true, false, true, false, true, false, true, false, true, false, true, true],
  ],
  CLEAR: [
    Array(16).fill(false),
    Array(16).fill(false),
    Array(16).fill(false),
    Array(16).fill(false),
  ],
};

interface SequencerPanelProps {
  playing: boolean;
  bpm: number;
  level: number;
  cueEnabled: boolean;
  currentStep: number;
  grid: SeqGrid;
  onTogglePlay: () => void;
  onBpmChange: (bpm: number) => void;
  onSyncToDeck: () => void;
  onLevelChange: (val01: number) => void;
  onCueToggle: () => void;
  onToggleStep: (voiceIdx: number, stepIdx: number) => void;
  onTriggerVoice: (voiceIdx: number) => void;
  onLoadPreset: (name: keyof typeof SEQ_PRESETS) => void;
}

export const SequencerPanel: React.FC<SequencerPanelProps> = ({
  playing,
  bpm,
  level,
  cueEnabled,
  currentStep,
  grid,
  onTogglePlay,
  onBpmChange,
  onSyncToDeck,
  onLevelChange,
  onCueToggle,
  onToggleStep,
  onTriggerVoice,
  onLoadPreset,
}) => {
  return (
    <section className="sob-box p-3 flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-900/60 pb-2">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold tracking-widest text-amber-400">
            TR-S SEQUENCER // 16-STEP
          </span>
          <span className="text-[10px] text-zinc-500">
            DJ-202 SYNC (0xEA) · START/STOP (0xFA/0xFC)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[10px]">
          <button
            type="button"
            onClick={onTogglePlay}
            className={`px-2.5 py-1 border font-bold uppercase flex items-center gap-1 ${
              playing
                ? 'border-emerald-400 bg-emerald-500 text-black'
                : 'border-red-700 bg-red-950/30 text-red-300 hover:bg-red-600 hover:text-white'
            }`}
          >
            {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            {playing ? 'STOP' : 'START'}
          </button>

          <button
            type="button"
            onClick={onSyncToDeck}
            className="px-2 py-1 border border-cyan-500/70 text-cyan-300 hover:bg-cyan-500 hover:text-black font-bold uppercase flex items-center gap-1"
            title="Sync sequencer & DJ-202 hardware TR-S BPM to active deck"
          >
            <RefreshCw className="h-3 w-3" />
            SYNC BPM
          </button>

          <div className="flex items-center gap-1 border border-zinc-800 bg-black px-2 py-0.5">
            <span className="text-zinc-500">BPM</span>
            <input
              type="number"
              min={60}
              max={200}
              step={0.5}
              value={Math.round(bpm * 10) / 10}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v)) onBpmChange(Math.max(60, Math.min(200, v)));
              }}
              className="w-14 bg-transparent text-white font-bold outline-none text-right"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-black border border-zinc-800 px-2 py-1">
            <span className="text-zinc-400">LVL {Math.round(level * 100)}%</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={level}
              onChange={(e) => onLevelChange(parseFloat(e.target.value))}
              className="dj-slider h-1.5 w-20"
            />
          </div>

          <button
            type="button"
            onClick={onCueToggle}
            className={`px-2 py-1 border flex items-center gap-1 font-bold ${
              cueEnabled
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                : 'border-zinc-800 text-zinc-500 hover:text-white'
            }`}
            title="Sequencer Cue / Monitor"
          >
            <Headphones className="h-3 w-3" />
            CUE
          </button>

          <div className="flex gap-1">
            {(['HOUSE', 'TRAP', 'BREAK', 'CLEAR'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => onLoadPreset(p)}
                className="px-1.5 py-1 border border-zinc-800 text-zinc-400 hover:border-amber-400 hover:text-white"
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4 x 16 Step Matrix */}
      <div className="flex flex-col gap-1 overflow-x-auto">
        {DRUM_VOICES.map((voice, vIdx) => (
          <div key={voice} className="flex items-center gap-1.5 min-w-[640px]">
            <button
              type="button"
              onClick={() => onTriggerVoice(vIdx)}
              className="w-16 shrink-0 py-1 border border-zinc-800 bg-black text-[9px] font-bold text-zinc-300 hover:border-amber-400 hover:text-amber-300"
              title={`Preview ${voice} (mapped to DJ-202 Sampler Pad ${vIdx + 1})`}
            >
              {voice}
            </button>
            <div className="flex-1 grid grid-cols-16 gap-1" style={{ gridTemplateColumns: 'repeat(16, minmax(0, 1fr))' }}>
              {grid[vIdx].map((active, sIdx) => {
                const isPlayhead = playing && currentStep === sIdx;
                const isBeatStart = sIdx % 4 === 0;
                return (
                  <button
                    key={sIdx}
                    type="button"
                    onClick={() => onToggleStep(vIdx, sIdx)}
                    className={`h-6 border text-[8px] font-bold transition ${
                      active
                        ? isPlayhead
                          ? 'border-white bg-amber-400 text-black'
                          : 'border-amber-500 bg-amber-500/30 text-amber-200'
                        : isPlayhead
                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                          : isBeatStart
                            ? 'border-zinc-700 bg-zinc-950 text-zinc-500 hover:border-amber-500'
                            : 'border-zinc-900 bg-black text-zinc-700 hover:border-zinc-600'
                    }`}
                  >
                    {sIdx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
