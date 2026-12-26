import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { once } from "node:events";
import * as oidc from "openid-client";
import { pilot, configure } from "./server.mjs";
import { port, pocket } from "./settings.mjs";

test("requires explicit pre-live configuration", async () =>
  assert.rejects(configure({})));
test("one-shot read-only flow", async (t) => {
  const origin = "http://localhost:" + port;
  const issuer = "https://mock.invalid";
  const config = new oidc.Configuration(
    {
      issuer,
      authorization_endpoint: issuer + "/authorize",
      token_endpoint: issuer + "/token",
      jwks_uri: issuer + "/keys",
      revocation_endpoint: issuer + "/revoke",
    },
    "mock",
    {},
    oidc.ClientSecretBasic("fake"),
  );
  oidc.enableNonRepudiationChecks(config);
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  const encode = (x) => Buffer.from(JSON.stringify(x)).toString("base64url");
  let nonce,
    challenge,
    revokes = 0,
    block = false,
    wrongNonce = false;
  config[oidc.customFetch] = async (url, options) => {
    const path = new URL(url).pathname;
    if (path === "/keys")
      return Response.json({ keys: [publicKey.export({ format: "jwk" })] });
    if (path === "/revoke") {
      revokes++;
      return new Response(null, { status: 200 });
    }
    assert.equal(path, "/token");
    assert.equal(
      await oidc.calculatePKCECodeChallenge(
        new URLSearchParams(options.body).get("code_verifier"),
      ),
      challenge,
    );
    const iat = Math.floor(Date.now() / 1000);
    const data =
      encode({ alg: "RS256" }) +
      "." +
      encode({
        iss: issuer,
        sub: "dummy",
        aud: "mock",
        iat,
        exp: iat + 300,
        nonce: wrongNonce ? "bad" : nonce,
      });
    const id_token =
      data +
      "." +
      sign("RSA-SHA256", Buffer.from(data), privateKey).toString("base64url");
    return Response.json({
      access_token: "fake-access",
      token_type: "Bearer",
      id_token,
    });
  };
  const calls = [];
  const server = pilot(config, async (url, opts) => {
    assert.equal(opts.method, "GET");
    assert.equal(opts.headers["x-auth-token"], "fake-access");
    assert.equal(new URL(url).origin, "https://apis-prelive.quran.foundation");
    calls.push(new URL(url).pathname);
    if (block) return new Response("private error", { status: 403 });
    return Response.json({
      success: true,
      data: [
        {
          key: 2,
          type: "ayah",
          verseNumber: 5,
          chapterNumber: 4,
          name: "<script>private</script>",
        },
      ],
    });
  });
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const get = (path, cookie = "") =>
    fetch(origin + path, { redirect: "manual", headers: { cookie } });
  const start = (body = "consent=yes") =>
    fetch(origin + "/start", {
      method: "POST",
      headers: { origin },
      body,
      redirect: "manual",
    });
  const cookie = (r) => r.headers.get("set-cookie").split(";")[0];
  assert.equal((await start("")).status, 400);
  async function login() {
    const r = await start();
    assert.equal(r.status, 303);
    const q = new URL(r.headers.get("location")).searchParams;
    assert.equal(q.get("redirect_uri"), "http://localhost:3000/callback");
    nonce = q.get("nonce");
    challenge = q.get("code_challenge");
    assert.equal(
      q.get("scope"),
      pocket
        ? "openid bookmark.read collection.read reading_session.read"
        : "openid bookmark.read",
    );
    assert.equal(q.get("code_challenge_method"), "S256");
    return ["/callback?code=fake&state=" + q.get("state"), cookie(r)];
  }
  let [path, key] = await login();
  assert.equal((await get(path + "bad", key)).status, 400);
  assert.equal((await get(path, key)).status, 400);
  wrongNonce = true;
  assert.equal((await get(...(await login()))).status, 400);
  wrongNonce = false;
  assert.equal(calls.length, 0);
  const args = await login();
  const success = await get(...args);
  assert.equal(success.status, 303);
  assert.equal(success.headers.get("location"), "/preview");
  assert.equal((await get(...args)).status, 400);
  const view = await get("/preview", cookie(success));
  assert.equal(view.headers.get("cache-control"), "no-store");
  const html = await view.text();
  assert.match(html, /2:5/);
  assert.doesNotMatch(html, /fake-access|<script>|dummy/);
  if (pocket) {
    assert.match(html, /4:5/);
    assert.match(html, /&lt;script&gt;/);
  }
  assert.deepEqual(
    calls,
    pocket
      ? [
          "/auth/v1/bookmarks",
          "/auth/v1/collections",
          "/auth/v1/reading-sessions",
        ]
      : ["/auth/v1/bookmarks"],
  );
  assert.equal((await get("/preview", cookie(success))).status, 400);
  assert.equal(revokes, 1);
  block = true;
  const denied = await get(...(await login()));
  assert.equal(denied.status, 400);
  assert.doesNotMatch(await denied.text(), /private error|fake-access/);
  assert.equal(revokes, 2);
});
