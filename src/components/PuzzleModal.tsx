import { useState } from 'react';
import { X, RotateCw, Check } from 'lucide-react';
import type { PuzzleType } from '../game/types';

interface PuzzleModalProps {
  puzzle: PuzzleType;
  onClose: () => void;
  onSolved: (puzzle: PuzzleType) => void;
}

export function PuzzleModal({ puzzle, onClose, onSolved }: PuzzleModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#06090e]/75 px-4">
      <div className="w-full max-w-lg bg-[#0d151f] border border-white/15 rounded-lg p-6 animate-fade-in-up">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-xl text-[#f3f0e8]">
            {puzzle === 'circuit'
              ? 'Radio Relay Circuit'
              : puzzle === 'keypad'
                ? 'Blackwood Gate Lock'
                : 'Observatory Harmonic Dial'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-white/10 text-[#9db0c2] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {puzzle === 'circuit' && <CircuitPuzzle onSolved={() => onSolved('circuit')} />}
        {puzzle === 'keypad' && <KeypadPuzzle onSolved={() => onSolved('keypad')} />}
        {puzzle === 'harmonic' && <HarmonicPuzzle onSolved={() => onSolved('harmonic')} />}
      </div>
    </div>
  );
}

/** 3x3 rotatable straight/elbow relay conduit puzzle */
function CircuitPuzzle({ onSolved }: { onSolved: () => void }) {
  // Simple clear 3x3 middle row solution: all horizontal straight pipes (rot % 2 === 0)
  // Top & bottom add flavor/decoys; rotating the middle path straight across completes the relay!
  const [rots, setRots] = useState([1, 0, 1, 1, 1, 1, 0, 1, 0]);
  const [hint, setHint] = useState(false);

  const isSolved = rots[3] % 2 === 0 && rots[4] % 2 === 0 && rots[5] % 2 === 0;

  const rotate = (idx: number) => {
    setRots((prev) => {
      const next = [...prev];
      next[idx] = (next[idx] + 1) % 4;
      if (next[3] % 2 === 0 && next[4] % 2 === 0 && next[5] % 2 === 0) {
        window.setTimeout(onSolved, 450);
      }
      return next;
    });
  };

  return (
    <div>
      <p className="text-xs text-[#b8c6d4] mb-4">
        Rotate the middle relay conduits until power flows cleanly from the golden source (left)
        to the teal tower core (right).
      </p>

      <div className="flex items-center justify-center gap-3 my-4">
        <span className="text-[11px] font-mono text-[#e8b96a]">PWR</span>
        <div className="grid grid-cols-3 gap-2">
          {rots.map((r, idx) => {
            const powered = idx >= 3 && idx <= 5 && r % 2 === 0;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => rotate(idx)}
                className={`w-20 h-20 rounded border flex items-center justify-center transition-all cursor-pointer ${
                  powered
                    ? 'bg-[#112628] border-[#5cd1c6]/70'
                    : 'bg-[#15202d] border-white/15 hover:border-[#e8b96a]/55'
                }`}
              >
                <div
                  className="w-full h-3 rounded-sm transition-transform duration-150"
                  style={{
                    transform: `rotate(${r * 90}deg)`,
                    background: powered ? '#5cd1c6' : idx >= 3 && idx <= 5 ? '#e8b96a' : '#526273',
                  }}
                />
              </button>
            );
          })}
        </div>
        <span className="text-[11px] font-mono text-[#5cd1c6]">OUT</span>
      </div>

      <div className="flex items-center justify-between mt-5">
        <button
          type="button"
          onClick={() => setHint((h) => !h)}
          className="text-xs text-[#5cd1c6] hover:underline cursor-pointer"
        >
          {hint ? 'Aariz: “Align all three bars in the center row horizontally!”' : 'Ask Aariz for a hint'}
        </button>
        {isSolved && (
          <span className="flex items-center gap-1 text-xs font-semibold text-[#5cd1c6]">
            <Check className="w-4 h-4" /> Relay Restored
          </span>
        )}
      </div>
    </div>
  );
}

/** 3-digit combination keypad derived from Blackwood Estate memorial plaque (1874, 2 chimes -> 742) */
function KeypadPuzzle({ onSolved }: { onSolved: () => void }) {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState('');
  const [hint, setHint] = useState(false);

  const press = (d: string) => {
    setError('');
    if (digits.length >= 3) return;
    const next = digits + d;
    setDigits(next);
    if (next.length === 3) {
      if (next === '742') {
        window.setTimeout(onSolved, 380);
      } else {
        setError('Lock clicked shut. Check the memorial plaque outside the gate.');
        window.setTimeout(() => setDigits(''), 700);
      }
    }
  };

  return (
    <div className="flex flex-col items-center">
      <p className="text-xs text-[#b8c6d4] text-center mb-4">
        Enter the 3-digit gate code deduced from Blackwood’s founding year plaque and chime echo.
      </p>

      <div className="w-48 py-3 mb-4 rounded bg-[#070b10] border border-white/15 text-center font-mono text-2xl tracking-[0.45em] text-[#e8b96a] tabular-nums">
        {digits.padEnd(3, '·')}
      </div>

      <div className="grid grid-cols-3 gap-2 w-56">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '←'].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              if (k === 'C') setDigits('');
              else if (k === '←') setDigits((d) => d.slice(0, -1));
              else press(k);
            }}
            className="h-12 rounded bg-[#15202d] hover:bg-[#1f2f42] border border-white/10 font-mono text-sm font-semibold text-[#eef2f6] cursor-pointer"
          >
            {k}
          </button>
        ))}
      </div>

      {error && <p className="mt-3 text-xs text-[#e0897c]">{error}</p>}

      <button
        type="button"
        onClick={() => setHint((h) => !h)}
        className="mt-4 text-xs text-[#5cd1c6] hover:underline cursor-pointer"
      >
        {hint ? 'Aariz: “Founded 1874, tolls TWO times. Try the last two digits of the year, then 2.”' : 'Ask Aariz for a hint'}
      </button>
    </div>
  );
}

/** Harmonic Dial Frequency Matching Puzzle */
function HarmonicPuzzle({ onSolved }: { onSolved: () => void }) {
  const [rings, setRings] = useState([2, 6, 4]); // target: [5, 5, 5]
  const target = [5, 5, 5];
  const matched = rings.every((v, i) => v === target[i]);

  const setRing = (idx: number, val: number) => {
    setRings((prev) => {
      const next = [...prev];
      next[idx] = val;
      if (next.every((v, i) => v === target[i])) {
        window.setTimeout(onSolved, 420);
      }
      return next;
    });
  };

  return (
    <div>
      <p className="text-xs text-[#b8c6d4] mb-4">
        Tune all three harmonic resonators until each amber frequency locks onto the center line (5).
      </p>

      <div className="space-y-4">
        {['Low Basin', 'Pinewood Mid', 'Summit High'].map((label, i) => {
          const ok = rings[i] === target[i];
          return (
            <div key={label} className="bg-[#131d29] border border-white/10 rounded p-3">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="text-[#dce4ec] font-medium">{label}</span>
                <span className={`font-mono tabular-nums ${ok ? 'text-[#5cd1c6]' : 'text-[#e8b96a]'}`}>
                  {rings[i]} / 9 {ok ? '· LOCKED' : ''}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={9}
                value={rings[i]}
                onChange={(e) => setRing(i, Number(e.target.value))}
                className="w-full accent-[#5cd1c6] cursor-pointer"
              />
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex items-center justify-between text-xs">
        <button
          type="button"
          onClick={() => setRings([2, 6, 4])}
          className="flex items-center gap-1 text-[#9fb0c2] hover:text-white cursor-pointer"
        >
          <RotateCw className="w-3.5 h-3.5" /> Reset
        </button>
        {matched && (
          <span className="text-[#5cd1c6] font-semibold flex items-center gap-1">
            <Check className="w-4 h-4" /> Resonators Aligned
          </span>
        )}
      </div>
    </div>
  );
}
