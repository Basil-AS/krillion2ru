import assert from "node:assert/strict";
import { generateKeyPairSync, verify, createHmac } from "node:crypto";
import test from "node:test";
import { checkAmo, checkChrome } from "../../scripts/store-preflight.mjs";

const now = Date.UTC(2026, 0, 1);
const amo = { AMO_JWT_ISSUER: "fixture-issuer", AMO_JWT_SECRET: "fixture-secret" };
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const service = JSON.stringify({
  type: "service_account", client_email: "fixture@example.com",
  private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
  token_uri: "https://example.com/never-use-this",
});
const chrome = { CHROME_WEBSTORE_SERVICE_ACCOUNT_JSON: service };
const publisher = "00000000-0000-4000-8000-000000000001";
const item = "a".repeat(32);
const parse = (value) => JSON.parse(Buffer.from(value, "base64url").toString("utf8"));

test("AMO authenticates with a short-lived JWT and no listing mutation", async () => {
  const result = await checkAmo(amo, async (url, opts) => {
    assert.equal(url, "https://addons.mozilla.org/api/v5/accounts/profile/");
    assert.equal(opts.method, "GET");
    assert.equal(opts.redirect, "error");
    const [header, claims, signature] = opts.headers.Authorization.slice(4).split(".");
    assert.equal(parse(header).alg, "HS256");
    assert.equal(parse(claims).iss, amo.AMO_JWT_ISSUER);
    assert.equal(parse(claims).exp - parse(claims).iat, 60);
    assert.equal(signature, createHmac("sha256", amo.AMO_JWT_SECRET).update(header + "." + claims).digest("base64url"));
    return new Response("{}", { status: 200 });
  }, now);
  assert.deepEqual(result, { credentials: true, listing: "not-configured" });
});

test("AMO distinguishes missing listing from credential failure", async () => {
  let count = 0;
  const result = await checkAmo({ ...amo, AMO_ADDON_ID: "fixture@extensions.invalid" }, async (_, options) => {
    assert.equal(options.method, "GET");
    return new Response("{}", { status: ++count === 1 ? 200 : 404 });
  }, now);
  assert.equal(result.listing, "not-found");
  await assert.rejects(checkAmo(amo, async () => new Response("private response", { status: 401 }), now), {
    message: "AMO profile: HTTP 401",
  });
});

test("Chrome uses signed read-only assertion, fixed Google URLs and GET fetchStatus", async () => {
  let count = 0;
  const result = await checkChrome({ ...chrome, CWS_PUBLISHER_ID: publisher, CWS_EXTENSION_ID: item }, async (url, options) => {
    count++;
    if (count === 1) {
      assert.equal(url, "https://oauth2.googleapis.com/token");
      assert.equal(options.method, "POST");
      const [header, claims, signature] = options.body.get("assertion").split(".");
      assert.equal(parse(header).alg, "RS256");
      assert.equal(parse(claims).scope, "https://www.googleapis.com/auth/chromewebstore.readonly");
      assert.equal(parse(claims).aud, url);
      assert.equal(parse(claims).exp - parse(claims).iat, 600);
      assert.ok(verify("RSA-SHA256", Buffer.from(header + "." + claims), publicKey, Buffer.from(signature, "base64url")));
      return Response.json({ access_token: "fixture-token", token_type: "Bearer" });
    }
    assert.equal(url, "https://chromewebstore.googleapis.com/v2/publishers/" + publisher + "/items/" + item + ":fetchStatus");
    assert.equal(options.method, "GET");
    assert.equal(options.headers.Authorization, "Bearer fixture-token");
    return Response.json({});
  }, now);
  assert.equal(count, 2);
  assert.deepEqual(result, { credentials: true, listing: "reachable" });
});

test("Chrome token-only check does not claim listing access", async () => {
  const result = await checkChrome(chrome, async () => Response.json({
    access_token: "fixture-token", token_type: "Bearer",
  }), now);
  assert.deepEqual(result, { credentials: true, listing: "not-configured" });
});

test("missing, malformed, unauthorized and transport errors are redacted", async () => {
  await assert.rejects(checkChrome({}, async () => { throw Error("must not fetch"); }), {
    message: "CHROME_WEBSTORE_SERVICE_ACCOUNT_JSON is missing or invalid",
  });
  await assert.rejects(checkChrome(chrome, async () => new Response("credential-bearing error", { status: 403 }), now), {
    message: "Google OAuth: HTTP 403",
  });
  await assert.rejects(checkAmo(amo, async () => { throw Error("raw private diagnostic"); }, now), {
    message: "AMO profile: connection failed",
  });
});
