// End-to-end auth check against a running backend: `node scripts/smoke-auth.mjs`
const API = process.env.API_URL ?? "http://localhost:4000";
const ORIGIN = process.env.WEB_ORIGIN ?? "http://localhost:3000";
const browser = { Origin: ORIGIN, "X-Requested-With": "nifty", "Content-Type": "application/json" };

let failures = 0;
function check(name, condition, detail = "") {
  console.log(`${condition ? "PASS" : "FAIL"}  ${name}${condition ? "" : `  ${detail}`}`);
  if (!condition) failures++;
}

async function call(path, { method = "GET", headers = {}, body, cookie } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: Object.fromEntries(
      Object.entries({ ...headers, ...(cookie ? { Cookie: cookie } : {}) }).filter(
        ([key]) => body !== undefined || key !== "Content-Type",
      ),
    ),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const setCookie = res.headers.get("set-cookie") ?? "";
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  const rt = /nifty_rt=([^;]*)/.exec(setCookie)?.[1];
  return { status: res.status, json, setCookie, cookie: rt ? `nifty_rt=${rt}` : undefined };
}

const email = `smoke.${Date.now()}@example.com`;
const password = "Sm0keTestPass";

check("health", (await call("/api/health")).status === 200);

let r = await call("/api/auth/register", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: { name: "Smoke", email, password },
});
check("register without CSRF header is blocked", r.status === 403, r.status);

r = await call("/api/auth/register", { method: "POST", headers: browser, body: { name: "Smoke", email, password: "weak" } });
check("weak password rejected", r.status === 400, r.status);

r = await call("/api/auth/register", { method: "POST", headers: browser, body: { name: "Smoke", email, password } });
check("register", r.status === 201 && !!r.json?.accessToken, JSON.stringify(r.json));
check("refresh cookie is HttpOnly + SameSite=Strict", /HttpOnly/i.test(r.setCookie) && /SameSite=Strict/i.test(r.setCookie), r.setCookie);

r = await call("/api/auth/register", { method: "POST", headers: browser, body: { name: "Smoke", email, password } });
check("duplicate email rejected", r.status === 409, r.status);

r = await call("/api/auth/login", { method: "POST", headers: browser, body: { email, password: "WrongPass123" } });
const wrongPassMsg = r.json?.error?.message;
check("wrong password -> 401", r.status === 401, r.status);
r = await call("/api/auth/login", { method: "POST", headers: browser, body: { email: "nobody@example.com", password } });
check("unknown email gives same error", r.status === 401 && r.json?.error?.message === wrongPassMsg, JSON.stringify(r.json));

r = await call("/api/auth/login", { method: "POST", headers: browser, body: { email: email.toUpperCase(), password, rememberMe: true } });
check("login (email case-insensitive)", r.status === 200 && !!r.json?.accessToken, JSON.stringify(r.json));
const access = r.json?.accessToken;
const cookie1 = r.cookie;

r = await call("/api/auth/me", { headers: { Authorization: `Bearer ${access}` } });
check("me with token", r.status === 200 && r.json?.user?.email === email, JSON.stringify(r.json));
check("me does not leak password hash", r.json?.user && !("passwordHash" in r.json.user));
check("me without token -> 401", (await call("/api/auth/me")).status === 401);
check("me with forged token -> 401", (await call("/api/auth/me", { headers: { Authorization: "Bearer abc.def.ghi" } })).status === 401);

r = await call("/api/auth/refresh", { method: "POST", headers: browser, cookie: cookie1 });
check("refresh rotates token", r.status === 200 && !!r.cookie && r.cookie !== cookie1, JSON.stringify(r.json));
const cookie2 = r.cookie;

r = await call("/api/auth/refresh", { method: "POST", headers: browser, cookie: cookie1 });
check("old token within grace -> REFRESH_RACE", r.status === 401 && r.json?.error?.code === "REFRESH_RACE", JSON.stringify(r.json));

r = await call("/api/auth/refresh", { method: "POST", headers: browser, cookie: cookie2 });
check("new token refreshes", r.status === 200, JSON.stringify(r.json));
const cookie3 = r.cookie;
const access3 = r.json?.accessToken;

r = await call("/api/auth/logout", { method: "POST", headers: browser, cookie: cookie3 });
check("logout", r.status === 204, r.status);
check("access token dead after logout", (await call("/api/auth/me", { headers: { Authorization: `Bearer ${access3}` } })).status === 401);
check("refresh dead after logout", (await call("/api/auth/refresh", { method: "POST", headers: browser, cookie: cookie3 })).status === 401);

for (let i = 0; i < 5; i++) {
  await call("/api/auth/login", { method: "POST", headers: browser, body: { email, password: "WrongPass123" } });
}
r = await call("/api/auth/login", { method: "POST", headers: browser, body: { email, password } });
check("account locked after 5 failures", r.status === 401, r.status);

console.log(failures === 0 ? "\nAll checks passed" : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
