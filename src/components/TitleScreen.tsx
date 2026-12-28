import { useState } from 'react';
import { ChevronDown, ChevronUp, Compass, Play, RotateCcw, SlidersHorizontal } from 'lucide-react';

interface LoadingInfo {
  loading: boolean;
  progress: number;
  status: string;
  loadedAssets: string[];
  errors: string[];
}

interface TitleScreenProps {
  hasSave: boolean;
  loadingState?: LoadingInfo;
  onNewGame: () => void;
  onContinue: () => void;
  onOpenSettings?: () => void;
}

export function TitleScreen({ hasSave, loadingState, onNewGame, onContinue, onOpenSettings }: TitleScreenProps) {
  const [showAssets, setShowAssets] = useState(false);
  const isLoading = Boolean(loadingState?.loading);
  const progress = loadingState?.progress ?? 100;

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between pointer-events-none">
      {/* Subtle top and bottom cinematic gradients so the live 3D Solmere world stays clear */}
      <div className="h-32 bg-gradient-to-b from-[#0b1017]/80 to-transparent" />

      <div className="flex flex-col items-center text-center px-6 -mt-8 pointer-events-auto animate-fade-in-up">
        <p className="text-xs tracking-[0.28em] uppercase text-[#e8b96a] font-medium mb-3">
          Solmere Valley · An Open-World Story Adventure
        </p>
        <h1
          className="font-display text-5xl md:text-7xl font-semibold tracking-[0.06em] text-[#f4f1ea] max-w-4xl"
          style={{ textShadow: '0 6px 28px rgba(0,0,0,0.65)' }}
        >
          Beyond the Silence
        </h1>
        <p className="mt-4 max-w-lg text-sm md:text-base text-[#d2dae3] leading-relaxed">
          Step off the last bus as Muzammil, meet Aariz by the overlook lamp, and uncover what
          Subhan left humming across the mountains, river, and hidden Echo Vault.
        </p>

        {/* Stage 2 GLB / HDRI Real Asset Loading Progress */}
        {loadingState && isLoading && (
          <div className="mt-7 w-full max-w-sm bg-[#0d141d]/90 border border-white/14 rounded-md px-4 py-3 text-left">
            <div className="flex items-center justify-between text-[11px] text-[#dce4ed] mb-1.5">
              <span className="truncate pr-2">{loadingState.status}</span>
              <span className="font-mono tabular-nums text-[#e8b96a] shrink-0">{progress}%</span>
            </div>
            <div className="h-1.5 w-full rounded-sm bg-black/55 overflow-hidden">
              <div
                className="h-full bg-[#e8b96a] transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <button
            onClick={onNewGame}
            disabled={isLoading}
            className="flex items-center gap-2.5 px-8 py-3.5 rounded-md bg-[#e8b96a] text-[#0b1017] font-semibold text-sm tracking-wide hover:bg-[#f0c982] active:scale-[0.98] disabled:opacity-55 disabled:cursor-wait transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play className="w-4 h-4 fill-current" />
            {isLoading ? 'Loading 3D Assets...' : hasSave ? 'New Journey' : 'Begin Journey'}
          </button>

          {hasSave && !isLoading && (
            <button
              onClick={onContinue}
              className="flex items-center gap-2.5 px-7 py-3.5 rounded-md bg-[#111923]/92 border border-white/20 text-[#f2f4f7] font-medium text-sm tracking-wide hover:bg-[#192432] transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              Continue Save
            </button>
          )}

          {onOpenSettings && (
            <button
              onClick={onOpenSettings}
              className="flex items-center gap-2 px-5 py-3.5 rounded-md bg-[#111923]/92 border border-white/20 text-[#e6edf5] font-medium text-sm tracking-wide hover:bg-[#192432] transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#e8bf68]" />
              Graphics
            </button>
          )}
        </div>

        {/* Subtle collapsible loaded real-asset manifest after load */}
        {loadingState && !isLoading && loadingState.loadedAssets.length > 0 && (
          <div className="mt-5 flex flex-col items-center">
            <button
              type="button"
              onClick={() => setShowAssets((v) => !v)}
              className="flex items-center gap-1.5 px-3 py-1 rounded bg-[#0c121a]/80 border border-white/12 text-[11px] text-[#c7d3df] hover:text-white cursor-pointer"
            >
              {showAssets ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              <span>
                {loadingState.loadedAssets.length} Real 3D Assets Loaded
                {loadingState.errors.length > 0 ? ` (${loadingState.errors.length} fallback)` : ''}
              </span>
            </button>
            {showAssets && (
              <div className="mt-2 max-w-md w-full bg-[#0c121a]/94 border border-white/14 rounded-md px-3.5 py-2.5 text-left text-[10px] text-[#cdd7e3] space-y-0.5 max-h-36 overflow-y-auto">
                {loadingState.loadedAssets.map((a) => (
                  <div key={a} className="truncate">
                    · {a}
                  </div>
                ))}
                {loadingState.errors.map((e) => (
                  <div key={e} className="text-[#e29b8f] truncate">
                    ! {e}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="pb-7 pt-16 px-8 bg-gradient-to-t from-[#0b1017]/88 to-transparent flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#b8c4d1]">
        <div className="flex items-center gap-2">
          <Compass className="w-3.5 h-3.5 text-[#e8b96a]" />
          <span>WASD Move / Drive</span>
          <span aria-hidden="true">·</span>
          <span>Mouse Drag Look</span>
          <span aria-hidden="true">·</span>
          <span>E Interact / Enter Vehicle</span>
          <span aria-hidden="true">·</span>
          <span>T Talk to Aariz</span>
        </div>
        <div>
          <span>Muzammil</span>
          <span aria-hidden="true"> · </span>
          <span>Aariz</span>
          <span aria-hidden="true"> · </span>
          <span>Subhan</span>
        </div>
      </div>
    </div>
  );
}
