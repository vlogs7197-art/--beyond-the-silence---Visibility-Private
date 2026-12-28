# Building Beyond the Silence for Windows (Tauri v2) & Android (Capacitor)

Package ID: `com.beyondthesilence.game`

> **Security:** Never embed `GEMINI_API_KEY` or Android signing passwords inside client builds.
> Keep `GEMINI_API_KEY` strictly on your deployed Express backend (`/api/companion`), and point
> standalone client builds at it via `VITE_API_BASE_URL`.

---

## 1. Optional: Compress 3D Assets Before Final Packaging

Your local web build currently ships ~40 MB in `public/assets/` (the largest asset is
`modular_urban_apartments_facade.gltf` at ~16 MB). On **Android Low** (Infinix Smart 9),
that heavy facade and secondary props are automatically skipped at runtime to protect RAM.
To shrink the APK/AAB/EXE installer size further, run:

```bash
npm install -D @gltf-transform/cli
npx gltf-transform optimize public/assets/models/facade/modular_urban_apartments_facade.gltf \
  public/assets/models/facade/modular_urban_apartments_facade.gltf \
  --compress draco --texture-compress webp --texture-size 512
```

---

## 2. Backend URL Configuration (Shared AI Companion on Both Platforms)

1. Deploy `server.ts` (`npm run build && npm start`) to an HTTPS host (e.g., Cloud Run) with:
   - `GEMINI_API_KEY=<your-server-secret>`
   - `NODE_ENV=production`
   - `CORS_ORIGINS=<optional-extra-web-origin>` (`capacitor://localhost`, `https://localhost`, and `tauri://localhost` are already allowlisted in `server.ts`!)
2. Before building Windows or Android clients, set:
   ```bash
   export VITE_API_BASE_URL="https://your-deployed-backend.example.com"
   ```
   (If omitted, the game gracefully uses its offline local Aariz dialogue fallback.)

---

## 3. Windows Standalone Build (Tauri v2 `.exe` / `.msi`)

Tauri v2 uses Windows' built-in WebView2 instead of bundling Chromium, keeping RAM usage much
lower than Electron on **Intel Core i3-3220 + 8 GB DDR3 + NVIDIA Quadro K620**.

### Prerequisites (on a Windows machine or GitHub Actions `windows-latest`)
- Node.js 20+
- Rust (`https://rustup.rs`)
- Visual Studio Build Tools (C++ workload)

### Commands
```bash
npm install
npm install -D @tauri-apps/cli
# Initialize Rust wrapper once (keep existing src-tauri/tauri.conf.json):
npx tauri init --ci
# Build standalone web + Windows NSIS (.exe) & MSI installers:
VITE_API_BASE_URL="https://your-deployed-backend.example.com" npx tauri build
```
Output installers appear under:
- `src-tauri/target/release/bundle/nsis/` (`.exe`)
- `src-tauri/target/release/bundle/msi/` (`.msi`)

---

## 4. Android Build — Debug APK, Signed Release APK & Google Play AAB (Capacitor)

### Prerequisites (on your machine with Android Studio)
- Node.js 20+
- Java JDK 17+
- Android Studio + Android SDK (API 34/35)

### Initialize Android Project
```bash
npm install
npm install -D @capacitor/cli @capacitor/android
VITE_API_BASE_URL="https://your-deployed-backend.example.com" npm run build
npx cap add android
npx cap sync android
```

### Lock Landscape Orientation (Recommended)
In `android/app/src/main/AndroidManifest.xml`, add to `<activity android:name=".MainActivity">`:
```xml
android:screenOrientation="sensorLandscape"
android:configChanges="orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode"
```

### Create a Release Signing Keystore (One-Time, Keep Private!)
```bash
keytool -genkey -v -keystore android/release-upload.jks \
  -alias beyondthesilence -keyalg RSA -keysize 2048 -validity 10000
```
Copy `android-signing.properties.example` to `android/keystore.properties` and fill in your values.
Never commit `*.jks` or `keystore.properties` to Git.

Add this block inside `android/app/build.gradle`:
```gradle
def ksFile = rootProject.file("keystore.properties")
def ks = new Properties()
if (ksFile.exists()) { ks.load(new FileInputStream(ksFile)) }

android {
    signingConfigs {
        release {
            if (ksFile.exists()) {
                storeFile file(ks['storeFile'])
                storePassword ks['storePassword']
                keyAlias ks['keyAlias']
                keyPassword ks['keyPassword']
            }
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.release
            minifyEnabled true
            shrinkResources false
        }
    }
}
```

### Compile APK & Google Play AAB
```bash
cd android
# Quick debug APK for testing on Infinix Smart 9:
./gradlew assembleDebug
# Signed release APK (sideload onto Infinix Smart 9):
./gradlew assembleRelease
# Signed Play Store AAB:
./gradlew bundleRelease
```
Outputs:
- Debug APK: `android/app/build/outputs/apk/debug/app-debug.apk`
- Signed Release APK: `android/app/build/outputs/apk/release/app-release.apk`
- Play Store AAB: `android/app/build/outputs/bundle/release/app-release.aab`

### Install the APK on Your Infinix Smart 9
- **Via USB (`adb`):** Enable Developer Options + USB Debugging on your phone, connect via USB, and run:
  ```bash
  adb install -r android/app/build/outputs/apk/release/app-release.apk
  ```
- **Direct copy (sideload):** Copy `app-release.apk` (or `app-debug.apk`) to the phone's Downloads folder, tap it in the Files app, allow **Install unknown apps** when prompted, and tap **Install**.
