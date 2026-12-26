import * as oidc from "openid-client";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { app, prefix, port, pocket } from "./settings.mjs";

const issuer = "https://prelive-oauth2.quran.foundation";
const api = "https://apis-prelive.quran.foundation/auth/v1/";
const scopes = pocket
  ? "openid bookmark.read collection.read reading_session.read"
  : "openid bookmark.read";
const purpose = pocket
  ? "bookmarked ayahs, collection names and last reading location"
  : "bookmarked ayahs for language study";
const escape = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const verse = (chapter, ayah) =>
  Number.isInteger(chapter) &&
  chapter > 0 &&
  chapter <= 114 &&
  Number.isInteger(ayah) &&
  ayah > 0 &&
  ayah <= 286
    ? chapter + ":" + ayah
    : null;

export async function configure(env) {
  const id = env[prefix + "_PRELIVE_ID"];
  const secret = env[prefix + "_PRELIVE_SECRET"];
  if (!id || !secret || env[prefix + "_PILOT"] !== "prelive")
    throw Error("Disabled");
  const config = await oidc.discovery(
    new URL(issuer),
    id,
    undefined,
    oidc.ClientSecretBasic(secret),
    { execute: [oidc.enableNonRepudiationChecks], timeout: 10 },
  );
  const meta = config.serverMetadata();
  if (
    meta.issuer !== issuer ||
    meta.token_endpoint !== issuer + "/oauth2/token" ||
    meta.jwks_uri !== issuer + "/.well-known/jwks.json" ||
    meta.revocation_endpoint !== issuer + "/oauth2/revoke" ||
    ![
      issuer + "/oauth2/auth",
      "https://prelive-oauth2.quran.com/oauth2/auth",
    ].includes(meta.authorization_endpoint)
  )
    throw Error("Unexpected provider");
  return config;
}

async function snapshot(config, token, request) {
  async function read(path) {
    const response = await request(api + path, {
      method: "GET",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      headers: {
        "x-client-id": config.clientMetadata().client_id,
        "x-auth-token": token,
      },
    });
    if (!response.ok) throw Error("Read failed");
    const { success, data } = await response.json();
    if (success !== true || !Array.isArray(data))
      throw Error("Unexpected response");
    return data.slice(0, 20);
  }
  const bookmarks = await read("bookmarks?type=ayah&mushafId=1&first=20");
  const rows = [
    [
      "Bookmarked ayahs",
      bookmarks
        .filter((b) => b.type === "ayah")
        .map((b) => verse(b.key, b.verseNumber)),
    ],
  ];
  if (pocket) {
    const collections = await read("collections");
    const recent = await read("reading-sessions?first=1");
    rows.push(
      [
        "Collections",
        collections.map(
          (c) => typeof c.name === "string" && c.name.slice(0, 120),
        ),
      ],
      [
        "Last reading location",
        recent.map((r) => verse(r.chapterNumber, r.verseNumber)),
      ],
    );
  }
  return rows
    .map(
      ([label, values]) =>
        "<h2>" +
        label +
        "</h2><p>" +
        (values.filter(Boolean).map(escape).join(" · ") ||
          "No entries to display") +
        "</p>",
    )
    .join("");
}

// Single process, loopback only. No access or refresh token is retained between requests.
export function pilot(config, request = fetch) {
  const origin = "http://localhost:" + port;
  const redirect = origin + "/callback";
  const pending = new Map();
  const cookieName = prefix + "_pilot";
  return createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    );
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const page = (status, body) => {
      res.writeHead(status, { "Content-Type": "text/html; charset=utf-8" });
      res.end(
        '<!doctype html><html lang="en"><title>' +
          app +
          " | Quran ID test</title><main><h1>" +
          app +
          "</h1><p>Pre-live test · No changes to your account</p>" +
          body +
          "</main></html>",
      );
    };
    const jump = (url) => {
      res.writeHead(303, { Location: url });
      res.end();
    };
    const cookie = (key, age) =>
      res.setHeader(
        "Set-Cookie",
        cookieName +
          "=" +
          key +
          "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
          age,
      );
    const fail = () =>
      page(400, 'Unable to complete this test. <a href="/">Start again</a>');
    try {
      if (req.headers.host !== new URL(origin).host) return fail();
      const url = new URL(req.url, origin);
      if (url.origin !== origin) return fail();
      for (const [id, entry] of pending)
        if (entry.until <= Date.now()) pending.delete(id);
      const key = req.headers.cookie
        ?.split(/; */)
        .find((s) => s.startsWith(cookieName + "="))
        ?.split("=")[1];
      if (req.method === "GET" && url.pathname === "/") {
        pending.delete(key);
        cookie("", 0);
        return page(
          200,
          '<form method="post" action="/start"><label><input type="checkbox" name="consent" value="yes" required> I agree to let ' +
            app +
            " read my " +
            purpose +
            " once for this preview. Only the first page is shown. No local records are uploaded.</label><p><button>Sign in with Quran ID</button></p></form>",
        );
      }
      if (
        req.method === "POST" &&
        url.pathname === "/start" &&
        req.headers.origin === origin
      ) {
        let body = "";
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 128) return fail();
        }
        if (body !== "consent=yes" || pending.size >= 100) return fail();
        const id = oidc.randomState(),
          state = oidc.randomState(),
          nonce = oidc.randomNonce();
        const verifier = oidc.randomPKCECodeVerifier();
        const auth = oidc.buildAuthorizationUrl(config, {
          redirect_uri: redirect,
          scope: scopes,
          state,
          nonce,
          code_challenge_method: "S256",
          code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
        });
        pending.delete(key);
        pending.set(id, { state, nonce, verifier, until: Date.now() + 300000 });
        cookie(id, 300);
        return jump(auth.href);
      }
      const entry = pending.get(key);
      if (!entry || req.method !== "GET") return fail();
      pending.delete(key);
      cookie("", 0);
      if (url.pathname === "/preview" && entry.result)
        return page(200, entry.result + '<a href="/">Close preview</a>');
      if (
        url.pathname !== "/callback" ||
        !entry.state ||
        url.searchParams.get("state") !== entry.state
      )
        return fail();
      const tokens = await oidc.authorizationCodeGrant(config, url, {
        expectedState: entry.state,
        expectedNonce: entry.nonce,
        pkceCodeVerifier: entry.verifier,
        idTokenExpected: true,
      });
      let result;
      try {
        if (
          !tokens.claims()?.sub ||
          tokens.refresh_token ||
          (tokens.scope &&
            tokens.scope.split(" ").sort().join(" ") !==
              scopes.split(" ").sort().join(" "))
        )
          throw Error();
        result = await snapshot(config, tokens.access_token, request);
      } finally {
        for (const token of [tokens.refresh_token, tokens.access_token].filter(
          Boolean,
        ))
          await oidc.tokenRevocation(config, token);
      }
      const ticket = oidc.randomState();
      pending.set(ticket, { result, until: Date.now() + 30000 });
      cookie(ticket, 30);
      jump("/preview");
    } catch {
      fail();
    }
  });
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    const server = pilot(await configure(process.env));
    server.on("error", () => {
      console.error("Pilot unavailable");
      process.exitCode = 1;
    });
    server.listen(port, "127.0.0.1", () => console.log(app + " ready at http://localhost:3000/"));
  } catch {
    console.error("Pilot disabled or pre-live configuration unavailable");
    process.exitCode = 1;
  }
}
