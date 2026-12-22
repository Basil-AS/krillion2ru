// Deterministic monotonic SemVer -> MV3 4-part numeric manifest.version mapping.
// Compatible with both Chrome Web Store MV3 and Mozilla Add-ons (AMO) MV3 validators.
// Ordering for a given X.Y.Z:
//   X.Y.Z-alpha.N -> X.Y.Z.(100 + N)  [1..99]
//   X.Y.Z-beta.N  -> X.Y.Z.(200 + N)  [1..99]
//   X.Y.Z-rc.N    -> X.Y.Z.(300 + N)  [1..99]
//   X.Y.Z         -> X.Y.Z.400

const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)(?:-(alpha|beta|rc)\.([1-9]\d?))?$/;

const CHANNEL_OFFSET = {
  alpha: 100,
  beta: 200,
  rc: 300,
};

export function semverToManifestVersion(semver) {
  if (typeof semver !== "string") {
    throw new TypeError(`Invalid SemVer: ${String(semver)}`);
  }
  const match = SEMVER_RE.exec(semver.trim());
  if (!match) {
    throw new Error(
      `Unsupported SemVer "${semver}". Expected X.Y.Z or X.Y.Z-(alpha|beta|rc).N (1..99).`,
    );
  }
  const [, majorStr, minorStr, patchStr, channel, preStr] = match;
  const major = Number(majorStr);
  const minor = Number(minorStr);
  const patch = Number(patchStr);
  if (major > 65535 || minor > 65535 || patch > 65535) {
    throw new RangeError(`SemVer component out of MV3 16-bit range: ${semver}`);
  }
  const fourth = channel ? CHANNEL_OFFSET[channel] + Number(preStr) : 400;
  return `${major}.${minor}.${patch}.${fourth}`;
}

export function isPrereleaseSemver(semver) {
  return /-(alpha|beta|rc)\.\d+$/.test(semver);
}
