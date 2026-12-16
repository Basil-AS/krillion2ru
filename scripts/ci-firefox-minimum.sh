#!/usr/bin/env bash
# The older release is a fixture-only compatibility target, never a
# recommendation to use an unpatched browser for ordinary web browsing.
set -euo pipefail
if [[ "${GITHUB_ACTIONS:-}" != true ]]; then
  echo "This script is for a disposable GitHub Actions runner only." >&2
  exit 1
fi

version=140.0
base="https://releases.mozilla.org/pub/firefox/releases/$version"
asset="linux-x86_64/en-US/firefox-$version.tar.xz"
temp="$(mktemp -d)"
trap 'rm -rf "$temp"' EXIT
curl_args=(--fail --location --proto '=https' --proto-redir '=https' --retry 2 --max-time 240)
curl "${curl_args[@]}" "$base/SHA512SUMS" -o "$temp/SHA512SUMS"
curl "${curl_args[@]}" "$base/$asset" -o "$temp/firefox.tar.xz"

# Compare the official archive checksum before extracting or executing.
# Both archive and sums are retrieved from Mozilla HTTPS, not an
# independently verified release-signature chain.
mapfile -t digests < <(awk -v path="$asset" '$2 == path { print $1 }' "$temp/SHA512SUMS")
test "${#digests[@]}" -eq 1
[[ "${digests[0]}" =~ ^[[:xdigit:]]{128}$ ]]
printf '%s  %s\n' "${digests[0]}" "$temp/firefox.tar.xz" | sha512sum --check
tar -xJf "$temp/firefox.tar.xz" -C "$temp"
test -x "$temp/firefox/firefox"
"$temp/firefox/firefox" --version
python3 scripts/test-gecko.py --firefox-binary "$temp/firefox/firefox" --expect-version "$version"
