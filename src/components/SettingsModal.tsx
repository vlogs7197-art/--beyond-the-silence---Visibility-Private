import { X, Monitor, Smartphone, SlidersHorizontal, Volume2, Maximize2, RotateCcw } from 'lucide-react';
import {
  QUALITY_PROFILES,
  getDefaultSettings,
  resolveEffectiveProfile,
  type GraphicsSettings,
  type QualityPresetId,
  type TouchMode,
} from '../game/quality';

interface SettingsModalProps {
  settings: GraphicsSettings;
  perfStats?: {
    fps: number;
    renderScale: number;
    presetLabel: string;
    drawCalls: number;
    triangles: number;
  };
  onUpdate: (partial: Partial<GraphicsSettings>) => void;
  onToggleFullscreen?: () => void;
  onClose: () => void;
}

const PC_PRESETS: QualityPresetId[] = ['pc_low', 'pc_medium', 'pc_high'];
const ANDROID_PRESETS: QualityPresetId[] = ['android_low', 'android_medium', 'android_high'];

export function SettingsModal({
  settings,
  perfStats,
  onUpdate,
  onToggleFullscreen,
  onClose,
}: SettingsModalProps) {
  const effective = resolveEffectiveProfile(settings);
  const resPct = Math.round(effective.pixelRatio * 100);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/72">
      <div className="w-full max-w-2xl bg-[#0e141c] border border-white/15 rounded-lg overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-4 h-4 text-[#e8bf68]" />
            <h2 className="text-sm font-semibold text-[#f3f6fa]">
              Graphics, Audio &amp; Controls
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {onToggleFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded border border-white/14 bg-[#141c27] hover:border-white/30 text-[11px] text-[#dce4ee] cursor-pointer"
                title="Toggle Fullscreen"
              >
                <Maximize2 className="w-3 h-3" />
                <span>Fullscreen</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded hover:bg-white/10 text-[#b7c4d3] hover:text-white cursor-pointer"
              aria-label="Close settings"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5 max-h-[76vh] overflow-y-auto text-xs text-[#dce4ee]">
          {/* PC Quality Presets */}
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#e8bf68] mb-2">
              <Monitor className="w-3.5 h-3.5" />
              <span>Windows PC Presets</span>
              <span className="text-[#8e9fb2] font-normal">(Default: PC Medium for i3-3220 / K620)</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {PC_PRESETS.map((id) => {
                const p = QUALITY_PROFILES[id];
                const selected = settings.presetId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() =>
                      onUpdate({
                        presetId: id,
                        fpsCap: p.targetFps,
                        resolutionScale: null,
                        shadowsEnabled: null,
                        bloomEnabled: null,
                        reflectorEnabled: null,
                      })
                    }
                    className={`rounded border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#e8bf68]/18 border-[#e8bf68] text-[#fff2d1]'
                        : 'bg-[#141c27] border-white/10 text-[#cdd7e3] hover:border-white/25'
                    }`}
                  >
                    <div className="font-semibold">{p.label.replace('PC ', '')}</div>
                    <div className="text-[10px] text-[#9fb0c2] mt-0.5 leading-snug">
                      {p.shadowMapSize}px {p.shadowsEnabled ? 'shadow' : 'no shadow'} · {p.targetFps} FPS
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Android Quality Presets */}
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#7fb5ff] mb-2">
              <Smartphone className="w-3.5 h-3.5" />
              <span>Android Presets</span>
              <span className="text-[#8e9fb2] font-normal">(Default: Android Low for Infinix Smart 9)</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {ANDROID_PRESETS.map((id) => {
                const p = QUALITY_PROFILES[id];
                const selected = settings.presetId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() =>
                      onUpdate({
                        presetId: id,
                        fpsCap: p.targetFps,
                        resolutionScale: null,
                        shadowsEnabled: null,
                        bloomEnabled: null,
                        reflectorEnabled: null,
                      })
                    }
                    className={`rounded border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#5c9eff]/18 border-[#7fb5ff] text-[#e7f1ff]'
                        : 'bg-[#141c27] border-white/10 text-[#cdd7e3] hover:border-white/25'
                    }`}
                  >
                    <div className="font-semibold">{p.label.replace('Android ', '')}</div>
                    <div className="text-[10px] text-[#9fb0c2] mt-0.5 leading-snug">
                      {Math.round(p.pixelRatio * 100)}% scale · {p.targetFps} FPS cap
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[10px] text-[#97a8b9]">
              Active: {QUALITY_PROFILES[settings.presetId].description}
            </p>
          </div>

          {/* Resolution Scaling & FPS Cap */}
          <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-white/10">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-medium text-[#cfd8e3]">Resolution Scale</span>
                <span className="font-mono text-[11px] text-[#e8bf68]">{resPct}%</span>
              </div>
              <input
                type="range"
                min={50}
                max={150}
                step={5}
                value={resPct}
                onChange={(e) => onUpdate({ resolutionScale: Number(e.target.value) / 100 })}
                className="w-full accent-[#e8bf68] cursor-pointer"
              />
            </div>

            <div>
              <span className="block text-[11px] font-medium text-[#cfd8e3] mb-1.5">
                FPS Cap (Thermal Control)
              </span>
              <div className="flex gap-1.5">
                {([30, 45, 60] as const).map((cap) => (
                  <button
                    key={cap}
                    type="button"
                    onClick={() => onUpdate({ fpsCap: cap })}
                    className={`flex-1 py-1.5 rounded border font-mono text-[11px] cursor-pointer ${
                      settings.fpsCap === cap
                        ? 'bg-[#e8bf68]/20 border-[#e8bf68] text-[#fce2a6]'
                        : 'bg-[#141c27] border-white/10 text-[#b7c4d3]'
                    }`}
                  >
                    {cap}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Rendering Feature Toggles */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2 border-t border-white/10">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={effective.shadowsEnabled}
                onChange={(e) => onUpdate({ shadowsEnabled: e.target.checked })}
                className="accent-[#e8bf68]"
              />
              <span>Shadows</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={effective.bloomEnabled}
                onChange={(e) => onUpdate({ bloomEnabled: e.target.checked })}
                className="accent-[#e8bf68]"
              />
              <span>Bloom Glow</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={effective.reflectorEnabled}
                onChange={(e) => onUpdate({ reflectorEnabled: e.target.checked })}
                className="accent-[#e8bf68]"
              />
              <span>Reflections</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.adaptiveResolution}
                onChange={(e) => onUpdate({ adaptiveResolution: e.target.checked })}
                className="accent-[#e8bf68]"
              />
              <span>Adaptive Res</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer col-span-2 sm:col-span-2">
              <input
                type="checkbox"
                checked={settings.showPerfOverlay}
                onChange={(e) => onUpdate({ showPerfOverlay: e.target.checked })}
                className="accent-[#e8bf68]"
              />
              <span>Show FPS / Draw Call Counter</span>
            </label>
          </div>

          {/* Audio Mixer */}
          <div className="pt-2 border-t border-white/10 space-y-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#e8bf68]">
              <Volume2 className="w-3.5 h-3.5" />
              <span>Audio</span>
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <VolumeSlider
                label="Master"
                value={settings.masterVolume}
                onChange={(v) => onUpdate({ masterVolume: v })}
              />
              <VolumeSlider
                label="Music"
                value={settings.musicVolume}
                onChange={(v) => onUpdate({ musicVolume: v })}
              />
              <VolumeSlider
                label="SFX"
                value={settings.sfxVolume}
                onChange={(v) => onUpdate({ sfxVolume: v })}
              />
            </div>
          </div>

          {/* Mobile Controls */}
          <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-white/10">
            <div>
              <span className="block text-[11px] font-medium text-[#cfd8e3] mb-1.5">
                Mobile Touch Controls
              </span>
              <div className="flex gap-1.5">
                {(['auto', 'on', 'off'] as TouchMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onUpdate({ touchMode: mode })}
                    className={`flex-1 py-1.5 rounded border capitalize text-[11px] cursor-pointer ${
                      settings.touchMode === mode
                        ? 'bg-[#5c9eff]/20 border-[#7fb5ff] text-[#e7f1ff]'
                        : 'bg-[#141c27] border-white/10 text-[#b7c4d3]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-medium text-[#cfd8e3]">Touch Look Sensitivity</span>
                <span className="font-mono text-[11px] text-[#7fb5ff]">
                  {settings.mobileSensitivity.toFixed(1)}×
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.0}
                step={0.1}
                value={settings.mobileSensitivity}
                onChange={(e) => onUpdate({ mobileSensitivity: Number(e.target.value) })}
                className="w-full accent-[#5c9eff] cursor-pointer"
              />
            </div>
          </div>

          {perfStats && (
            <div className="bg-[#0b1016] border border-white/10 rounded px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-[#aebbc9]">
              <span>FPS: {perfStats.fps}</span>
              <span>Scale: {Math.round(perfStats.renderScale * 100)}%</span>
              <span>Calls: {perfStats.drawCalls}</span>
              <span>Tris: {perfStats.triangles.toLocaleString()}</span>
            </div>
          )}

          <p className="text-[10px] text-[#8fa1b4] leading-relaxed">
            Presets, audio volumes, toggles, and resolution scaling apply immediately and persist locally.
            Heavy prop downloads (16 MB building facade, boulder, shrubs) are skipped on Android Low on next load to protect RAM.
          </p>
        </div>

        <div className="px-5 py-3 border-t border-white/10 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onUpdate(getDefaultSettings())}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-white/14 bg-[#141c27] hover:border-white/30 text-xs text-[#cfd8e3] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-1.5 rounded bg-[#e8bf68] text-[#11151d] font-semibold text-xs hover:bg-[#f2cd7b] cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

function VolumeSlider({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
}) {
  const pct = Math.round(value * 100);
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-[11px] text-[#cfd8e3]">{label}</span>
        <span className="font-mono text-[10px] text-[#aebbc9]">{pct}%</span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={pct}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        className="w-full accent-[#e8bf68] cursor-pointer"
      />
    </div>
  );
}
