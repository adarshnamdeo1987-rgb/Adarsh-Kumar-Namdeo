# SECURISE Security Guard Management System — Native Android Studio Project

Complete **Kotlin + Jetpack Compose + Material 3** Android Studio project inside `android-guard-app/` implementing all 29 requested modules alongside the existing React web portal.

## Included Modules (29)
- **Core**: Login, Dashboard
- **Field Operations**: Attendance (with Paid Holidays `PH`: 26 Jan, 1 May, 15 Aug, 2 Oct & `P/A/L/H/PH` codes), GPS Patrol (Google Maps + Geofence), QR Patrol, Site Visit, Incident Report, Daily Report, Photo Upload (CameraX + Firebase Storage), Night Surprise Visit, Field Officer App
- **Safety**: Emergency SOS (high-priority notification + GPS + Firebase broadcast), Notifications
- **Workforce**: Shift Management, Leave Management, Salary, Guard Profile, Documents, Training
- **Gate & Sites**: Client Management, Society Management, Visitor Management, Visitor Pass (scannable ZXing QR)
- **Compliance**: CCTV Checklist, Audit Checklist
- **Administration**: Admin Panel, Reports (`PdfDocument` PDF Generator + Excel `.xls`/CSV Export), Analytics, Settings

## Technology Stack
- Kotlin 2.0 + Jetpack Compose + Material 3 + Navigation Compose
- Firebase Authentication, Firebase Firestore (`ai-studio-a77043ca-5363-44aa-b980-a8862d6b9f95`), Firebase Storage
- Room Database (offline-first entities, DAOs, sync queue)
- Google Maps Compose & Play Services Location (`FusedLocationProviderClient`)
- CameraX capture & Biometric dependencies
- Native Android `PdfDocument` Generator, SpreadsheetML Excel (`.xls`) & CSV Exporter
- Android `NotificationChannel` (SOS & Operations)

## How to Open & Build Locally (Android Studio)
1. Open **Android Studio** → **Open** → select the `android-guard-app/` folder.
2. Copy `local.properties.example` to `local.properties` and set:
   - `sdk.dir=/path/to/Android/Sdk`
   - `MAPS_API_KEY=your_google_maps_android_api_key`
3. *(Optional for live Firebase sync)* Download `google-services.json` from Firebase Console (package `com.securise.guardmanagement`) and place it at `android-guard-app/app/google-services.json`. The app also runs offline with Room if you build before adding it.
4. Run **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

## APK Download Setup (Serving Directly from the Project)
The web portal is configured to serve compiled `.apk` files directly from `public/downloads/` with proper `application/vnd.android.package-archive` download headers (`public/_headers`) and service-worker bypass (`vite.config.ts`).

### Option 1: One-Command Build & Stage (Linux CLI)
Run from the repository root:
```bash
npm run apk:build
```
This automatically:
1. Installs OpenJDK 17, Android SDK (API 35), and Gradle 8.9 via `scripts/setup-android-sdk.sh` if not present.
2. Compiles `android-guard-app` using `./gradlew assembleDebug` (set `BUILD_TYPE=release` for release builds).
3. Copies the APK to `public/downloads/SecurityGuardManagement.apk`.
4. Updates `public/downloads/apk-manifest.json` with version, file size, build timestamp, and SHA-256 checksum.

Once `available` is `true` in `public/downloads/apk-manifest.json`, the **Export Menu** and **App Install Modal** automatically show a direct **Download APK** button pointing to `/downloads/SecurityGuardManagement.apk`.

### Option 2: Automated APK Build & Release Link (GitHub Actions)
Push this repository to GitHub and run the **Build Native Kotlin Guard APK** workflow (`.github/workflows/build-native-guard-apk.yml`). It compiles `SecurityGuardManagement-debug.apk`, generates its SHA-256 checksum, uploads it as a downloadable artifact, and publishes a GitHub Release with a direct download URL:
```
https://github.com/<owner>/<repo>/releases/latest/download/SecurityGuardManagement-debug.apk
```
Paste that URL (or `/downloads/SecurityGuardManagement.apk` when staged locally) into **Admin Panel → Hosted Android APK File URL** to enable QR & WhatsApp APK dispatch.

### Option 3: Android Studio Build & Manual Staging
After building in Android Studio (**Build → Build Bundle(s) / APK(s) → Build APK(s)**), copy `app/build/outputs/apk/debug/app-debug.apk` to `public/downloads/SecurityGuardManagement.apk` and set `"available": true` in `public/downloads/apk-manifest.json`.


