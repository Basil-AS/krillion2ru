#!/usr/bin/env bash
# Test only the disposable emulator provisioned by Android Emulator Runner.
set -euo pipefail

if [[ "${GITHUB_ACTIONS:-}" != true ]]; then
  echo "This script is for a disposable GitHub Actions emulator only." >&2
  exit 1
fi
: "${ANDROID_HOME:?Android SDK is required}"
: "${ANDROID_SERIAL:?The emulator runner must select a device}"
if [[ ! "$ANDROID_SERIAL" =~ ^emulator-[0-9]+$ ]]; then
  echo "Refusing to use a non-emulator device" >&2
  exit 1
fi
export PATH="$ANDROID_HOME/platform-tools:$PATH"
adb_cmd=(adb -s "$ANDROID_SERIAL")
test "$("${adb_cmd[@]}" get-state)" = device
test "$("${adb_cmd[@]}" shell getprop ro.kernel.qemu | tr -d '\r')" = 1
test "$("${adb_cmd[@]}" shell getprop sys.boot_completed | tr -d '\r')" = 1
"${adb_cmd[@]}" shell pm path android | grep -q '^package:'

temp="$(mktemp -d)"
trap 'rm -rf "$temp"' EXIT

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
"${adb_cmd[@]}" install "$apk"
"${adb_cmd[@]}" shell pm list packages org.mozilla.firefox | grep -Fx 'package:org.mozilla.firefox'
geckodriver --version
python3 scripts/test-gecko.py --android-device "$ANDROID_SERIAL"
