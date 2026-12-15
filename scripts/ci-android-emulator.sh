#!/usr/bin/env bash
# Disposable GitHub-hosted CI runner only; never use a personal device.
set -euo pipefail

if [[ "${GITHUB_ACTIONS:-}" != true ]]; then
  echo "This script provisions an isolated GitHub Actions emulator only." >&2
  exit 1
fi

: "${ANDROID_HOME:?Android SDK is required}"
test -c /dev/kvm
sudo chmod 0666 /dev/kvm
IMAGE='system-images;android-35;google_apis;x86_64'
SDKMANAGER="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
AVDMANAGER="$ANDROID_HOME/cmdline-tools/latest/bin/avdmanager"
if [[ ! -x "$SDKMANAGER" ]]; then SDKMANAGER="$(command -v sdkmanager)"; fi
if [[ ! -x "$AVDMANAGER" ]]; then AVDMANAGER="$(command -v avdmanager)"; fi
"$SDKMANAGER" --install "platform-tools" "emulator" "$IMAGE"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
command -v adb >/dev/null
adb version
test -x "$ANDROID_HOME/emulator/emulator"
printf 'no\n' | "$AVDMANAGER" create avd --name kr2-ci --package "$IMAGE" --force

temp="$(mktemp -d)"
emulator_pid=''
cleanup() {
  if [[ -n "$emulator_pid" ]]; then
    adb -s emulator-5554 emu kill >/dev/null 2>&1 || true
    kill "$emulator_pid" 2>/dev/null || true
    wait "$emulator_pid" 2>/dev/null || true
  fi
  rm -rf "$temp"
}
trap cleanup EXIT

# Fixed official Mozilla release and architecture; do not use APK mirrors.
# This is a test dependency, never distributed in our release artifacts.
FIREFOX_VERSION='161.0'
apk="$temp/firefox.apk"
curl --fail --location --proto '=https' --proto-redir '=https' \
  --retry 2 --max-time 240 \
  "https://releases.mozilla.org/pub/fenix/releases/${FIREFOX_VERSION}/android/fenix-${FIREFOX_VERSION}-android-x86_64/fenix-${FIREFOX_VERSION}.multi.android-x86_64.apk" \
  -o "$apk"
apksigner="$(find "$ANDROID_HOME/build-tools" -type f -name apksigner | sort -V | tail -n 1)"
test -n "$apksigner"
"$apksigner" verify --verbose --print-certs "$apk"
printf '%s  %s\n' 'ca722f43138d3d53617c6353d7f8ce296ef1898eed8a3c6ee227d74a7110c249' "$apk" | sha256sum --check

"$ANDROID_HOME/emulator/emulator" -avd kr2-ci -port 5554 -accel on \
  -no-window -gpu swiftshader_indirect -noaudio -no-boot-anim \
  -no-snapshot -camera-back none >"$temp/emulator.log" 2>&1 &
emulator_pid=$!
timeout 240 adb -s emulator-5554 wait-for-device
timeout 240 bash -c 'until [[ "$(adb -s emulator-5554 shell getprop sys.boot_completed | tr -d "\r")" == 1 ]]; do sleep 2; done'
adb -s emulator-5554 shell input keyevent 82
adb -s emulator-5554 install "$apk"
adb -s emulator-5554 shell pm list packages org.mozilla.firefox | grep -Fx 'package:org.mozilla.firefox'
geckodriver --version
python3 scripts/test-gecko.py --android-device emulator-5554
