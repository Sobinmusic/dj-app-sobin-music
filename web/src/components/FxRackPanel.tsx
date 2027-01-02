import React from 'react';

export interface DeckFxState {
  slipActive: boolean;
  slipDiv: number;
  brakeActive: boolean;
  brakeDur: number;
  echoActive: boolean;
  echoWet: number;
  echoFeedback: number;
  crushActive: boolean;
  crushMacro: number;
  gaterActive: boolean;
  gaterDiv: number;
  gaterDepth: number;
}

export const DEFAULT_FX_STATE: DeckFxState = {
  slipActive: false,
  slipDiv: 0.25,
  brakeActive: false,
  brakeDur: 0.8,
  echoActive: false,
  echoWet: 0.45,
  echoFeedback: 0.55,
  crushActive: false,
  crushMacro: 0.35,
  gaterActive: false,
  gaterDiv: 0.25,
  gaterDepth: 0.9,
};

interface FxRackPanelProps {
  target: 'A' | 'B' | 'AB';
  onTargetChange: (t: 'A' | 'B' | 'AB') => void;
  fxState: DeckFxState;
  onUpdateFx: (patch: Partial<DeckFxState>) => void;
}

export const FxRackPanel: React.FC<FxRackPanelProps> = ({
  target,
  onTargetChange,
  fxState,
  onUpdateFx,
}) => {
  return (
    <section className="sob-box p-3 flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-900/60 pb-2">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold tracking-widest text-red-500">
            RUST DSP FX RACK
          </span>
          <span className="text-[10px] text-zinc-500">ZERO-ALLOCATION AUDIO THREAD</span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[10px]">
          <div className="flex items-center gap-1.5 bg-black border border-zinc-800 px-2 py-0.5">
            <span className="text-amber-400 font-bold" title="FX Gain / Wet Send (DJ-202 FX Knob 1)">
              FX GAIN {Math.round(fxState.echoWet * 100)}%
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={fxState.echoWet}
              onChange={(e) => onUpdateFx({ echoWet: parseFloat(e.target.value) })}
              className="dj-slider h-1.5 w-20"
            />
          </div>
          <div className="flex items-center gap-1">
            <span className="text-zinc-400 mr-1">ASSIGN:</span>
            {(['A', 'B', 'AB'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onTargetChange(t)}
                className={`px-2 py-0.5 border font-bold ${
                  target === t
                    ? 'border-red-500 bg-red-600 text-white'
                    : 'border-zinc-800 text-zinc-400 hover:border-red-600'
                }`}
              >
                {t === 'AB' ? 'A + B' : `DECK ${t}`}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-[10px]">
        {/* 1. Slip Roll */}
        <div className="bg-black border border-zinc-800 p-2 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => onUpdateFx({ slipActive: !fxState.slipActive })}
            className={`py-1.5 border font-bold uppercase ${
              fxState.slipActive
                ? 'border-red-500 bg-red-600 text-white'
                : 'border-zinc-700 text-zinc-300 hover:border-red-500'
            }`}
          >
            1. SLIP ROLL {fxState.slipActive ? 'ON' : 'OFF'}
          </button>
          <div className="grid grid-cols-4 gap-1">
            {[
              [0.5, '1/2'],
              [0.25, '1/4'],
              [0.125, '1/8'],
              [0.0625, '1/16'],
            ].map(([div, label]) => (
              <button
                key={String(div)}
                type="button"
                onClick={() => onUpdateFx({ slipDiv: Number(div) })}
                className={`py-1 border text-[9px] ${
                  fxState.slipDiv === div
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300 font-bold'
                    : 'border-zinc-800 text-zinc-500'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* 2. Vinyl Brake */}
        <div className="bg-black border border-zinc-800 p-2 flex flex-col gap-1.5">
          <button
            type="button"
            onPointerDown={() => onUpdateFx({ brakeActive: true })}
            onPointerUp={() => onUpdateFx({ brakeActive: false })}
            onPointerLeave={() => {
              if (fxState.brakeActive) onUpdateFx({ brakeActive: false });
            }}
            className={`py-1.5 border font-bold uppercase ${
              fxState.brakeActive
                ? 'border-amber-400 bg-amber-500 text-black'
                : 'border-zinc-700 text-zinc-300 hover:border-amber-500'
            }`}
          >
            2. VINYL BRAKE (HOLD)
          </button>
          <div className="flex justify-between text-zinc-400">
            <span>TIME</span>
            <span>{fxState.brakeDur.toFixed(1)}s</span>
          </div>
          <input
            type="range"
            min={0.2}
            max={2.0}
            step={0.1}
            value={fxState.brakeDur}
            onChange={(e) => onUpdateFx({ brakeDur: parseFloat(e.target.value) })}
            className="dj-slider h-1.5 w-full"
          />
        </div>

        {/* 3. Dub Echo / Freeze */}
        <div className="bg-black border border-zinc-800 p-2 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => onUpdateFx({ echoActive: !fxState.echoActive })}
            className={`py-1.5 border font-bold uppercase ${
              fxState.echoActive
                ? 'border-red-500 bg-red-600 text-white'
                : 'border-zinc-700 text-zinc-300 hover:border-red-500'
            }`}
          >
            3. DUB ECHO {fxState.echoFeedback >= 0.99 ? '[FREEZE]' : fxState.echoActive ? 'ON' : 'OFF'}
          </button>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-0.5">
              <span className="text-zinc-500">WET {Math.round(fxState.echoWet * 100)}%</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={fxState.echoWet}
                onChange={(e) => onUpdateFx({ echoWet: parseFloat(e.target.value) })}
                className="dj-slider h-1.5 w-full"
              />
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-zinc-500">FB {Math.round(fxState.echoFeedback * 100)}%</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={fxState.echoFeedback}
                onChange={(e) => onUpdateFx({ echoFeedback: parseFloat(e.target.value) })}
                className="dj-slider h-1.5 w-full"
              />
            </div>
          </div>
        </div>

        {/* 4. Bitcrusher + 24dB SVF */}
        <div className="bg-black border border-zinc-800 p-2 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => onUpdateFx({ crushActive: !fxState.crushActive })}
            className={`py-1.5 border font-bold uppercase ${
              fxState.crushActive
                ? 'border-red-500 bg-red-600 text-white'
                : 'border-zinc-700 text-zinc-300 hover:border-red-500'
            }`}
          >
            4. CRUSH + SVF {fxState.crushActive ? 'ON' : 'OFF'}
          </button>
          <div className="flex justify-between text-zinc-400">
            <span>MACRO SWEEP</span>
            <span>{Math.round(fxState.crushMacro * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={fxState.crushMacro}
            onChange={(e) => onUpdateFx({ crushMacro: parseFloat(e.target.value) })}
            className="dj-slider h-1.5 w-full"
          />
        </div>

        {/* 5. Gater / Slicer */}
        <div className="bg-black border border-zinc-800 p-2 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => onUpdateFx({ gaterActive: !fxState.gaterActive })}
            className={`py-1.5 border font-bold uppercase ${
              fxState.gaterActive
                ? 'border-red-500 bg-red-600 text-white'
                : 'border-zinc-700 text-zinc-300 hover:border-red-500'
            }`}
          >
            5. GATER {fxState.gaterActive ? 'ON' : 'OFF'}
          </button>
          <div className="flex items-center gap-1.5">
            {[
              [0.5, '1/8'],
              [0.25, '1/16'],
            ].map(([div, label]) => (
              <button
                key={String(div)}
                type="button"
                onClick={() => onUpdateFx({ gaterDiv: Number(div) })}
                className={`flex-1 py-0.5 border text-[9px] ${
                  fxState.gaterDiv === div
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300 font-bold'
                    : 'border-zinc-800 text-zinc-500'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={fxState.gaterDepth}
            onChange={(e) => onUpdateFx({ gaterDepth: parseFloat(e.target.value) })}
            className="dj-slider h-1.5 w-full"
          />
        </div>
      </div>
    </section>
  );
};
