import { useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  Briefcase,
  Car,
  Eye,
  Footprints,
  Hand,
  Map as MapIcon,
  MessageSquare,
  Octagon,
  Volume2,
} from 'lucide-react';

interface MobileControlsProps {
  inVehicle: boolean;
  hasInteractPrompt: boolean;
  onMove: (x: number, y: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onSprint: (on: boolean) => void;
  onBrake: (on: boolean) => void;
  onJump: () => void;
  onInteract: () => void;
  onToggleCamera: () => void;
  onOpenChat: () => void;
  onOpenMap: () => void;
  onOpenJournal: () => void;
  onOpenInventory: () => void;
  onHorn: () => void;
}

/**
 * Multi-touch mobile controls tailored for Android smartphones (including Infinix Smart 9).
 * Left thumb operates the analog virtual joystick (walking or vehicle steering/throttle);
 * right screen area drags the camera independently using pointerId separation.
 */
export function MobileControls({
  inVehicle,
  hasInteractPrompt,
  onMove,
  onLookDelta,
  onSprint,
  onBrake,
  onJump,
  onInteract,
  onToggleCamera,
  onOpenChat,
  onOpenMap,
  onOpenJournal,
  onOpenInventory,
  onHorn,
}: MobileControlsProps) {
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const lookPointerId = useRef<number | null>(null);
  const lastLookPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [knob, setKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [sprinting, setSprinting] = useState(false);

  const MAX_RADIUS = 44;

  const updateJoystick = (clientX: number, clientY: number) => {
    const base = joyBaseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > MAX_RADIUS) {
      dx = (dx / dist) * MAX_RADIUS;
      dy = (dy / dist) * MAX_RADIUS;
    }
    setKnob({ x: dx, y: dy });
    // +y up on screen = forward (+1)
    onMove(dx / MAX_RADIUS, -dy / MAX_RADIUS);
  };

  const resetJoystick = () => {
    joyPointerId.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none touch-none">
      {/* Right-half invisible multi-touch camera look zone */}
      <div
        className="absolute top-16 bottom-20 right-0 w-1/2 pointer-events-auto touch-none"
        onPointerDown={(e) => {
          if (lookPointerId.current !== null) return;
          lookPointerId.current = e.pointerId;
          lastLookPos.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (lookPointerId.current !== e.pointerId) return;
          const dx = e.clientX - lastLookPos.current.x;
          const dy = e.clientY - lastLookPos.current.y;
          lastLookPos.current = { x: e.clientX, y: e.clientY };
          onLookDelta(dx * 1.15, dy * 1.15);
        }}
        onPointerUp={(e) => {
          if (lookPointerId.current === e.pointerId) lookPointerId.current = null;
        }}
        onPointerCancel={(e) => {
          if (lookPointerId.current === e.pointerId) lookPointerId.current = null;
        }}
      />

      {/* Top-center compact Map / Missions / Inventory quick strip */}
      <div
        className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-2 pointer-events-auto touch-none"
        style={{ marginTop: 'env(safe-area-inset-top)' }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <QuickChip icon={<MapIcon className="w-3.5 h-3.5" />} label="Map" onClick={onOpenMap} />
        <QuickChip icon={<BookOpen className="w-3.5 h-3.5" />} label="Missions" onClick={onOpenJournal} />
        <QuickChip icon={<Briefcase className="w-3.5 h-3.5" />} label="Bag" onClick={onOpenInventory} />
      </div>

      {/* Left-thumb Analog Virtual Joystick */}
      <div
        ref={joyBaseRef}
        className="absolute bottom-20 left-5 w-28 h-28 rounded-full border-2 border-white/28 bg-[#0b1017]/52 pointer-events-auto touch-none flex items-center justify-center"
        style={{ marginBottom: 'env(safe-area-inset-bottom)', marginLeft: 'env(safe-area-inset-left)' }}
        onPointerDown={(e) => {
          e.stopPropagation();
          if (joyPointerId.current !== null) return;
          joyPointerId.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateJoystick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (joyPointerId.current !== e.pointerId) return;
          updateJoystick(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (joyPointerId.current === e.pointerId) resetJoystick();
        }}
        onPointerCancel={(e) => {
          if (joyPointerId.current === e.pointerId) resetJoystick();
        }}
      >
        <div
          className="w-12 h-12 rounded-full bg-[#e8bf68]/82 border border-white/60 shadow-md"
          style={{
            transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
          }}
        />
      </div>

      {/* Right-thumb Ergonomic Action Cluster */}
      <div
        className="absolute bottom-16 right-4 flex flex-col items-end gap-2.5 pointer-events-auto touch-none"
        style={{ marginBottom: 'env(safe-area-inset-bottom)', marginRight: 'env(safe-area-inset-right)' }}
      >
        <div className="flex items-center gap-2.5">
          <TouchBtn
            label="Aariz"
            icon={<MessageSquare className="w-4 h-4 text-[#7fb5ff]" />}
            onClick={onOpenChat}
          />
          <TouchBtn
            label="Cam"
            icon={<Eye className="w-4 h-4" />}
            onClick={onToggleCamera}
          />
        </div>

        <div className="flex items-center gap-2.5">
          {inVehicle ? (
            <>
              <TouchBtn
                label="Horn"
                icon={<Volume2 className="w-4 h-4" />}
                onClick={onHorn}
              />
              <TouchBtn
                label="Brake"
                icon={<Octagon className="w-4 h-4 text-[#f08b7c]" />}
                onHoldChange={onBrake}
              />
            </>
          ) : (
            <>
              <TouchBtn
                label={sprinting ? 'Run' : 'Sprint'}
                active={sprinting}
                icon={<Footprints className="w-4 h-4" />}
                onClick={() => {
                  const next = !sprinting;
                  setSprinting(next);
                  onSprint(next);
                }}
              />
              <TouchBtn
                label="Jump"
                icon={<ArrowUp className="w-4 h-4" />}
                onClick={onJump}
              />
            </>
          )}
          <TouchBtn
            label={inVehicle ? 'Exit' : 'Use'}
            highlight={hasInteractPrompt || inVehicle}
            size="lg"
            icon={inVehicle ? <Car className="w-5 h-5" /> : <Hand className="w-5 h-5" />}
            onClick={onInteract}
          />
        </div>
      </div>
    </div>
  );
}

function QuickChip({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={onClick}
      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-white/24 bg-[#0e141b]/80 text-[#eef2f6] active:scale-95 transition-transform cursor-pointer touch-none whitespace-nowrap"
    >
      {icon}
      <span className="text-[10px] font-medium leading-none">{label}</span>
    </button>
  );
}

function TouchBtn({
  icon,
  label,
  highlight,
  active,
  size = 'md',
  onClick,
  onHoldChange,
}: {
  icon: React.ReactNode;
  label: string;
  highlight?: boolean;
  active?: boolean;
  size?: 'md' | 'lg';
  onClick?: () => void;
  onHoldChange?: (down: boolean) => void;
}) {
  const dim = size === 'lg' ? 'w-14 h-14' : 'w-12 h-12';
  return (
    <button
      type="button"
      onClick={onClick}
      onPointerDown={(e) => {
        e.stopPropagation();
        onHoldChange?.(true);
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        onHoldChange?.(false);
      }}
      onPointerCancel={() => onHoldChange?.(false)}
      onPointerLeave={() => onHoldChange?.(false)}
      className={`${dim} rounded-full border flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-transform cursor-pointer touch-none ${
        highlight
          ? 'bg-[#e8bf68]/30 border-[#e8bf68] text-[#fae0a2]'
          : active
            ? 'bg-[#4ecb63]/28 border-[#4ecb63] text-[#c7f5cf]'
            : 'bg-[#0e141b]/74 border-white/28 text-[#eef2f6]'
      }`}
    >
      {icon}
      <span className="text-[9px] font-medium leading-none">{label}</span>
    </button>
  );
}
