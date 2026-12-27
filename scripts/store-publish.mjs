// Store publishing client for Chrome Web Store API v2 and Mozilla AMO API v5.
// Runs only from reviewed protected stable refs using immutable GitHub Release artifacts.
// Never prints secrets, JWTs, OAuth tokens, publisher IDs, or raw API response bodies.
import { createHmac, createPrivateKey, randomUUID, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { pathToFileURL } from "node:url";

const GOOGLE_OAUTH_URL = "https://oauth2.googleapis.com/token";
const CWS_SCOPE = "https://www.googleapis.com/auth/chromewebstore";
const CWS_API_BASE = "https://chromewebstore.googleapis.com/v2/publishers/";
const CWS_UPLOAD_BASE = "https://chromewebstore.googleapis.com/upload/v2/publishers/";
const AMO_API_BASE = "https://addons.mozilla.org/api/v5/";

export class PublishError extends Error {}

function requiredEnv(env, name, maxLen = 4096) {
  const val = env[name];
  if (typeof val !== "string" || !val.trim() || val.length > maxLen) {
    throw new PublishError(`${name} is missing or invalid`);
  }
  return val.trim();
}

function b64url(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function buildJwt(header, claims, signer) {
  const unsigned = `${b64url(header)}.${b64url(claims)}`;
  return `${unsigned}.${signer(unsigned).toString("base64url")}`;
}

async function safeFetch(fetcher, url, options, label, timeoutMs = 60_000) {
  try {
    return await fetcher(url, {
      ...options,
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new PublishError(`${label}: network error or timeout`);
  }
}

async function readJsonSafe(response, label) {
  try {
    return await response.json();
  } catch {
    throw new PublishError(`${label}: invalid JSON response`);
  }
}

export async function mintChromeAccessToken(env, fetcher = fetch, now = Date.now()) {
  const raw = requiredEnv(env, "CHROME_WEBSTORE_SERVICE_ACCOUNT_JSON", 65536);
  let service;
  try {
    service = JSON.parse(raw);
  } catch {
    try {
      const decoded = Buffer.from(raw.replace(/\s+/g, ""), "base64").toString("utf8");
      service = decoded.trim().startsWith("{") ? JSON.parse(decoded) : null;
    } catch {
      service = null;
    }
  }
  if (!service) {
    throw new PublishError("CHROME_WEBSTORE_SERVICE_ACCOUNT_JSON is missing or invalid");
  }
  if (
    !service ||
    service.type !== "service_account" ||
    typeof service.client_email !== "string" ||
    !/^[^@\s]+@[^@\s]+$/.test(service.client_email) ||
    typeof service.private_key !== "string"
  ) {
    throw new PublishError("Chrome service account JSON has an invalid shape");
  }
  let assertion;
  try {
    const key = createPrivateKey(service.private_key);
    if (key.asymmetricKeyType !== "rsa") throw new Error("not rsa");
    const iat = Math.floor(now / 1000);
    assertion = buildJwt(
      { alg: "RS256", typ: "JWT" },
      { iss: service.client_email, scope: CWS_SCOPE, aud: GOOGLE_OAUTH_URL, iat, exp: iat + 600 },
      (val) => sign("RSA-SHA256", Buffer.from(val), key),
    );
  } catch {
    throw new PublishError("Chrome service account private key is invalid");
  }
  const res = await safeFetch(
    fetcher,
    GOOGLE_OAUTH_URL,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
    },
    "Google OAuth",
    15_000,
  );
  if (res.status !== 200) throw new PublishError(`Google OAuth: HTTP ${res.status}`);
  const data = await readJsonSafe(res, "Google OAuth");
  if (!data || typeof data.access_token !== "string" || !data.access_token.trim()) {
    throw new PublishError("Google OAuth returned no access token");
  }
  return data.access_token;
}

export async function publishChrome(options) {
  const {
    env,
    zipPath,
    submit = false,
    dryRun = false,
    fetcher = fetch,
    now = Date.now(),
    sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
    maxPollAttempts = 20,
    pollIntervalMs = 3000,
  } = options;

  const publisherId = requiredEnv(env, "CWS_PUBLISHER_ID", 128);
  const itemId = requiredEnv(env, "CWS_EXTENSION_ID", 64);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(publisherId)) {
    throw new PublishError("CWS_PUBLISHER_ID is invalid");
  }
  if (!/^[a-p]{32}$/.test(itemId)) {
    throw new PublishError("CWS_EXTENSION_ID is invalid (expected 32 lowercase a-p chars)");
  }

  const zipBytes = readFileSync(zipPath);
  if (zipBytes.length === 0) throw new PublishError("Chrome ZIP archive is empty");

  const token = await mintChromeAccessToken(env, fetcher, now);
  const authHeaders = { Authorization: `Bearer ${token}`, Accept: "application/json" };

  // 1. Check current item status before mutating — never overwrite pending review.
  const statusRes = await safeFetch(
    fetcher,
    `${CWS_API_BASE}${publisherId}/items/${itemId}:fetchStatus`,
    { method: "GET", headers: authHeaders },
    "Chrome fetchStatus",
    15_000,
  );
  if (statusRes.status !== 200) throw new PublishError(`Chrome fetchStatus: HTTP ${statusRes.status}`);
  const statusData = await readJsonSafe(statusRes, "Chrome fetchStatus");
  const submittedState = statusData?.submittedItemRevisionStatus?.state ?? "";
  if (submittedState === "PENDING_REVIEW") {
    throw new PublishError("Chrome item already has a revision in PENDING_REVIEW; refusing to overwrite");
  }
  if (dryRun) {
    return { store: "chrome", action: "dry-run", state: submittedState || "READY" };
  }

  if (statusData?.lastAsyncUploadState === "IN_PROGRESS") {
    throw new PublishError("Chrome item already has an upload in progress; refusing to overwrite");
  }

  // 2. Upload tested ZIP artifact.
  const uploadRes = await safeFetch(
    fetcher,
    `${CWS_UPLOAD_BASE}${publisherId}/items/${itemId}:upload`,
    {
      method: "POST",
      headers: {
        ...authHeaders,
        "Content-Type": "application/zip",
      },
      body: zipBytes,
    },
    "Chrome upload",
    120_000,
  );
  if (uploadRes.status !== 200) throw new PublishError(`Chrome upload: HTTP ${uploadRes.status}`);
  const uploadData = await readJsonSafe(uploadRes, "Chrome upload");
  let uploadState = uploadData?.uploadState ?? "UNKNOWN";
  for (let attempt = 0; uploadState === "IN_PROGRESS" && attempt < maxPollAttempts; attempt += 1) {
    await sleep(pollIntervalMs);
    const pollRes = await safeFetch(
      fetcher,
      `${CWS_API_BASE}${publisherId}/items/${itemId}:fetchStatus`,
      { method: "GET", headers: authHeaders },
      "Chrome upload status",
      15_000,
    );
    if (pollRes.status !== 200) throw new PublishError(`Chrome upload status: HTTP ${pollRes.status}`);
    const pollData = await readJsonSafe(pollRes, "Chrome upload status");
    uploadState = pollData?.lastAsyncUploadState ?? "UNKNOWN";
    if (pollData?.submittedItemRevisionStatus?.state === "PENDING_REVIEW") {
      throw new PublishError("Chrome item entered PENDING_REVIEW during upload; refusing to publish");
    }
  }
  if (uploadState === "IN_PROGRESS") throw new PublishError("Chrome upload validation timed out");
  if (uploadState !== "SUCCEEDED") {
    throw new PublishError(`Chrome upload did not succeed (state: ${uploadState})`);
  }

  if (!submit) {
    return { store: "chrome", action: "uploaded-draft", uploadState };
  }

  // 3. Submit for store review (asynchronous — upload/submit != approval).
  const pubRes = await safeFetch(
    fetcher,
    `${CWS_API_BASE}${publisherId}/items/${itemId}:publish`,
    {
      method: "POST",
      headers: { ...authHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({ publishType: "DEFAULT_PUBLISH" }),
    },
    "Chrome publish",
    30_000,
  );
  if (pubRes.status !== 200) throw new PublishError(`Chrome publish: HTTP ${pubRes.status}`);
  const pubData = await readJsonSafe(pubRes, "Chrome publish");
  return { store: "chrome", action: "submitted-for-review", state: pubData?.state ?? "PENDING_REVIEW" };
}

function mintAmoJwt(issuer, secret, now = Date.now()) {
  const iat = Math.floor(now / 1000);
  return buildJwt(
    { alg: "HS256", typ: "JWT" },
    { iss: issuer, jti: randomUUID(), iat, exp: iat + 180 },
    (val) => createHmac("sha256", secret).update(val).digest(),
  );
}

export async function publishAmo(options) {
  const {
    env,
    zipPath,
    sourcesPath,
    dryRun = false,
    fetcher = fetch,
    now = Date.now(),
    sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
    maxPollAttempts = 20,
    pollIntervalMs = 3000,
  } = options;

  const issuer = requiredEnv(env, "AMO_JWT_ISSUER");
  const secret = requiredEnv(env, "AMO_JWT_SECRET");
  const addonId = requiredEnv(env, "AMO_ADDON_ID", 255);
  if (!/^[A-Za-z0-9_@.{}-]+$/.test(addonId)) {
    throw new PublishError("AMO_ADDON_ID is invalid");
  }

  const zipBytes = readFileSync(zipPath);
  const sourcesBytes = readFileSync(sourcesPath);
  if (zipBytes.length === 0 || sourcesBytes.length === 0) {
    throw new PublishError("Firefox XPI/ZIP or sources archive is empty");
  }

  const authHeader = () => ({
    Authorization: `JWT ${mintAmoJwt(issuer, secret, now)}`,
    Accept: "application/json",
  });

  // 1. Verify account + existing addon listing reachability.
  const addonRes = await safeFetch(
    fetcher,
    `${AMO_API_BASE}addons/addon/${encodeURIComponent(addonId)}/`,
    { method: "GET", headers: authHeader() },
    "AMO addon lookup",
    15_000,
  );
  if (addonRes.status === 404) {
    throw new PublishError("AMO listing not found (HTTP 404); create the initial listing in AMO Developer Hub first");
  }
  if (addonRes.status !== 200) throw new PublishError(`AMO addon lookup: HTTP ${addonRes.status}`);
  if (dryRun) {
    return { store: "firefox", action: "dry-run", listing: "reachable" };
  }

  // 2. Upload extension package to AMO validation queue (listed channel).
  const uploadForm = new FormData();
  uploadForm.set("channel", "listed");
  uploadForm.set("upload", new Blob([zipBytes], { type: "application/zip" }), basename(zipPath));

  const uploadRes = await safeFetch(
    fetcher,
    `${AMO_API_BASE}addons/upload/`,
    { method: "POST", headers: authHeader(), body: uploadForm },
    "AMO upload",
    120_000,
  );
  if (uploadRes.status !== 201 && uploadRes.status !== 200) {
    throw new PublishError(`AMO upload: HTTP ${uploadRes.status}`);
  }
  const uploadData = await readJsonSafe(uploadRes, "AMO upload");
  const uuid = uploadData?.uuid;
  if (typeof uuid !== "string" || !uuid) throw new PublishError("AMO upload returned no uuid");

  // 3. Poll until AMO automated linter completes.
  let processed = Boolean(uploadData.processed);
  let valid = Boolean(uploadData.valid);
  for (let attempt = 0; !processed && attempt < maxPollAttempts; attempt += 1) {
    await sleep(pollIntervalMs);
    const pollRes = await safeFetch(
      fetcher,
      `${AMO_API_BASE}addons/upload/${encodeURIComponent(uuid)}/`,
      { method: "GET", headers: authHeader() },
      "AMO upload status",
      15_000,
    );
    if (pollRes.status !== 200) throw new PublishError(`AMO upload status: HTTP ${pollRes.status}`);
    const pollData = await readJsonSafe(pollRes, "AMO upload status");
    processed = Boolean(pollData?.processed);
    valid = Boolean(pollData?.valid);
  }
  if (!processed) throw new PublishError("AMO upload validation timed out");
  if (!valid) throw new PublishError("AMO automated validation reported errors");

  // 4. Create a version with sources; AMO complex fields require separate JSON requests.
  const versionForm = new FormData();
  versionForm.set("upload", uuid);
  versionForm.set("source", new Blob([sourcesBytes], { type: "application/zip" }), basename(sourcesPath));

  const versionRes = await safeFetch(
    fetcher,
    `${AMO_API_BASE}addons/addon/${encodeURIComponent(addonId)}/versions/`,
    { method: "POST", headers: authHeader(), body: versionForm },
    "AMO create version",
    120_000,
  );
  if (versionRes.status !== 201 && versionRes.status !== 200) {
    throw new PublishError(`AMO create version: HTTP ${versionRes.status}`);
  }
  const versionData = await readJsonSafe(versionRes, "AMO create version (check existing version before retrying)");
  const versionId = versionData?.id;
  if (!Number.isSafeInteger(versionId) || versionId <= 0) {
    throw new PublishError("AMO version created without usable ID; inspect existing version before retrying");
  }
  const compatRes = await safeFetch(
    fetcher,
    `${AMO_API_BASE}addons/addon/${encodeURIComponent(addonId)}/versions/${versionId}/`,
    {
      method: "PATCH",
      headers: { ...authHeader(), "Content-Type": "application/json" },
      body: JSON.stringify({ compatibility: ["firefox", "android"] }),
    },
    "AMO compatibility update (version created; inspect before retrying)",
    30_000,
  );
  if (compatRes.status !== 200) {
    throw new PublishError(`AMO compatibility update: HTTP ${compatRes.status}; inspect created version before retrying`);
  }
  const compatData = await readJsonSafe(compatRes, "AMO compatibility update (version created; inspect before retrying)");
  const compat = compatData?.compatibility;
  if (!compat || !compat.firefox || !compat.android) {
    throw new PublishError("AMO compatibility update did not confirm Desktop and Android; inspect created version before retrying");
  }
  return {
    store: "firefox",
    action: "submitted-for-review",
    version: typeof versionData?.version === "string" ? versionData.version : "submitted",
  };
}

async function main() {
  const [target, ...rest] = process.argv.slice(2);
  const args = new Map();
  for (let i = 0; i < rest.length; i += 2) {
    args.set(rest[i], rest[i + 1]);
  }
  const dryRun = args.get("--dry-run") === "true";
  const submit = args.get("--submit") === "true";

  try {
    if (target === "chrome") {
      const zipPath = args.get("--zip");
      if (!zipPath) throw new PublishError("Missing --zip path");
      const res = await publishChrome({ env: process.env, zipPath, submit, dryRun });
      console.log(`chrome: ${res.action} (${res.state ?? res.uploadState ?? "ok"})`);
    } else if (target === "firefox") {
      const zipPath = args.get("--zip");
      const sourcesPath = args.get("--sources");
      if (!zipPath || !sourcesPath) throw new PublishError("Missing --zip or --sources path");
      const res = await publishAmo({ env: process.env, zipPath, sourcesPath, dryRun });
      console.log(`firefox: ${res.action} (${res.version ?? res.listing ?? "ok"})`);
    } else {
      throw new PublishError("Usage: node scripts/store-publish.mjs <chrome|firefox> --zip <path> [--sources <path>] [--submit true|false] [--dry-run true|false]");
    }
  } catch (err) {
    console.error(err instanceof PublishError ? err.message : "Store publish failed");
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
