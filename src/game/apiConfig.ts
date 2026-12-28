/**
 * Resolves backend API URLs across Web, Windows Tauri v2, and Capacitor Android.
 *
 * - In standard web/AI Studio builds, VITE_API_BASE_URL is empty so relative
 *   `/api/*` requests hit the local Express server.
 * - In standalone Windows EXE or Android APK/AAB builds, set VITE_API_BASE_URL
 *   to your deployed HTTPS backend origin (e.g. `https://your-backend.run.app`).
 *   Never embed GEMINI_API_KEY in client builds.
 */
const RAW_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || '';
const NORMALIZED_BASE = RAW_BASE.replace(/\/+$/, '');

export function apiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return NORMALIZED_BASE ? `${NORMALIZED_BASE}${cleanPath}` : cleanPath;
}

export function isRemoteApiConfigured(): boolean {
  return Boolean(NORMALIZED_BASE);
}
