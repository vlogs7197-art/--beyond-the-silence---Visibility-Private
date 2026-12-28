import { Preferences } from '@capacitor/preferences';

/**
 * Mirrors game saves between synchronous localStorage (instant reads across Web & Tauri)
 * and Capacitor Preferences (durable native Android SharedPreferences storage that survives
 * WebView cache clears). Never crashes on browsers where native plugins are absent.
 */
export function mirrorSaveWrite(key: string, jsonValue: string): void {
  try {
    localStorage.setItem(key, jsonValue);
  } catch {
    // Ignore quota errors
  }
  void Preferences.set({ key, value: jsonValue }).catch(() => {
    // Running in web browser / desktop without Capacitor native bridge
  });
}

export async function hydrateNativeSave(key: string): Promise<void> {
  try {
    if (localStorage.getItem(key)) return;
    const { value } = await Preferences.get({ key });
    if (value) {
      localStorage.setItem(key, value);
    }
  } catch {
    // Safe no-op on web/desktop
  }
}
