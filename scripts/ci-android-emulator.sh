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
adb start-server
test -x "$ANDROID_HOME/emulator/emulator"
# Invoke the SDK launcher, which configures its bundled Qt/QEMU libraries.
# A direct ldd of QEMU without that environment reports false missing libs.
# Host dependencies are installed by the workflow; actual launch diagnostics
# and process liveness remain mandatory below.
"$ANDROID_HOME/emulator/emulator" -version
"$ANDROID_HOME/emulator/emulator" -accel-check
temp="$(mktemp -d)"
emulator_pid=''
cleanup() {
  result=$?
  trap - EXIT
  if [[ "$result" -ne 0 ]]; then
    echo "::error::Android smoke failed (exit $result)"
    adb devices -l || true
    if [[ -f "$temp/emulator.log" ]]; then
      echo "::group::Disposable emulator startup diagnostics"
      tail -n 100 "$temp/emulator.log"
      echo "::endgroup::"
    fi
  fi
  if [[ -n "$emulator_pid" ]]; then
    timeout 10 adb -s emulator-5554 emu kill >/dev/null 2>&1 || true
    kill "$emulator_pid" 2>/dev/null || true
    wait "$emulator_pid" 2>/dev/null || true
  fi
  rm -rf "$temp"
  exit "$result"
}
trap cleanup EXIT

# Use a single private, disposable AVD directory for both SDK tools.
# Hosted runners may set different Android user/home variables.
export ANDROID_USER_HOME="$temp/android"
export ANDROID_EMULATOR_HOME="$ANDROID_USER_HOME"
export ANDROID_AVD_HOME="$ANDROID_USER_HOME/avd"
export ANDROID_SDK_HOME="$temp"
mkdir -p "$ANDROID_AVD_HOME"
printf 'no\n' | "$AVDMANAGER" create avd --name kr2-ci --package "$IMAGE" --path "$ANDROID_AVD_HOME/kr2-ci.avd" --force
test -f "$ANDROID_AVD_HOME/kr2-ci.ini"
test -f "$ANDROID_AVD_HOME/kr2-ci.avd/config.ini"
"$ANDROID_HOME/emulator/emulator" -list-avds | grep -Fx kr2-ci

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

# Modern emulator releases deprecate swiftshader_indirect. Use the supported
# software backend, keep KVM enabled, and bound the whole cold boot.
"$ANDROID_HOME/emulator/emulator" -avd kr2-ci -port 5554 -accel on \
  -no-window -gpu software -noaudio -no-boot-anim \
  -no-snapshot -camera-back none -memory 2048 -cores 2 >"$temp/emulator.log" 2>&1 &
emulator_pid=$!
boot_deadline=$((SECONDS + 600))
while true; do
  if ! kill -0 "$emulator_pid" 2>/dev/null; then
    echo "Emulator exited before Android boot completed" >&2
    exit 1
  fi
  state="$(timeout 5 adb -s emulator-5554 get-state 2>/dev/null || true)"
  if [[ "$state" == device ]]; then
    boot="$(timeout 5 adb -s emulator-5554 shell getprop sys.boot_completed 2>/dev/null | tr -d "\r" || true)"
    if [[ "$boot" == 1 ]]; then
      echo "Android boot completed"
      break
    fi
  fi
  if (( SECONDS >= boot_deadline )); then
    echo "Android cold boot timed out; last ADB state: ${state:-not connected}" >&2
    exit 124
  fi
  sleep 3
done
# Ensure Package Manager is responding before the APK install.
timeout 60 bash -c 'until adb -s emulator-5554 shell pm path android | grep -q "^package:"; do sleep 2; done'
adb -s emulator-5554 shell input keyevent 82
adb -s emulator-5554 install "$apk"
adb -s emulator-5554 shell pm list packages org.mozilla.firefox | grep -Fx 'package:org.mozilla.firefox'
geckodriver --version
python3 scripts/test-gecko.py --android-device emulator-5554
