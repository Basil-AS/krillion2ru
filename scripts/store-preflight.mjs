// Read-only credential verification. Run only on a reviewed protected ref.
// Never log account identifiers, credentials, JWTs, tokens or response bodies.
import { createHmac, createPrivateKey, randomUUID, sign } from "node:crypto";
import { pathToFileURL } from "node:url";

const AMO_PROFILE = "https://addons.mozilla.org/api/v5/accounts/profile/";
const OAUTH = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/chromewebstore.readonly";
const STORE = "https://chromewebstore.googleapis.com/v2/publishers/";

class PreflightError extends Error {}

function required(env, name, maximum = 4096) {
  const value = env[name];
  if (typeof value !== "string" || !value.trim() || value.length > maximum) {
    throw new PreflightError(name + " is missing or invalid");
  }
  return value;
}

function encode(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function jwt(header, claims, signer) {
  const unsigned = encode(header) + "." + encode(claims);
  return unsigned + "." + signer(unsigned).toString("base64url");
}

async function safeFetch(fetcher, url, options, label) {
  try {
    return await fetcher(url, {
      ...options, redirect: "error", signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
  } catch {
    throw new PreflightError(label + ": connection failed");
  }
}

async function discard(response) {
  try { await response.body?.cancel(); } catch { /* already consumed */ }
}

function status(response, label) {
  if (response.status !== 200) {
    throw new PreflightError(label + ": HTTP " + response.status);
  }
}

export async function checkAmo(env, fetcher = fetch, now = Date.now()) {
  const issuer = required(env, "AMO_JWT_ISSUER");
  const secret = required(env, "AMO_JWT_SECRET");
  const token = () => {
    const iat = Math.floor(now / 1000);
    return jwt({ alg: "HS256", typ: "JWT" }, {
      iss: issuer, jti: randomUUID(), iat, exp: iat + 60,
    }, (value) => createHmac("sha256", secret).update(value).digest());
  };
  const profile = await safeFetch(fetcher, AMO_PROFILE, {
    method: "GET", headers: { Authorization: "JWT " + token(), Accept: "application/json" },
  }, "AMO profile");
  await discard(profile);
  status(profile, "AMO profile");
  // Profile authentication can succeed before a listing exists. A 404 for
  // an explicitly configured GUID is reported separately, never as success.
  const addon = env.AMO_ADDON_ID?.trim();
  if (!addon) return { credentials: true, listing: "not-configured" };
  if (addon.length > 255 || !/^[A-Za-z0-9_@.{}-]+$/.test(addon)) {
    throw new PreflightError("AMO_ADDON_ID is invalid");
  }
  const response = await safeFetch(fetcher,
    "https://addons.mozilla.org/api/v5/addons/addon/" + encodeURIComponent(addon) + "/", {
      method: "GET", headers: { Authorization: "JWT " + token(), Accept: "application/json" },
    }, "AMO listing");
  await discard(response);
  if (response.status === 404) return { credentials: true, listing: "not-found" };
  if (response.status === 403) return { credentials: true, listing: "pending-review-or-forbidden" };
  status(response, "AMO listing");
  // A public listing response alone does not establish update ownership.
  return { credentials: true, listing: "reachable" };
}

function parseServiceAccountJson(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    try {
      const decoded = Buffer.from(raw.replace(/\s+/g, ""), "base64").toString("utf8");
      if (decoded.trim().startsWith("{")) return JSON.parse(decoded);
    } catch { /* fall through */ }
    throw new PreflightError("CHROME_WEBSTORE_SERVICE_ACCOUNT_JSON is missing or invalid");
  }
}

export async function checkChrome(env, fetcher = fetch, now = Date.now()) {
  const raw = required(env, "CHROME_WEBSTORE_SERVICE_ACCOUNT_JSON", 65536);
  const service = parseServiceAccountJson(raw);
  if (!service || service.type !== "service_account" ||
      typeof service.client_email !== "string" || service.client_email.length > 320 ||
      !/^[^@\s]+@[^@\s]+$/.test(service.client_email) ||
      typeof service.private_key !== "string" || service.private_key.length > 32768) {
    throw new PreflightError("Chrome service account credential has an invalid shape");
  }
  // Do not trust a token_uri from a supplied JSON document. Always use
  // Google's fixed OAuth endpoint and the least-privilege read-only scope.
  let assertion;
  try {
    const key = createPrivateKey(service.private_key);
    if (key.asymmetricKeyType !== "rsa") throw Error("key type");
    const iat = Math.floor(now / 1000);
    assertion = jwt({ alg: "RS256", typ: "JWT" }, {
      iss: service.client_email, scope: SCOPE, aud: OAUTH, iat, exp: iat + 600,
    }, (value) => sign("RSA-SHA256", Buffer.from(value), key));
  } catch {
    throw new PreflightError("Chrome service account signing key is invalid");
  }
  const token = await safeFetch(fetcher, OAUTH, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion,
    }),
  }, "Google OAuth");
  if (token.status !== 200) {
    await discard(token);
    status(token, "Google OAuth");
  }
  let data;
  try {
    data = await token.json();
  } catch {
    throw new PreflightError("Google OAuth returned invalid JSON");
  }
  if (!data || typeof data.access_token !== "string" || data.access_token.length > 8192 ||
      !data.access_token.trim() || !/^bearer$/i.test(data.token_type ?? "")) {
    throw new PreflightError("Google OAuth returned an invalid token response");
  }
  const publisher = env.CWS_PUBLISHER_ID?.trim();
  const item = env.CWS_EXTENSION_ID?.trim();
  if (!publisher || !item) return { credentials: true, listing: "not-configured" };
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(publisher) ||
      !/^[a-p]{32}$/.test(item)) {
    throw new PreflightError("Chrome publisher or extension ID is invalid");
  }
  const response = await safeFetch(fetcher,
    STORE + publisher + "/items/" + item + ":fetchStatus", {
      method: "GET", headers: { Authorization: "Bearer " + data.access_token, Accept: "application/json" },
    }, "Chrome fetchStatus");
  await discard(response);
  status(response, "Chrome fetchStatus");
  return { credentials: true, listing: "reachable" };
}

async function main() {
  const target = process.argv[2];
  try {
    if (target !== "amo" && target !== "chrome") throw new PreflightError("Select amo or chrome");
    const result = await (target === "amo" ? checkAmo(process.env) : checkChrome(process.env));
    console.log(target + ": credential authentication passed");
    if (result.listing === "reachable") console.log(target + ": listing query passed (read-only)");
    else console.log(target + ": listing not verified (" + result.listing + ")");
  } catch (error) {
    // All custom errors contain only fixed labels, names of expected env
    // variables and HTTP status codes. Never print unexpected error details.
    console.error(error instanceof PreflightError ? error.message : "Store preflight failed");
    process.exitCode = 1;
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
