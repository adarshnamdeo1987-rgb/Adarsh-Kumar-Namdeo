# Android APK Downloads Directory

Place compiled Android `.apk` files in this folder so the web portal serves them directly under `/downloads/`.

## Expected File Paths
- **Native Kotlin Guard App (29 modules):** `public/downloads/SecurityGuardManagement.apk` → served at `/downloads/SecurityGuardManagement.apk`
- **Admin & Employee Web Wrapper (optional):** `public/downloads/SECURISE-SERVICES.apk` → served at `/downloads/SECURISE-SERVICES.apk`

## Automated Staging (Recommended)
From the repository root, run:
```bash
npm run apk:build
```
This script runs `scripts/setup-android-sdk.sh` if needed, compiles `android-guard-app` with Gradle, copies the generated APK into `public/downloads/SecurityGuardManagement.apk`, and updates `public/downloads/apk-manifest.json` with file size, build timestamp, and SHA-256 checksum.

Once `available` is `true` in `apk-manifest.json`, the **Download APK** button in the Export Menu and App Install Modal links directly to `/downloads/SecurityGuardManagement.apk`.
