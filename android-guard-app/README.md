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

## Automated APK Build (GitHub Actions)
Push this repository to GitHub and run the **Build Native Kotlin Guard APK** workflow (`.github/workflows/build-native-guard-apk.yml`). It installs JDK 17, Android SDK, and Gradle 8.9, compiles `SecurityGuardManagement-debug.apk`, and uploads it as a downloadable artifact (and GitHub Release).

## Command-Line Android SDK Setup (Linux)
Run the included idempotent setup script from the repository root to install OpenJDK 17, Android SDK command-line tools, API 35 (`platforms;android-35`, `build-tools;35.0.0`, `platform-tools`), and Gradle 8.9:
```bash
bash scripts/setup-android-sdk.sh
```
Then build with:
```bash
cd android-guard-app && ./gradlew assembleDebug
```

