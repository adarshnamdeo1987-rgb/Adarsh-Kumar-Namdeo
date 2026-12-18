#!/usr/bin/env bash
set -euo pipefail

# Builds android-guard-app into an APK and stages it under public/downloads/
# with updated metadata in public/downloads/apk-manifest.json.
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROJECT_DIR="${ROOT_DIR}/android-guard-app"
DOWNLOADS_DIR="${ROOT_DIR}/public/downloads"
MANIFEST_PATH="${DOWNLOADS_DIR}/apk-manifest.json"
BUILD_TYPE="${BUILD_TYPE:-debug}" # debug | release
OUTPUT_NAME="${OUTPUT_NAME:-SecurityGuardManagement.apk}"
GRADLE_JVM_ARGS="${GRADLE_JVM_ARGS:--Xmx1280m -XX:MaxMetaspaceSize=512m}"

if ! command -v javac >/dev/null 2>&1 || [ ! -d "${ANDROID_HOME:-/opt/android-sdk}/platforms/android-35" ]; then
  echo "==> Android SDK / JDK 17 not found. Running scripts/setup-android-sdk.sh..."
  bash "${ROOT_DIR}/scripts/setup-android-sdk.sh" "${PROJECT_DIR}"
fi

export JAVA_HOME="${JAVA_HOME:-/usr/lib/jvm/java-17-openjdk-amd64}"
export ANDROID_HOME="${ANDROID_HOME:-/opt/android-sdk}"
export ANDROID_SDK_ROOT="${ANDROID_SDK_ROOT:-${ANDROID_HOME}}"
export PATH="${JAVA_HOME}/bin:/opt/gradle/gradle-8.9/bin:${ANDROID_HOME}/cmdline-tools/latest/bin:${ANDROID_HOME}/platform-tools:${PATH}"

if [ ! -f "${PROJECT_DIR}/local.properties" ]; then
  printf 'sdk.dir=%s\n' "${ANDROID_HOME}" > "${PROJECT_DIR}/local.properties"
fi

case "${BUILD_TYPE}" in
  debug)
    GRADLE_TASK="assembleDebug"
    BUILT_APK="${PROJECT_DIR}/app/build/outputs/apk/debug/app-debug.apk"
    ;;
  release)
    GRADLE_TASK="assembleRelease"
    BUILT_APK="${PROJECT_DIR}/app/build/outputs/apk/release/app-release.apk"
    if [ ! -f "${BUILT_APK}" ]; then
      BUILT_APK_UNSIGNED="${PROJECT_DIR}/app/build/outputs/apk/release/app-release-unsigned.apk"
    fi
    ;;
  *)
    echo "ERROR: Invalid BUILD_TYPE='${BUILD_TYPE}'. Use 'debug' or 'release'." >&2
    exit 1
    ;;
esac

echo "==> Building ${PROJECT_DIR} (${GRADLE_TASK})..."
if [ -x "${PROJECT_DIR}/gradlew" ]; then
  "${PROJECT_DIR}/gradlew" -p "${PROJECT_DIR}" --no-daemon -Dorg.gradle.jvmargs="${GRADLE_JVM_ARGS}" "${GRADLE_TASK}"
else
  gradle -p "${PROJECT_DIR}" --no-daemon -Dorg.gradle.jvmargs="${GRADLE_JVM_ARGS}" "${GRADLE_TASK}"
fi

if [ ! -f "${BUILT_APK}" ] && [ -n "${BUILT_APK_UNSIGNED:-}" ] && [ -f "${BUILT_APK_UNSIGNED}" ]; then
  BUILT_APK="${BUILT_APK_UNSIGNED}"
fi

if [ ! -f "${BUILT_APK}" ]; then
  echo "ERROR: Expected APK not found at ${BUILT_APK}" >&2
  exit 1
fi

mkdir -p "${DOWNLOADS_DIR}"
DEST_APK="${DOWNLOADS_DIR}/${OUTPUT_NAME}"
cp "${BUILT_APK}" "${DEST_APK}"

SIZE_BYTES="$(wc -c < "${DEST_APK}" | tr -d ' ')"
SHA256="$(sha256sum "${DEST_APK}" | awk '{print $1}')"
BUILT_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
VERSION_NAME="$(grep -m1 'versionName' "${PROJECT_DIR}/app/build.gradle.kts" | sed -E 's/.*"([^"]+)".*/\1/' || echo '1.0.0')"
VERSION_CODE="$(grep -m1 'versionCode' "${PROJECT_DIR}/app/build.gradle.kts" | sed -E 's/[^0-9]*([0-9]+).*/\1/' || echo '1')"

cat > "${MANIFEST_PATH}" <<EOF
{
  "available": true,
  "appName": "SECURISE Security Guard Management",
  "packageId": "com.securise.guardmanagement",
  "fileName": "${OUTPUT_NAME}",
  "downloadPath": "/downloads/${OUTPUT_NAME}",
  "buildType": "${BUILD_TYPE}",
  "versionName": "${VERSION_NAME}",
  "versionCode": ${VERSION_CODE},
  "sizeBytes": ${SIZE_BYTES},
  "sha256": "${SHA256}",
  "builtAt": "${BUILT_AT}"
}
EOF

echo "==> APK staged successfully!"
echo "    File:     ${DEST_APK}"
echo "    URL Path: /downloads/${OUTPUT_NAME}"
echo "    Size:     ${SIZE_BYTES} bytes"
echo "    SHA-256:  ${SHA256}"
echo "    Manifest: ${MANIFEST_PATH}"
