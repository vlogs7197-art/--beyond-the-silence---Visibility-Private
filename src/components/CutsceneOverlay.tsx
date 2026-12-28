import { SkipForward } from 'lucide-react';
import type { CutsceneSequence } from '../game/types';

interface CutsceneOverlayProps {
  sequence: CutsceneSequence;
  frameIndex: number;
  onAdvance: () => void;
  onSkip: () => void;
}

export function CutsceneOverlay({ sequence, frameIndex, onAdvance, onSkip }: CutsceneOverlayProps) {
  const frame = sequence.frames[Math.min(frameIndex, sequence.frames.length - 1)];
  if (!frame) return null;

  const speakerAccent =
    frame.speaker === 'aariz'
      ? 'text-[#5cd1c6]'
      : frame.speaker === 'subhan'
        ? 'text-[#9bd07c]'
        : 'text-[#e8b96a]';

  return (
    <div
      className="fixed inset-0 z-30 flex flex-col justify-between cursor-pointer"
      onClick={onAdvance}
    >
      {/* Top letterbox bar */}
      <div className="h-[11vh] min-h-[68px] bg-[#070a0f] flex items-center justify-between px-8 border-b border-white/8">
        <span className="font-display text-sm tracking-[0.2em] text-[#d9d4c7]">
          {sequence.title || 'Beyond the Silence'}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSkip();
          }}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-white/8 hover:bg-white/15 text-xs text-[#e3e8ee] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <SkipForward className="w-3.5 h-3.5" />
          Skip
        </button>
      </div>

      {/* Bottom letterbox bar with subtitle */}
      <div className="min-h-[14vh] bg-[#070a0f] px-6 py-5 border-t border-white/8 flex flex-col items-center justify-center text-center">
        <div key={`${sequence.id}-${frameIndex}`} className="max-w-3xl animate-subtitle">
          {frame.speakerName && (
            <p className={`text-xs font-semibold tracking-[0.14em] uppercase mb-1.5 ${speakerAccent}`}>
              {frame.speakerName}
            </p>
          )}
          <p className="text-base md:text-lg text-[#f2efe9] leading-relaxed font-normal">
            {frame.text}
          </p>
        </div>
        <p className="mt-2.5 text-[11px] text-[#7f8c9b]">
          Click or press Space to continue · {frameIndex + 1} / {sequence.frames.length}
        </p>
      </div>
    </div>
  );
}
