// Creates the same session cookie that src/lib/auth.ts does (an HS256 JWT
// signed with SESSION_SECRET), so the person running the app is signed in.
const { createHmac } = require("node:crypto");

const SESSION_COOKIE = "kt-session";
const SESSION_DURATION = 60 * 60 * 24 * 30; // 30 days, as in auth.ts

function b64url(input) {
  return Buffer.from(input).toString("base64url");
}

function createSessionToken(secret) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "HS256" }));
  const payload = b64url(
    JSON.stringify({ authenticated: true, iat: now, exp: now + SESSION_DURATION })
  );
  const signature = createHmac("sha256", secret).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${signature}`;
}

module.exports = { createSessionToken, SESSION_COOKIE, SESSION_DURATION };
