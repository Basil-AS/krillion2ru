import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { PublishError, publishAmo, publishChrome } from "../../scripts/store-publish.mjs";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const fakeServiceAccount = JSON.stringify({
  type: "service_account",
  client_email: "bot@example.iam.gserviceaccount.com",
  private_key: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
});

const PUBLISHER_ID = "12345678-1234-1234-1234-1234567890ab";
const EXTENSION_ID = "abcdefghijklmnopabcdefghijklmnop";

function withTempArchives(fn) {
  const dir = mkdtempSync(join(tmpdir(), "kr2-pub-"));
  const zipPath = join(dir, "ext.zip");
  const sourcesPath = join(dir, "sources.zip");
  writeFileSync(zipPath, Buffer.from("PK\x03\x04dummy-zip"));
  writeFileSync(sourcesPath, Buffer.from("PK\x03\x04dummy-sources"));
  return Promise.resolve()
    .then(() => fn({ zipPath, sourcesPath }))
    .finally(() => rmSync(dir, { recursive: true, force: true }));
}

test("publishChrome refuses to overwrite an item already in PENDING_REVIEW", async () => {
  await withTempArchives(async ({ zipPath }) => {
    const fetcher = async (url) => {
      const s = String(url);
      if (s.includes("oauth2.googleapis.com")) {
        return new Response(JSON.stringify({ access_token: "tok-1", token_type: "Bearer" }), { status: 200 });
      }
      if (s.includes(":fetchStatus")) {
        return new Response(
          JSON.stringify({ submittedItemRevisionStatus: { state: "PENDING_REVIEW" } }),
          { status: 200 },
        );
      }
      throw new Error(`unexpected url: ${s}`);
    };
    await assert.rejects(
      () =>
        publishChrome({
          env: {
            CHROME_WEBSTORE_SERVICE_ACCOUNT_JSON: fakeServiceAccount,
            CWS_PUBLISHER_ID: PUBLISHER_ID,
            CWS_EXTENSION_ID: EXTENSION_ID,
          },
          zipPath,
          submit: true,
          fetcher,
        }),
      (err) => err instanceof PublishError && /PENDING_REVIEW/.test(err.message),
    );
  });
});

test("publishChrome uploads and submits via CWS API v2 when ready", async () => {
  await withTempArchives(async ({ zipPath }) => {
    const calls = [];
    const fetcher = async (url) => {
      const s = String(url);
      calls.push(s);
      if (s.includes("oauth2.googleapis.com")) {
        return new Response(JSON.stringify({ access_token: "tok-2", token_type: "Bearer" }), { status: 200 });
      }
      if (s.includes(":fetchStatus")) {
        return new Response(JSON.stringify({ publishedItemRevisionStatus: { state: "PUBLISHED" } }), { status: 200 });
      }
      if (s.includes(":upload")) {
        return new Response(JSON.stringify({ uploadState: "SUCCEEDED" }), { status: 200 });
      }
      if (s.includes(":publish")) {
        return new Response(JSON.stringify({ state: "PENDING_REVIEW" }), { status: 200 });
      }
      throw new Error(`unexpected url: ${s}`);
    };
    const res = await publishChrome({
      env: {
        CHROME_WEBSTORE_SERVICE_ACCOUNT_JSON: fakeServiceAccount,
        CWS_PUBLISHER_ID: PUBLISHER_ID,
        CWS_EXTENSION_ID: EXTENSION_ID,
      },
      zipPath,
      submit: true,
      fetcher,
    });
    assert.deepEqual(res, { store: "chrome", action: "submitted-for-review", state: "PENDING_REVIEW" });
    assert.equal(calls.length, 4);
  });
});

test("publishAmo uploads, polls validation, and submits version with sources.zip", async () => {
  await withTempArchives(async ({ zipPath, sourcesPath }) => {
    let pollCount = 0;
    const fetcher = async (url, init) => {
      const s = String(url);
      if (s.endsWith("/addons/addon/krillion2ru%40extensions.invalid/") && init.method === "GET") {
        return new Response(JSON.stringify({ guid: "krillion2ru@extensions.invalid" }), { status: 200 });
      }
      if (s.endsWith("/addons/upload/") && init.method === "POST") {
        return new Response(JSON.stringify({ uuid: "up-123", processed: false, valid: false }), { status: 201 });
      }
      if (s.endsWith("/addons/upload/up-123/") && init.method === "GET") {
        pollCount += 1;
        return new Response(JSON.stringify({ uuid: "up-123", processed: true, valid: true }), { status: 200 });
      }
      if (s.endsWith("/versions/") && init.method === "POST") {
        return new Response(JSON.stringify({ version: "0.9.0.203" }), { status: 201 });
      }
      throw new Error(`unexpected url: ${s}`);
    };
    const res = await publishAmo({
      env: {
        AMO_JWT_ISSUER: "user:12345:678",
        AMO_JWT_SECRET: "super-secret-value",
        AMO_ADDON_ID: "krillion2ru@extensions.invalid",
      },
      zipPath,
      sourcesPath,
      fetcher,
      sleep: async () => {},
      pollIntervalMs: 1,
    });
    assert.deepEqual(res, { store: "firefox", action: "submitted-for-review", version: "0.9.0.203" });
    assert.equal(pollCount, 1);
  });
});

test("publishChrome accepts base64-encoded service account JSON", async () => {
  await withTempArchives(async ({ zipPath }) => {
    const fetcher = async (url) => {
      const s = String(url);
      if (s.includes("oauth2.googleapis.com")) {
        return new Response(JSON.stringify({ access_token: "tok-b64", token_type: "Bearer" }), { status: 200 });
      }
      if (s.includes(":fetchStatus")) {
        return new Response(JSON.stringify({ publishedItemRevisionStatus: { state: "PUBLISHED" } }), { status: 200 });
      }
      throw new Error(`unexpected url: ${s}`);
    };
    const res = await publishChrome({
      env: {
        CHROME_WEBSTORE_SERVICE_ACCOUNT_JSON: Buffer.from(fakeServiceAccount, "utf8").toString("base64"),
        CWS_PUBLISHER_ID: PUBLISHER_ID,
        CWS_EXTENSION_ID: EXTENSION_ID,
      },
      zipPath,
      dryRun: true,
      fetcher,
    });
    assert.deepEqual(res, { store: "chrome", action: "dry-run", state: "READY" });
  });
});
