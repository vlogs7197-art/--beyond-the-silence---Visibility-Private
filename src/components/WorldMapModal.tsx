import { useEffect, useRef } from 'react';
import { Navigation, X } from 'lucide-react';
import { LANDMARKS, riverCenterZ } from '../game/terrain';
import type { HudSnapshot } from '../game/types';

interface WorldMapModalProps {
  snap: HudSnapshot;
  onClose: () => void;
  onFastTravel: (landmarkId: string) => void;
}

export function WorldMapModal({ snap, onClose, onFastTravel }: WorldMapModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const w = c.width;
    const h = c.height;
    ctx.fillStyle = '#0f1720';
    ctx.fillRect(0, 0, w, h);

    const tx = (wx: number) => ((wx + 185) / 370) * w;
    const ty = (wz: number) => ((wz + 195) / 360) * h;

    // Biome regions
    ctx.fillStyle = 'rgba(56, 86, 52, 0.35)'; // Pinewood west
    ctx.fillRect(tx(-165), ty(-105), tx(-48) - tx(-165), ty(42) - ty(-105));
    ctx.fillStyle = 'rgba(90, 108, 72, 0.25)'; // Countryside south
    ctx.fillRect(tx(-155), ty(90), tx(155) - tx(-155), ty(155) - ty(90));
    ctx.fillStyle = 'rgba(110, 118, 126, 0.28)'; // North peak
    ctx.fillRect(tx(-160), ty(-190), tx(160) - tx(-160), ty(-70) - ty(-190));

    // River
    ctx.strokeStyle = 'rgba(72, 168, 194, 0.65)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    for (let x = -180; x <= 180; x += 10) {
      const px = tx(x);
      const py = ty(riverCenterZ(x));
      if (x === -180) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Roads
    ctx.strokeStyle = 'rgba(218, 224, 232, 0.32)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(tx(0), ty(-146));
    ctx.lineTo(tx(0), ty(135));
    ctx.moveTo(tx(-115), ty(0));
    ctx.lineTo(tx(106), ty(0));
    ctx.stroke();

    // Landmarks
    for (const lm of LANDMARKS) {
      const disc = snap.discoveredLandmarks.includes(lm.id);
      const px = tx(lm.x);
      const py = ty(lm.z);
      ctx.fillStyle = disc ? '#e8b96a' : 'rgba(180,192,205,0.45)';
      ctx.beginPath();
      ctx.arc(px, py, disc ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '500 10px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = disc ? '#eef2f6' : 'rgba(180,192,205,0.6)';
      ctx.fillText(lm.name, px + 7, py + 3);
    }

    // Active Mission marker
    if (snap.activeMission) {
      const mx = tx(snap.activeMission.waypoint.x);
      const my = ty(snap.activeMission.waypoint.z);
      ctx.strokeStyle = '#e8b96a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(mx, my, 9, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Vehicles
    for (const v of snap.vehiclesPositions) {
      ctx.fillStyle = '#82b6e3';
      ctx.fillRect(tx(v.x) - 3.5, ty(v.z) - 3.5, 7, 7);
    }

    // Aariz
    ctx.fillStyle = '#5cd1c6';
    ctx.beginPath();
    ctx.arc(tx(snap.aarizPos.x), ty(snap.aarizPos.z), 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Player
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(tx(snap.playerPos.x), ty(snap.playerPos.z), 5.5, 0, Math.PI * 2);
    ctx.fill();
  }, [snap]);

  const unlockedTravel = LANDMARKS.filter((l) => l.fastTravel && snap.discoveredLandmarks.includes(l.id));

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#06090e]/80 px-4">
      <div className="w-full max-w-4xl bg-[#0c131c] border border-white/15 rounded-lg p-5 grid grid-cols-1 lg:grid-cols-[1fr_240px] gap-5 animate-fade-in-up">
        <div>
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-display text-xl text-[#f3f0e8]">Solmere Valley Map</h2>
              <p className="text-xs text-[#9db0c2]">
                White: Muzammil · Teal: Aariz · Amber ring: Mission · Blue square: Vehicles
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="lg:hidden p-1.5 rounded hover:bg-white/10 text-[#9db0c2] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <canvas
            ref={canvasRef}
            width={620}
            height={420}
            className="w-full h-auto rounded border border-white/10"
          />
        </div>

        <div className="flex flex-col border-t lg:border-t-0 lg:border-l border-white/10 pt-4 lg:pt-0 lg:pl-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-[#e8b96a] tracking-wide">Fast Travel</h3>
            <button
              type="button"
              onClick={onClose}
              className="hidden lg:block p-1 rounded hover:bg-white/10 text-[#9db0c2] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-1.5 overflow-y-auto max-h-80 pr-1">
            {unlockedTravel.map((lm) => (
              <button
                key={lm.id}
                type="button"
                onClick={() => {
                  onFastTravel(lm.id);
                  onClose();
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded bg-white/4 hover:bg-[#e8b96a]/15 border border-white/8 text-left transition-colors cursor-pointer"
              >
                <div>
                  <p className="text-xs font-medium text-[#eef2f6]">{lm.name}</p>
                  <p className="text-[10px] text-[#90a2b4]">{lm.region}</p>
                </div>
                <Navigation className="w-3.5 h-3.5 text-[#e8b96a] shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
