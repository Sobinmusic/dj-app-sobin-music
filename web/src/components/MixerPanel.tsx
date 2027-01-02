import React from 'react';
import { Headphones } from 'lucide-react';
import { DeckId } from '../audio/audioEngine';

export interface ChannelMixerState {
  gain: number;
  eqHigh: number;
  eqMid: number;
  eqLow: number;
  filter: number;
  volume: number;
  cueEnable: boolean;
}

interface MixerPanelProps {
  chA: ChannelMixerState;
  chB: ChannelMixerState;
  crossfader: number;
  xfaderCurve: number;
  xfaderReverse: boolean;
  cueMix: number;
  masterGain: number;
  masterPeakL: number;
  masterPeakR: number;
  onChannelChange: (deck: DeckId, patch: Partial<ChannelMixerState>) => void;
  onCrossfader: (val: number) => void;
  onXfaderCurve: (val: number) => void;
  onXfaderReverse: (rev: boolean) => void;
  onCueMix: (val: number) => void;
  onMasterGain: (val: number) => void;
}

export const MixerPanel: React.FC<MixerPanelProps> = ({
  chA,
  chB,
  crossfader,
  xfaderCurve,
  xfaderReverse,
  cueMix,
  masterGain,
  masterPeakL,
  masterPeakR,
  onChannelChange,
  onCrossfader,
  onXfaderCurve,
  onXfaderReverse,
  onCueMix,
  onMasterGain,
}) => {
  const renderChannelStrip = (deck: DeckId, state: ChannelMixerState, label: string) => (
    <div className="flex flex-col gap-1.5 bg-black border border-zinc-800 p-2">
      <div className="flex items-center justify-between border-b border-zinc-800 pb-1">
        <span className="text-[10px] font-bold text-red-500">{label}</span>
        <button
          type="button"
          onClick={() => onChannelChange(deck, { cueEnable: !state.cueEnable })}
          className={`p-1 border text-[9px] flex items-center gap-0.5 ${
            state.cueEnable
              ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
              : 'border-zinc-800 text-zinc-500 hover:text-zinc-300'
          }`}
          title="Headphone Cue"
        >
          <Headphones className="h-3 w-3" />
        </button>
      </div>

      {(
        [
          ['TRIM', 'gain', state.gain],
          ['HI', 'eqHigh', state.eqHigh],
          ['MID', 'eqMid', state.eqMid],
          ['LOW', 'eqLow', state.eqLow],
        ] as const
      ).map(([name, key, val]) => (
        <div key={key} className="flex flex-col gap-0.5">
          <div className="flex justify-between text-[9px] text-zinc-400">
            <span>{name}</span>
            <button
              type="button"
              onClick={() => onChannelChange(deck, { [key]: 1.0 })}
              className="hover:text-white"
              title="Double-click or click to reset 0dB"
            >
              {Math.round(val * 100)}%
            </button>
          </div>
          <input
            type="range"
            min={0}
            max={2}
            step={0.02}
            value={val}
            onChange={(e) => onChannelChange(deck, { [key]: parseFloat(e.target.value) })}
            className="dj-slider h-1.5 w-full"
          />
        </div>
      ))}

      <div className="flex flex-col gap-0.5 pt-0.5">
        <div className="flex justify-between text-[9px] text-cyan-300">
          <span title="Bipolar DJ Filter: Left=LPF, Center=Flat, Right=HPF (shared mix bus)">
            FILTER
          </span>
          <button
            type="button"
            onClick={() => onChannelChange(deck, { filter: 0 })}
            className="hover:text-white"
            title="Reset filter to flat"
          >
            {Math.abs(state.filter) < 0.04
              ? 'FLAT'
              : state.filter < 0
                ? `LP ${Math.round(-state.filter * 100)}%`
                : `HP ${Math.round(state.filter * 100)}%`}
          </button>
        </div>
        <input
          type="range"
          min={-1}
          max={1}
          step={0.02}
          value={state.filter}
          onChange={(e) => onChannelChange(deck, { filter: parseFloat(e.target.value) })}
          className="dj-slider h-1.5 w-full"
        />
      </div>

      <div className="flex flex-col gap-0.5 pt-1 border-t border-zinc-800">
        <div className="flex justify-between text-[9px] text-zinc-300 font-bold">
          <span>VOL</span>
          <span>{Math.round(state.volume * 100)}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={1.2}
          step={0.01}
          value={state.volume}
          onChange={(e) => onChannelChange(deck, { volume: parseFloat(e.target.value) })}
          className="dj-slider h-1.5 w-full"
        />
      </div>
    </div>
  );

  const mL = Math.min(100, Math.round(masterPeakL * 100));
  const mR = Math.min(100, Math.round(masterPeakR * 100));

  return (
    <div className="sob-box p-3 flex flex-col justify-between gap-2.5 min-w-[250px]">
      <div className="flex items-center justify-between border-b border-red-900/60 pb-1.5">
        <span className="text-[11px] font-bold tracking-widest text-white">MIXER // 2-CH</span>
        <div className="flex items-center gap-1 w-20">
          <div className="flex-1 flex flex-col gap-0.5">
            <div className="h-1 bg-zinc-900">
              <div className="h-full bg-red-500" style={{ width: `${mL}%` }} />
            </div>
            <div className="h-1 bg-zinc-900">
              <div className="h-full bg-red-500" style={{ width: `${mR}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* Master + Cue Mix */}
      <div className="grid grid-cols-2 gap-2 text-[9px] bg-black border border-zinc-800 p-2">
        <div className="flex flex-col gap-0.5">
          <span className="text-zinc-400">MASTER {Math.round(masterGain * 100)}%</span>
          <input
            type="range"
            min={0}
            max={1.5}
            step={0.01}
            value={masterGain}
            onChange={(e) => onMasterGain(parseFloat(e.target.value))}
            className="dj-slider h-1.5 w-full"
          />
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-zinc-400">CUE/MST {Math.round(cueMix * 100)}%</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={cueMix}
            onChange={(e) => onCueMix(parseFloat(e.target.value))}
            className="dj-slider h-1.5 w-full"
          />
        </div>
      </div>

      {/* Channel A & B Strips */}
      <div className="grid grid-cols-2 gap-2">
        {renderChannelStrip(0, chA, 'CH A')}
        {renderChannelStrip(1, chB, 'CH B')}
      </div>

      {/* Crossfader + Curve + Hamster */}
      <div className="bg-black border border-red-900/70 p-2 flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-[9px]">
          <span className="font-bold text-white">XFADER</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onXfaderCurve(xfaderCurve > 0.5 ? 0.0 : 1.0)}
              className={`px-1.5 py-0.5 border ${
                xfaderCurve > 0.5
                  ? 'border-red-500 bg-red-600 text-white font-bold'
                  : 'border-zinc-700 text-zinc-400'
              }`}
              title="Toggle Sharp Scratch Cut-In vs Smooth Blend"
            >
              {xfaderCurve > 0.5 ? 'SHARP CUT' : 'SMOOTH'}
            </button>
            <button
              type="button"
              onClick={() => onXfaderReverse(!xfaderReverse)}
              className={`px-1.5 py-0.5 border ${
                xfaderReverse
                  ? 'border-amber-500 bg-amber-500 text-black font-bold'
                  : 'border-zinc-700 text-zinc-400'
              }`}
              title="Hamster / Reverse Crossfader"
            >
              REV
            </button>
          </div>
        </div>
        <input
          type="range"
          min={-1}
          max={1}
          step={0.01}
          value={crossfader}
          onChange={(e) => onCrossfader(parseFloat(e.target.value))}
          className="dj-slider h-2 w-full"
        />
        <div className="flex justify-between text-[9px] text-zinc-500">
          <span>DECK A</span>
          <button type="button" onClick={() => onCrossfader(0)} className="text-red-400 hover:underline">
            CENTER
          </button>
          <span>DECK B</span>
        </div>
      </div>
    </div>
  );
};
