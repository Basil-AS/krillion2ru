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

const fixtureManifestVersion = [0, 9, 0, 203].join(".");
for (const patchStatus of [200, 400]) {
  test(`publishAmo separates source upload and compatibility update (HTTP ${patchStatus})`, async () => {
    await withTempArchives(async ({ zipPath, sourcesPath }) => {
      let pollCount = 0;
      let createCount = 0;
      let patchCount = 0;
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
          createCount += 1;
          assert.equal(init.body.get("upload"), "up-123");
          assert.equal(init.body.get("source").name, "sources.zip");
          assert.equal(init.body.has("compatibility"), false);
          return new Response(JSON.stringify({ id: 123, version: fixtureManifestVersion }), { status: 201 });
        }
        if (s.endsWith("/versions/123/") && init.method === "PATCH") {
          patchCount += 1;
          assert.equal(init.headers["Content-Type"], "application/json");
          assert.deepEqual(JSON.parse(init.body), { compatibility: ["firefox", "android"] });
          return new Response(JSON.stringify({ compatibility: { firefox: { min: "140" }, android: { min: "142" } } }), { status: patchStatus });
        }
        throw new Error(`unexpected url: ${s}`);
      };
      const run = () => publishAmo({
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
      if (patchStatus === 200) {
        assert.deepEqual(await run(), { store: "firefox", action: "submitted-for-review", version: fixtureManifestVersion });
      } else await assert.rejects(run, /inspect created version before retrying/);
      assert.equal(pollCount, 1);
      assert.equal(createCount, 1);
      assert.equal(patchCount, 1);
    });
  });
}

for (const [label, states, submit, expected] of [
  ["pending to success", ["IN_PROGRESS", "SUCCEEDED"], true, "submitted-for-review"],
  ["pending draft success", ["SUCCEEDED"], false, "uploaded-draft"],
  ["failed", ["FAILED"], true, /did not succeed/],
  ["timeout", ["IN_PROGRESS", "IN_PROGRESS"], true, /timed out/],
]) {
  test(`publishChrome handles asynchronous upload: ${label}`, async () => {
    await withTempArchives(async ({ zipPath }) => {
      let statusCalls = 0;
      let publishCalls = 0;
      const fetcher = async (url) => {
        if (url.includes("oauth2.googleapis.com")) return Response.json({ access_token: "mock" });
        if (url.endsWith(":fetchStatus")) {
          const i = statusCalls++;
          return Response.json(i === 0 ? {} : { lastAsyncUploadState: states[i - 1] });
        }
        if (url.endsWith(":upload")) return Response.json({ uploadState: "IN_PROGRESS" });
        if (url.endsWith(":publish")) {
          publishCalls += 1;
          assert.equal(states[statusCalls - 2], "SUCCEEDED");
          return Response.json({ state: "PENDING_REVIEW" });
        }
        throw new Error("unexpected request");
      };
      const run = () => publishChrome({
        env: {
          CHROME_WEBSTORE_SERVICE_ACCOUNT_JSON: fakeServiceAccount,
          CWS_PUBLISHER_ID: PUBLISHER_ID,
          CWS_EXTENSION_ID: EXTENSION_ID,
        },
        zipPath, submit, fetcher, sleep: async () => {}, maxPollAttempts: 2,
      });
      if (typeof expected === "string") assert.equal((await run()).action, expected);
      else await assert.rejects(run, expected);
      assert.equal(statusCalls, states.length + 1);
      assert.equal(publishCalls, expected === "submitted-for-review" ? 1 : 0);
    });
  });
}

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


for (const phase of ["before upload", "during upload"]) {
  test(`publishChrome refuses competing store operation: ${phase}`, async () => {
    await withTempArchives(async ({ zipPath }) => {
      let statusCalls = 0;
      let uploadCalls = 0;
      let publishCalls = 0;
      const fetcher = async (url) => {
        if (url.includes("oauth2.googleapis.com")) return Response.json({ access_token: "mock" });
        if (url.endsWith(":fetchStatus")) {
          statusCalls += 1;
          return Response.json(phase === "before upload"
            ? { lastAsyncUploadState: "IN_PROGRESS" }
            : statusCalls === 1 ? {} : {
              lastAsyncUploadState: "SUCCEEDED",
              submittedItemRevisionStatus: { state: "PENDING_REVIEW" },
            });
        }
        if (url.endsWith(":upload")) {
          uploadCalls += 1;
          return Response.json({ uploadState: "IN_PROGRESS" });
        }
        if (url.endsWith(":publish")) publishCalls += 1;
        throw new Error("unexpected request");
      };
      await assert.rejects(() => publishChrome({
        env: {
          CHROME_WEBSTORE_SERVICE_ACCOUNT_JSON: fakeServiceAccount,
          CWS_PUBLISHER_ID: PUBLISHER_ID,
          CWS_EXTENSION_ID: EXTENSION_ID,
        },
        zipPath, submit: true, fetcher, sleep: async () => {},
      }), phase === "before upload" ? /already has an upload in progress/ : /entered PENDING_REVIEW/);
      assert.equal(uploadCalls, phase === "before upload" ? 0 : 1);
      assert.equal(publishCalls, 0);
    });
  });
}
