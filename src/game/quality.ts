export type QualityPresetId =
  | 'pc_low'
  | 'pc_medium'
  | 'pc_high'
  | 'android_low'
  | 'android_medium'
  | 'android_high';

export type TouchMode = 'auto' | 'on' | 'off';

export interface QualityProfile {
  id: QualityPresetId;
  label: string;
  platform: 'pc' | 'android';
  description: string;
  pixelRatio: number;
  adaptiveMinScale: number;
  targetFps: 30 | 45 | 60;
  antialias: boolean;
  shadowsEnabled: boolean;
  shadowMapSize: 512 | 1024 | 2048;
  shadowDistance: number;
  reflectorEnabled: boolean;
  reflectorSize: 256 | 512;
  bloomEnabled: boolean;
  ezTreeCount: number;
  ezTreeLevels: 2 | 3;
  ezTreeCastShadow: boolean;
  forestTreeCount: number;
  rockCount: number;
  particleDensity: number; // 0..1
  farPlane: number;
  maxAnisotropy: number;
  loadHeavyProps: boolean; // boulder, bush, bench
  loadFacadeBuilding: boolean; // 16MB urban apartments facade
  npcCullDistance: number;
}

export const QUALITY_PROFILES: Record<QualityPresetId, QualityProfile> = {
  pc_low: {
    id: 'pc_low',
    label: 'PC Low',
    platform: 'pc',
    description: 'Maximum FPS on older desktops & integrated GPUs',
    pixelRatio: 0.78,
    adaptiveMinScale: 0.55,
    targetFps: 60,
    antialias: false,
    shadowsEnabled: false,
    shadowMapSize: 512,
    shadowDistance: 28,
    reflectorEnabled: false,
    reflectorSize: 256,
    bloomEnabled: false,
    ezTreeCount: 4,
    ezTreeLevels: 2,
    ezTreeCastShadow: false,
    forestTreeCount: 95,
    rockCount: 45,
    particleDensity: 0.35,
    farPlane: 340,
    maxAnisotropy: 2,
    loadHeavyProps: false,
    loadFacadeBuilding: true,
    npcCullDistance: 75,
  },
  pc_medium: {
    id: 'pc_medium',
    label: 'PC Medium',
    platform: 'pc',
    description: 'Balanced default for Intel i3-3220 + Quadro K620 2GB',
    pixelRatio: 1.0,
    adaptiveMinScale: 0.7,
    targetFps: 60,
    antialias: false,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    shadowDistance: 36,
    reflectorEnabled: false,
    reflectorSize: 256,
    bloomEnabled: false,
    ezTreeCount: 8,
    ezTreeLevels: 2,
    ezTreeCastShadow: true,
    forestTreeCount: 165,
    rockCount: 65,
    particleDensity: 0.65,
    farPlane: 480,
    maxAnisotropy: 4,
    loadHeavyProps: true,
    loadFacadeBuilding: true,
    npcCullDistance: 110,
  },
  pc_high: {
    id: 'pc_high',
    label: 'PC High',
    platform: 'pc',
    description: 'Full reflections, bloom & sharp shadows for stronger GPUs',
    pixelRatio: 1.25,
    adaptiveMinScale: 0.8,
    targetFps: 60,
    antialias: true,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    shadowDistance: 46,
    reflectorEnabled: true,
    reflectorSize: 512,
    bloomEnabled: true,
    ezTreeCount: 10,
    ezTreeLevels: 3,
    ezTreeCastShadow: true,
    forestTreeCount: 260,
    rockCount: 90,
    particleDensity: 1.0,
    farPlane: 620,
    maxAnisotropy: 8,
    loadHeavyProps: true,
    loadFacadeBuilding: true,
    npcCullDistance: 180,
  },
  android_low: {
    id: 'android_low',
    label: 'Android Low',
    platform: 'android',
    description: 'Default for Infinix Smart 9 (Helio G81 / Mali-G52) — cool & smooth',
    pixelRatio: 0.68,
    adaptiveMinScale: 0.5,
    targetFps: 30,
    antialias: false,
    shadowsEnabled: false,
    shadowMapSize: 512,
    shadowDistance: 24,
    reflectorEnabled: false,
    reflectorSize: 256,
    bloomEnabled: false,
    ezTreeCount: 4,
    ezTreeLevels: 2,
    ezTreeCastShadow: false,
    forestTreeCount: 75,
    rockCount: 35,
    particleDensity: 0.25,
    farPlane: 280,
    maxAnisotropy: 2,
    loadHeavyProps: false,
    loadFacadeBuilding: false,
    npcCullDistance: 60,
  },
  android_medium: {
    id: 'android_medium',
    label: 'Android Medium',
    platform: 'android',
    description: 'Enhanced visuals with 30-45 FPS balance on mid-range phones',
    pixelRatio: 0.82,
    adaptiveMinScale: 0.6,
    targetFps: 45,
    antialias: false,
    shadowsEnabled: true,
    shadowMapSize: 512,
    shadowDistance: 28,
    reflectorEnabled: false,
    reflectorSize: 256,
    bloomEnabled: false,
    ezTreeCount: 6,
    ezTreeLevels: 2,
    ezTreeCastShadow: false,
    forestTreeCount: 115,
    rockCount: 50,
    particleDensity: 0.45,
    farPlane: 360,
    maxAnisotropy: 2,
    loadHeavyProps: false,
    loadFacadeBuilding: true,
    npcCullDistance: 85,
  },
  android_high: {
    id: 'android_high',
    label: 'Android High',
    platform: 'android',
    description: 'Optional high quality for flagship Android GPUs only',
    pixelRatio: 1.0,
    adaptiveMinScale: 0.72,
    targetFps: 60,
    antialias: false,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    shadowDistance: 36,
    reflectorEnabled: false,
    reflectorSize: 256,
    bloomEnabled: true,
    ezTreeCount: 8,
    ezTreeLevels: 2,
    ezTreeCastShadow: true,
    forestTreeCount: 165,
    rockCount: 65,
    particleDensity: 0.75,
    farPlane: 440,
    maxAnisotropy: 4,
    loadHeavyProps: true,
    loadFacadeBuilding: true,
    npcCullDistance: 115,
  },
};

export interface GraphicsSettings {
  presetId: QualityPresetId;
  adaptiveResolution: boolean;
  showPerfOverlay: boolean;
  touchMode: TouchMode;
  fpsCap: 30 | 45 | 60;
  resolutionScale: number | null; // null = follow preset pixelRatio, else 0.5..1.5
  shadowsEnabled: boolean | null; // null = follow preset
  bloomEnabled: boolean | null; // null = follow preset
  reflectorEnabled: boolean | null; // null = follow preset
  masterVolume: number; // 0..1
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  mobileSensitivity: number; // 0.4..2.0
}

export const SETTINGS_STORAGE_KEY = 'beyond_the_silence_settings_v1';

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isAndroidOrIos = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const hasCoarse =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  return isAndroidOrIos || (hasCoarse && window.innerWidth < 1024);
}

export function detectDefaultPreset(): QualityPresetId {
  // Always default to Android Low on mobile (safe for Infinix Smart 9 / Helio G81 / Mali-G52)
  // and PC Medium on desktop (balanced for Intel i3-3220 + Quadro K620 2GB VRAM).
  return isMobileDevice() ? 'android_low' : 'pc_medium';
}

export function getDefaultSettings(): GraphicsSettings {
  const presetId = detectDefaultPreset();
  return {
    presetId,
    adaptiveResolution: true,
    showPerfOverlay: false,
    touchMode: 'auto',
    fpsCap: QUALITY_PROFILES[presetId].targetFps,
    resolutionScale: null,
    shadowsEnabled: null,
    bloomEnabled: null,
    reflectorEnabled: null,
    masterVolume: 0.75,
    musicVolume: 0.65,
    sfxVolume: 0.8,
    mobileSensitivity: 1.0,
  };
}

function clampUnit(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(1, value))
    : fallback;
}

export function resolveEffectiveProfile(settings: GraphicsSettings): QualityProfile {
  const base = QUALITY_PROFILES[settings.presetId];
  return {
    ...base,
    pixelRatio:
      typeof settings.resolutionScale === 'number' && Number.isFinite(settings.resolutionScale)
        ? Math.max(0.5, Math.min(1.5, settings.resolutionScale))
        : base.pixelRatio,
    shadowsEnabled: settings.shadowsEnabled ?? base.shadowsEnabled,
    bloomEnabled: settings.bloomEnabled ?? base.bloomEnabled,
    reflectorEnabled: settings.reflectorEnabled ?? base.reflectorEnabled,
  };
}

export function loadSettings(): GraphicsSettings {
  const fallback = getDefaultSettings();
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<GraphicsSettings>;
    const presetId =
      parsed.presetId && parsed.presetId in QUALITY_PROFILES
        ? parsed.presetId
        : fallback.presetId;
    const fpsCap =
      parsed.fpsCap === 30 || parsed.fpsCap === 45 || parsed.fpsCap === 60
        ? parsed.fpsCap
        : QUALITY_PROFILES[presetId].targetFps;
    return {
      presetId,
      adaptiveResolution: parsed.adaptiveResolution ?? true,
      showPerfOverlay: Boolean(parsed.showPerfOverlay),
      touchMode:
        parsed.touchMode === 'on' || parsed.touchMode === 'off' || parsed.touchMode === 'auto'
          ? parsed.touchMode
          : 'auto',
      fpsCap,
      resolutionScale:
        typeof parsed.resolutionScale === 'number' && Number.isFinite(parsed.resolutionScale)
          ? Math.max(0.5, Math.min(1.5, parsed.resolutionScale))
          : null,
      shadowsEnabled: typeof parsed.shadowsEnabled === 'boolean' ? parsed.shadowsEnabled : null,
      bloomEnabled: typeof parsed.bloomEnabled === 'boolean' ? parsed.bloomEnabled : null,
      reflectorEnabled: typeof parsed.reflectorEnabled === 'boolean' ? parsed.reflectorEnabled : null,
      masterVolume: clampUnit(parsed.masterVolume, fallback.masterVolume),
      musicVolume: clampUnit(parsed.musicVolume, fallback.musicVolume),
      sfxVolume: clampUnit(parsed.sfxVolume, fallback.sfxVolume),
      mobileSensitivity:
        typeof parsed.mobileSensitivity === 'number' && Number.isFinite(parsed.mobileSensitivity)
          ? Math.max(0.4, Math.min(2.0, parsed.mobileSensitivity))
          : fallback.mobileSensitivity,
    };
  } catch {
    return fallback;
  }
}

export function saveSettings(settings: GraphicsSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors inside restricted WebViews
  }
}

export function shouldShowTouchControls(touchMode: TouchMode): boolean {
  if (touchMode === 'on') return true;
  if (touchMode === 'off') return false;
  return isMobileDevice();
}

/**
 * Rolling adaptive resolution controller. Measures smoothed frame time and gently
 * adjusts renderer pixelRatio inside [adaptiveMinScale, profile.pixelRatio] to avoid
 * overheating on Android and maintain stable FPS on older desktop GPUs.
 */
export class AdaptiveResolutionController {
  private currentScale: number;
  private frameSum = 0;
  private frameCount = 0;
  private sampleElapsed = 0;
  private stableGoodWindows = 0;
  public currentFps = 60;

  constructor(initialScale: number) {
    this.currentScale = initialScale;
  }

  public reset(scale: number) {
    this.currentScale = scale;
    this.frameSum = 0;
    this.frameCount = 0;
    this.sampleElapsed = 0;
    this.stableGoodWindows = 0;
  }

  public getScale(): number {
    return this.currentScale;
  }

  public update(
    rawDt: number,
    profile: QualityProfile,
    targetFps: number,
    enabled: boolean
  ): number | null {
    if (rawDt <= 0 || rawDt > 0.5) return null;
    this.frameSum += rawDt;
    this.frameCount++;
    this.sampleElapsed += rawDt;

    if (this.sampleElapsed < 1.5 || this.frameCount < 8) return null;

    const avgDt = this.frameSum / this.frameCount;
    const fps = 1 / Math.max(0.001, avgDt);
    this.currentFps = Math.round(fps);

    this.frameSum = 0;
    this.frameCount = 0;
    this.sampleElapsed = 0;

    if (!enabled) return null;

    const baseScale = Math.min(window.devicePixelRatio || 1, profile.pixelRatio);
    const minScale = Math.min(baseScale, profile.adaptiveMinScale);

    if (fps < targetFps * 0.82 && this.currentScale > minScale + 0.01) {
      this.stableGoodWindows = 0;
      this.currentScale = Math.max(minScale, +(this.currentScale - 0.06).toFixed(2));
      return this.currentScale;
    }

    if (fps > targetFps * 0.96 && this.currentScale < baseScale - 0.01) {
      this.stableGoodWindows++;
      if (this.stableGoodWindows >= 3) {
        this.stableGoodWindows = 0;
        this.currentScale = Math.min(baseScale, +(this.currentScale + 0.04).toFixed(2));
        return this.currentScale;
      }
    } else {
      this.stableGoodWindows = 0;
    }

    return null;
  }
}
