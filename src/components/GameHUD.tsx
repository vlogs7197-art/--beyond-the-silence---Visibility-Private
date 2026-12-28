import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Camera,
  Car,
  ChevronDown,
  ChevronUp,
  Compass,
  Footprints,
  Handshake,
  Lightbulb,
  Map as MapIcon,
  MessageSquare,
  Save,
  Sun,
  CloudRain,
  CloudFog,
  Volume2,
  VolumeX,
  Eye,
  SlidersHorizontal,
} from 'lucide-react';
import type { HudSnapshot } from '../game/types';

interface GameHUDProps {
  snap: HudSnapshot;
  onOpenMap: () => void;
  onOpenJournal: () => void;
  onOpenInventory: () => void;
  onOpenChat: () => void;
  onToggleCamera: () => void;
  onToggleMute: () => void;
  onSave: () => void;
  onInteract: () => void;
  onOpenSettings: () => void;
  showPerfOverlay?: boolean;
  touchActive?: boolean;
}

export function GameHUD({
  snap,
  onOpenMap,
  onOpenJournal,
  onOpenInventory,
  onOpenChat,
  onToggleCamera,
  onToggleMute,
  onSave,
  onInteract,
  onOpenSettings,
  showPerfOverlay,
  touchActive,
}: GameHUDProps) {
  const miniCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  // Draw crisp circular radar minimap canvas
  useEffect(() => {
    const canvas = miniCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const half = w / 2;
    const scale = 1.05;

    ctx.clearRect(0, 0, w, h);

    // Circular radar clip
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 1, 0, Math.PI * 2);
    ctx.clip();

    // Dark translucent radar ground
    const grad = ctx.createRadialGradient(half, half, 4, half, half, half);
    grad.addColorStop(0, '#16202a');
    grad.addColorStop(1, '#0b1016');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle radar crosshair & rings
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(half, half, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(half, half, 48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(half, 0);
    ctx.lineTo(half, h);
    ctx.moveTo(0, half);
    ctx.lineTo(w, half);
    ctx.stroke();

    const toLocal = (wx: number, wz: number) => ({
      x: half + (wx - snap.playerPos.x) * scale,
      y: half + (wz - snap.playerPos.z) * scale,
    });

    // River curve
    ctx.strokeStyle = 'rgba(72, 166, 190, 0.58)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    for (let wx = -180; wx <= 180; wx += 14) {
      const rz = 75 + Math.sin(wx * 0.022) * 11 + Math.cos(wx * 0.011) * 6;
      const p = toLocal(wx, rz);
      if (wx === -180) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();

    // Main cross roads
    ctx.strokeStyle = 'rgba(222, 228, 236, 0.28)';
    ctx.lineWidth = 4;
    const nsTop = toLocal(0, -145);
    const nsBot = toLocal(0, 130);
    ctx.beginPath();
    ctx.moveTo(nsTop.x, nsTop.y);
    ctx.lineTo(nsBot.x, nsBot.y);
    ctx.stroke();
    const ewL = toLocal(-110, 0);
    const ewR = toLocal(100, 0);
    ctx.beginPath();
    ctx.moveTo(ewL.x, ewL.y);
    ctx.lineTo(ewR.x, ewR.y);
    ctx.stroke();

    // Entities
    for (const ent of snap.minimapEntities) {
      const p = toLocal(ent.x, ent.z);
      const d = Math.hypot(p.x - half, p.y - half);
      if (d > half - 7) continue;
      if (ent.type === 'mission') {
        ctx.fillStyle = '#f2bf5e';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - 5.5);
        ctx.lineTo(p.x + 5.5, p.y);
        ctx.lineTo(p.x, p.y + 5.5);
        ctx.lineTo(p.x - 5.5, p.y);
        ctx.closePath();
        ctx.fill();
      } else if (ent.type === 'shard') {
        ctx.fillStyle = '#4ae3d4';
        ctx.fillRect(p.x - 2.5, p.y - 2.5, 5, 5);
      } else if (ent.type === 'vehicle') {
        ctx.fillStyle = '#d4e2f2';
        ctx.fillRect(p.x - 3, p.y - 2, 6, 4);
      } else if (ent.type === 'aariz') {
        ctx.fillStyle = '#4d92ff';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (ent.type === 'subhan') {
        ctx.fillStyle = '#53b876';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Golden center player arrow
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(-snap.playerPos.rotY + Math.PI);
    ctx.fillStyle = '#f5ca6e';
    ctx.strokeStyle = '#18130a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 5.5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-5, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    // Outer subtle bezel ring
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(half, half, half - 1, 0, Math.PI * 2);
    ctx.stroke();
  }, [snap.playerPos, snap.minimapEntities]);

  const isTalkingToAariz = snap.interactPrompt?.label === 'Talk to Aariz';
  const showWorldPromptOnAariz =
    Boolean(snap.aarizScreen?.visible) &&
    !snap.inVehicle &&
    (snap.aarizScreen?.dist ?? 999) < 16;

  const weatherLabel =
    snap.weather === 'rain' ? 'Rain' : snap.weather === 'mist' ? 'Mist' : 'Clear';
  const WeatherIcon =
    snap.weather === 'rain' ? CloudRain : snap.weather === 'mist' ? CloudFog : Sun;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* World-space floating Aariz chat bubble & anchored [E] prompt */}
      {showWorldPromptOnAariz && snap.aarizScreen && (
        <div
          className="absolute -translate-x-1/2 -translate-y-full pointer-events-none"
          style={{
            left: `${snap.aarizScreen.x}px`,
            top: `${Math.max(58, snap.aarizScreen.y - 10)}px`,
          }}
        >
          <div className="flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenChat}
              className="pointer-events-auto w-7 h-7 rounded-full bg-white/95 text-[#111824] shadow-md flex items-center justify-center hover:bg-[#e8b96a] transition-colors cursor-pointer"
              title="Talk to Aariz"
            >
              <MessageSquare className="w-3.5 h-3.5 fill-current" />
            </button>
            {isTalkingToAariz && snap.interactPrompt && (
              <button
                type="button"
                onClick={onInteract}
                className="pointer-events-auto flex items-center gap-2 bg-[#141920]/90 hover:bg-[#1d2530] border border-white/18 rounded px-2.5 py-1 shadow-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <span className="w-5 h-5 rounded-sm bg-[#e8bf68] text-[#111318] font-mono text-[11px] font-bold flex items-center justify-center">
                  {snap.interactPrompt.key}
                </span>
                <span className="text-xs font-medium text-[#f4f6f9]">
                  {snap.interactPrompt.label}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Top-Left: Cinematic Golden Diamond Objective Card */}
      <div className="absolute top-4 left-4 max-w-xs sm:max-w-[330px] bg-[#0f141a]/80 border border-white/12 rounded-md px-4 py-3 pointer-events-auto">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-5 h-5 shrink-0 rotate-45 rounded-[2px] bg-[#e8bf68] flex items-center justify-center shadow-sm">
              <Compass className="w-3 h-3 -rotate-45 text-[#14120c]" />
            </span>
            <span className="text-sm font-semibold text-[#f3d48c] truncate">
              {snap.locationName}
            </span>
          </div>
          <span className="font-mono tabular-nums text-xs text-[#e5eaf0] shrink-0">
            {snap.timeLabel}
          </span>
        </div>

        {snap.activeMission && (
          <div className="mt-2 pt-1.5 border-t border-white/10">
            <p className="text-[13px] font-semibold text-[#f6f8fa] leading-snug">
              {String(snap.activeMission.number).padStart(2, '0')}. {snap.activeMission.title}
            </p>
            <div className="mt-1 flex items-start gap-1.5 text-[11px] text-[#cfd7e2] leading-snug">
              <span className="mt-1 w-1.5 h-1.5 rotate-45 bg-[#e8bf68] shrink-0" />
              <p>
                {snap.activeMission.objective}
                {snap.waypointDistance > 0 && (
                  <span className="ml-1.5 font-mono tabular-nums text-[#f0c76f]">
                    ({snap.waypointDistance}m)
                  </span>
                )}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Top-Right: Circular Radar Minimap with Cardinals & Status Strip */}
      <div className="absolute top-4 right-4 flex flex-col items-end pointer-events-auto">
        <div className="relative bg-[#0c1117]/72 border border-white/14 rounded-lg p-2">
          <div className="relative w-[124px] h-[124px] flex items-center justify-center">
            <canvas
              ref={miniCanvasRef}
              width={118}
              height={118}
              className="block rounded-full cursor-pointer"
              onClick={onOpenMap}
              title="Open World Map (M)"
            />
            <span className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-0.5 text-[9px] font-mono font-bold text-[#f2ece0] drop-shadow">
              N
            </span>
            <span className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-0.5 text-[9px] font-mono text-[#b5c2d0]">
              S
            </span>
            <span className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-0.5 text-[9px] font-mono text-[#b5c2d0]">
              W
            </span>
            <span className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-0.5 text-[9px] font-mono text-[#b5c2d0]">
              E
            </span>
          </div>
          <div className="mt-1.5 pt-1 border-t border-white/10 flex items-center justify-between gap-2 text-[10px] text-[#dce4ed] px-0.5">
            <span className="flex items-center gap-1 whitespace-nowrap">
              <WeatherIcon className="w-3 h-3 text-[#f0c76f]" />
              {weatherLabel}
            </span>
            <span className="flex items-center gap-1 whitespace-nowrap text-[#cfd8e3]">
              <Handshake className="w-3 h-3 text-[#7fb5ff]" />
              Aariz {snap.friendshipTier}
            </span>
          </div>
        </div>
      </div>

      {/* Aariz spontaneous speech bubble (upper-left below objective) */}
      {snap.aarizBubble && (
        <div className="absolute top-32 left-4 max-w-xs sm:max-w-sm bg-[#0e191e]/92 border border-[#6ca8f5]/40 rounded-md px-3.5 py-2.5 animate-fade-in-up">
          <div className="flex items-center gap-2 text-[10px] text-[#8fc1ff] font-semibold mb-0.5">
            <span>{snap.aarizBubble.speakerName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-normal text-[#b7cde8] capitalize">{snap.aarizBubble.emotion}</span>
          </div>
          <p className="text-xs text-[#eef3f8] leading-relaxed">{snap.aarizBubble.text}</p>
        </div>
      )}

      {/* Subtle Toast feedback */}
      {snap.toast && (
        <div className="absolute top-5 left-1/2 -translate-x-1/2 bg-[#0d131b]/92 border border-[#e8bf68]/45 rounded-md px-4 py-1.5 text-xs text-[#f4efe4] animate-fade-in-up whitespace-nowrap">
          {snap.toast}
        </div>
      )}

      {/* Optional Performance Monitor (disabled by default; toggled in Settings) */}
      {showPerfOverlay && snap.perfStats && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 bg-[#0c1118]/86 border border-white/14 rounded px-2.5 py-1 font-mono text-[10px] text-[#dce4ee] whitespace-nowrap">
          {snap.perfStats.presetLabel} · {snap.perfStats.fps} FPS · {Math.round(snap.perfStats.renderScale * 100)}% · {snap.perfStats.drawCalls} dc
        </div>
      )}

      {/* Bottom-center Contextual Interact Prompt (non-Aariz objects or when Aariz bubble is off-screen) */}
      {snap.interactPrompt && !(isTalkingToAariz && showWorldPromptOnAariz) && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 pointer-events-auto">
          <button
            type="button"
            onClick={onInteract}
            className="flex items-center gap-2.5 bg-[#10161f]/90 hover:bg-[#192331] border border-[#e8bf68]/55 rounded-md px-3.5 py-2 transition-colors cursor-pointer whitespace-nowrap shadow-lg"
          >
            <span className="w-6 h-6 rounded-sm bg-[#e8bf68] text-[#111318] font-mono text-xs font-bold flex items-center justify-center">
              {snap.interactPrompt.key}
            </span>
            <div className="text-left">
              <p className="text-xs font-semibold text-[#f3f6fa]">{snap.interactPrompt.label}</p>
              {snap.interactPrompt.sub && (
                <p className="text-[10px] text-[#b4c2d0]">{snap.interactPrompt.sub}</p>
              )}
            </div>
          </button>
        </div>
      )}

      {/* Bottom-Left: Muzammil Portrait, Stamina Bar & Slim Shortcut Strip */}
      <div className="absolute bottom-3.5 left-4 flex flex-col items-start gap-2 pointer-events-auto">
        <div className="flex items-center gap-2.5 bg-[#0f141b]/82 border border-white/14 rounded-md pl-1.5 pr-3.5 py-1.5">
          {/* Stylized inline SVG portrait of Muzammil (charcoal hoodie & dark hair) */}
          <div className="w-11 h-11 rounded-full overflow-hidden border border-white/24 bg-[#262b33] shrink-0">
            <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
              <defs>
                <linearGradient id="mzBg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3a3f4a" />
                  <stop offset="100%" stopColor="#1b1e24" />
                </linearGradient>
              </defs>
              <rect width="64" height="64" fill="url(#mzBg)" />
              {/* Charcoal hoodie shoulders */}
              <path d="M8 64 C10 47 18 42 32 42 C46 42 54 47 56 64 Z" fill="#1d1f24" />
              {/* Subtle white inner collar */}
              <path d="M25 43 Q32 51 39 43" fill="none" stroke="#d8dde4" strokeWidth="2.2" />
              {/* Neck */}
              <rect x="27" y="36" width="10" height="9" rx="3" fill="#cfa07f" />
              {/* Head */}
              <ellipse cx="32" cy="27" rx="11.5" ry="13" fill="#dfb08f" />
              {/* Ears */}
              <circle cx="20.5" cy="28" r="2.2" fill="#cfa07f" />
              <circle cx="43.5" cy="28" r="2.2" fill="#cfa07f" />
              {/* Dark hair */}
              <path d="M19 26 C19 14 25 10 32 10 C40 10 45 15 45 26 C42 20 37 17 31 18 C25 19 21 22 19 26 Z" fill="#151417" />
              <path d="M22 17 Q31 11 40 17" fill="none" stroke="#2c2a30" strokeWidth="2" />
              {/* Brows & eyes */}
              <path d="M24 25 Q27 23.6 30 25" fill="none" stroke="#1e1a18" strokeWidth="1.6" strokeLinecap="round" />
              <path d="M34 25 Q37 23.6 40 25" fill="none" stroke="#1e1a18" strokeWidth="1.6" strokeLinecap="round" />
              <circle cx="27" cy="28" r="1.4" fill="#1c1816" />
              <circle cx="37" cy="28" r="1.4" fill="#1c1816" />
              {/* Subtle nose & neutral expression */}
              <path d="M32 28 L31.2 32.2 L33 32.4" fill="none" stroke="#b68666" strokeWidth="1.1" strokeLinecap="round" />
              <path d="M28.5 35.4 Q32 36.4 35.5 35.4" fill="none" stroke="#9e6d52" strokeWidth="1.3" strokeLinecap="round" />
            </svg>
          </div>
          <div className="min-w-[132px]">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[13px] font-semibold text-[#f3f6fa] tracking-tight">
                Muzammil
              </span>
              <span className="text-[10px] font-mono tabular-nums text-[#9eb0c2]">
                {snap.stamina}%
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full rounded-sm bg-black/55 overflow-hidden border border-white/10">
              <div
                className="h-full bg-[#4ecb63] transition-all duration-150"
                style={{ width: `${Math.max(0, Math.min(100, snap.stamina))}%` }}
              />
            </div>
          </div>
        </div>

        {/* Collapsible slim bottom-left shortcut bar */}
        <div className="flex items-center gap-1 bg-[#0e1319]/84 border border-white/12 rounded px-1.5 py-1">
          {!dockCollapsed && (
            <>
              <MiniKeyBtn icon={<MapIcon className="w-3.5 h-3.5" />} keycap="M" label="Map" onClick={onOpenMap} />
              <MiniKeyBtn icon={<BookOpen className="w-3.5 h-3.5" />} keycap="J" label="Journal" onClick={onOpenJournal} />
              <MiniKeyBtn icon={<Briefcase className="w-3.5 h-3.5" />} keycap="I" label="Items" onClick={onOpenInventory} />
              <MiniKeyBtn icon={<MessageSquare className="w-3.5 h-3.5 text-[#7fb5ff]" />} keycap="T" label="Aariz" onClick={onOpenChat} />
              <MiniKeyBtn
                icon={<Camera className="w-3.5 h-3.5" />}
                keycap="V"
                label={snap.cameraMode === 'first' ? '1st' : '3rd'}
                onClick={onToggleCamera}
              />
              <MiniKeyBtn icon={<Save className="w-3.5 h-3.5" />} label="Save" onClick={onSave} />
              <MiniKeyBtn icon={<SlidersHorizontal className="w-3.5 h-3.5" />} label="Graphics" onClick={onOpenSettings} />
              <MiniKeyBtn
                icon={snap.muted ? <VolumeX className="w-3.5 h-3.5 text-[#e2857a]" /> : <Volume2 className="w-3.5 h-3.5" />}
                label={snap.muted ? 'Muted' : 'Audio'}
                onClick={onToggleMute}
              />
              <div className="w-px h-4 bg-white/14 mx-0.5" />
            </>
          )}
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] text-[#aebbc9] hover:text-white cursor-pointer whitespace-nowrap"
            title={dockCollapsed ? 'Show Controls' : 'Hide Controls'}
          >
            {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{dockCollapsed ? 'Controls' : 'Hide'}</span>
          </button>
        </div>
      </div>

      {/* Bottom-Right: Speedometer (driving) + Compact Circular Action Badges */}
      <div className="absolute bottom-4 right-4 flex flex-col items-end gap-2.5 pointer-events-auto">
        {snap.inVehicle && (
          <div className="bg-[#0e141b]/88 border border-white/14 rounded-md px-4 py-2 text-right pointer-events-none">
            <div className="text-[10px] text-[#a7b6c6]">{snap.inVehicle.name}</div>
            <div className="flex items-baseline justify-end gap-2 mt-0.5">
              <span className="font-mono tabular-nums text-2xl font-semibold text-[#f4f1ea]">
                {snap.inVehicle.speedKmh}
              </span>
              <span className="text-[10px] text-[#9eb0c2]">KM/H</span>
              <span className="font-mono text-xs font-semibold text-[#e8bf68] ml-1">
                {snap.inVehicle.gear}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-end gap-2 text-[10px] text-[#9fb0c2]">
              <span className="flex items-center gap-1">
                <Lightbulb className="w-3 h-3" />
                {snap.inVehicle.headlights ? 'Lights On' : 'L Lights'}
              </span>
              <span aria-hidden="true">·</span>
              <span>H Horn</span>
            </div>
          </div>
        )}

        {!touchActive && (
          <div className="flex items-end gap-2.5">
            <ActionCircle
              icon={<Footprints className="w-4 h-4" />}
              keyLabel="Shift"
              title="Hold Shift to Sprint"
            />
            <ActionCircle
              icon={<Eye className="w-4 h-4" />}
              keyLabel="V"
              title="Toggle 1st / 3rd Person Camera"
              onClick={onToggleCamera}
            />
            <ActionCircle
              icon={<Car className="w-4 h-4" />}
              keyLabel={snap.inVehicle ? 'E Exit' : 'E'}
              title={snap.inVehicle ? 'Exit Vehicle' : 'Interact / Enter Vehicle'}
              active={Boolean(snap.interactPrompt || snap.inVehicle)}
              onClick={onInteract}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function MiniKeyBtn({
  icon,
  keycap,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  keycap?: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1 px-2 py-1 rounded hover:bg-white/12 text-[11px] text-[#e5ebf2] transition-colors cursor-pointer whitespace-nowrap shrink-0"
    >
      {keycap && (
        <span className="px-1 py-0.5 rounded-[2px] bg-white/90 text-[#12161d] font-mono text-[9px] font-bold leading-none">
          {keycap}
        </span>
      )}
      {icon}
      <span className="hidden md:inline">{label}</span>
    </button>
  );
}

function ActionCircle({
  icon,
  keyLabel,
  title,
  active,
  onClick,
}: {
  icon: React.ReactNode;
  keyLabel: string;
  title: string;
  active?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className="flex flex-col items-center gap-1 cursor-pointer group"
    >
      <span
        className={`w-11 h-11 rounded-full border flex items-center justify-center transition-colors ${
          active
            ? 'bg-[#e8bf68]/24 border-[#e8bf68] text-[#f5d58b]'
            : 'bg-[#0e141b]/76 border-white/30 text-[#eef2f6] group-hover:bg-white/16'
        }`}
      >
        {icon}
      </span>
      <span className="px-1.5 py-0.5 rounded-[3px] bg-[#0e141b]/82 text-[9px] font-mono text-[#eef2f6] whitespace-nowrap">
        {keyLabel}
      </span>
    </button>
  );
}
