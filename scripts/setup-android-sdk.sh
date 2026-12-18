#!/usr/bin/env bash
set -euo pipefail

# Idempotent Android SDK, JDK 17, and Gradle 8.9 setup for SECURISE Guard Management App (Linux x86_64)
ANDROID_SDK_DIR="${ANDROID_HOME:-/opt/android-sdk}"
GRADLE_VERSION="8.9"
GRADLE_DIR="/opt/gradle"
CMDLINE_TOOLS_URL="https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip"
GRADLE_URL="https://services.gradle.org/distributions/gradle-${GRADLE_VERSION}-bin.zip"
PROJECT_DIR="${1:-$(pwd)/android-guard-app}"

echo "==> Installing OpenJDK 17 (if missing)..."
if ! command -v javac >/dev/null 2>&1; then
  apt-get update -qq
  apt-get install -y --no-install-recommends openjdk-17-jdk-headless curl unzip ca-certificates
fi

if [ -d "/usr/lib/jvm/java-17-openjdk-amd64" ]; then
  JAVA_HOME="/usr/lib/jvm/java-17-openjdk-amd64"
else
  JAVA_HOME="$(dirname "$(dirname "$(readlink -f "$(command -v javac)")")")"
fi
export JAVA_HOME

echo "==> Installing Android SDK Command-Line Tools into ${ANDROID_SDK_DIR}..."
mkdir -p "${ANDROID_SDK_DIR}/cmdline-tools"
if [ ! -x "${ANDROID_SDK_DIR}/cmdline-tools/latest/bin/sdkmanager" ]; then
  curl -fSL --http1.1 --retry 3 -o /tmp/cmdline-tools.zip "${CMDLINE_TOOLS_URL}"
  rm -rf "${ANDROID_SDK_DIR}/cmdline-tools/latest" "${ANDROID_SDK_DIR}/cmdline-tools/cmdline-tools"
  unzip -q -o /tmp/cmdline-tools.zip -d "${ANDROID_SDK_DIR}/cmdline-tools"
  mv "${ANDROID_SDK_DIR}/cmdline-tools/cmdline-tools" "${ANDROID_SDK_DIR}/cmdline-tools/latest"
  rm -f /tmp/cmdline-tools.zip
fi

echo "==> Installing Gradle ${GRADLE_VERSION} into ${GRADLE_DIR}..."
mkdir -p "${GRADLE_DIR}"
if [ ! -x "${GRADLE_DIR}/gradle-${GRADLE_VERSION}/bin/gradle" ]; then
  curl -fSL --http1.1 --retry 3 -o /tmp/gradle-bin.zip "${GRADLE_URL}"
  unzip -q -o /tmp/gradle-bin.zip -d "${GRADLE_DIR}"
  rm -f /tmp/gradle-bin.zip
fi

export ANDROID_HOME="${ANDROID_SDK_DIR}"
export ANDROID_SDK_ROOT="${ANDROID_SDK_DIR}"
export GRADLE_HOME="${GRADLE_DIR}/gradle-${GRADLE_VERSION}"
export PATH="${JAVA_HOME}/bin:${GRADLE_HOME}/bin:${ANDROID_HOME}/cmdline-tools/latest/bin:${ANDROID_HOME}/platform-tools:${PATH}"

echo "==> Configuring system environment and symlinks..."
cat > /etc/profile.d/android-sdk.sh <<EOF
export JAVA_HOME=${JAVA_HOME}
export ANDROID_HOME=${ANDROID_HOME}
export ANDROID_SDK_ROOT=${ANDROID_SDK_ROOT}
export GRADLE_HOME=${GRADLE_HOME}
export PATH="\$JAVA_HOME/bin:\$GRADLE_HOME/bin:\$ANDROID_HOME/cmdline-tools/latest/bin:\$ANDROID_HOME/platform-tools:\$PATH"
EOF

ln -sf "${GRADLE_HOME}/bin/gradle" /usr/local/bin/gradle
ln -sf "${ANDROID_HOME}/cmdline-tools/latest/bin/sdkmanager" /usr/local/bin/sdkmanager
ln -sf "${ANDROID_HOME}/cmdline-tools/latest/bin/avdmanager" /usr/local/bin/avdmanager
ln -sf "${ANDROID_HOME}/platform-tools/adb" /usr/local/bin/adb
ln -sf "${ANDROID_HOME}/platform-tools/fastboot" /usr/local/bin/fastboot

echo "==> Accepting licenses and installing Android SDK packages (API 35)..."
yes | sdkmanager --licenses >/dev/null 2>&1 || true
sdkmanager \
  "platform-tools" \
  "platforms;android-35" \
  "build-tools;35.0.0" \
  "build-tools;34.0.0"

if [ -d "${PROJECT_DIR}" ]; then
  echo "==> Writing ${PROJECT_DIR}/local.properties..."
  if [ -f "${PROJECT_DIR}/local.properties" ] && grep -q '^MAPS_API_KEY=' "${PROJECT_DIR}/local.properties"; then
    sed -i "s|^sdk.dir=.*|sdk.dir=${ANDROID_HOME}|" "${PROJECT_DIR}/local.properties"
    grep -q '^sdk.dir=' "${PROJECT_DIR}/local.properties" || printf '\nsdk.dir=%s\n' "${ANDROID_HOME}" >> "${PROJECT_DIR}/local.properties"
  else
    printf 'sdk.dir=%s\n' "${ANDROID_HOME}" > "${PROJECT_DIR}/local.properties"
  fi
fi

echo "==> Setup complete!"
java -version
adb version | head -n 2
gradle --version | head -n 5
sdkmanager --list_installed
