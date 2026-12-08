// Screen tests: runs the real index.html + JS in a simulated browser with a stubbed backend.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const read = p => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const strip = s => s.replace(/^import .*;\s*$/gm, "");
const names = s => [...s.matchAll(/^export (?:const|function) (\w+)/gm)].map(m => m[1]);
const wrap = (src, pre = "") => `(() => {${pre}\n${strip(src).replace(/^export /gm, "")}\nreturn { ${names(src).join(", ")} };})()`;

// Turns the ES modules into one classic script so jsdom can run it.
function bundle() {
  const [fmt, cty, api, main] = ["js/format.js", "js/countries.js", "js/api.js", "js/main.js"].map(read);
  return `const { ${names(fmt)} } = ${wrap(fmt)};\nconst { ${names(cty)} } = ${wrap(cty)};
const api = ${wrap(api, 'const createClient = window.__createClient; const SUPABASE_URL = "x", SUPABASE_KEY = "y";')};\n${strip(main)}`;
}
const stub = (DATA, session, rpcs) => () => {
  const q = t => { const o = { one: false, select: () => o, order: () => o, eq: () => o, limit: () => o, or: () => o,
    maybeSingle: () => { o.one = true; return o; },
    then: (res, rej) => Promise.resolve({ data: DATA[t] ?? (o.one ? null : []), error: null }).then(res, rej) }; return o; };
  const ok = async () => ({ data: {}, error: null });
  return { from: q, rpc: n => Promise.resolve({ data: rpcs?.[n] ?? null, error: null }),
    auth: { getSession: async () => ({ data: { session } }), onAuthStateChange: () => ({ data: { subscription: {} } }),
      signUp: ok, signInWithPassword: ok, resetPasswordForEmail: ok, updateUser: ok, signOut: ok } };
};
const tick = (ms = 120) => new Promise(r => setTimeout(r, ms));

async function load({ tz = "Africa/Kampala", session = null, data = {}, rpcs } = {}) {
  const html = read("index.html").replace(/<script[\s\S]*?<\/script>/g, "");
  const w = new JSDOM(html, { runScripts: "outside-only", pretendToBeVisual: true, url: "https://example.test/IMARA/" }).window;
  w.__createClient = stub(data, session, rpcs);
  Object.defineProperty(w, "crypto", { value: { randomUUID: () => "00000000-0000-4000-8000-000000000000" }, configurable: true });
  w.Intl.DateTimeFormat = function () { return { resolvedOptions: () => ({ timeZone: tz }) }; };
  w.eval(bundle());
  await tick();
  return w;
}
const C = [{ code: "KE", name: "Kenya", currency: "KES", dial: "+254" }, { code: "UG", name: "Uganda", currency: "UGX", dial: "+256" }];
const $ = (w, id) => w.document.getElementById(id);

test("welcome screen shows, and the country is guessed from the device", async () => {
  const w = await load({ data: { countries: C } });
  assert.equal($(w, "welcome").hidden, false);
  assert.equal($(w, "app").hidden, true);
  assert.equal($(w, "country").options.length, 3);            // placeholder + 2 countries
  assert.equal($(w, "country").value, "UG");
  const unsure = await load({ tz: "Europe/Paris", data: { countries: C } });
  assert.equal($(unsure, "country").value, "");              // never silently defaults to the first country
});

test("sign-up: phone prefix warning, one-tap fix, and a country is required", async () => {
  const w = await load({ data: { countries: C } });
  $(w, "toggle").click();
  assert.equal($(w, "signupFields").hidden, false);
  assert.equal($(w, "forgot").hidden, true);
  $(w, "phone").value = "+254 712 345 678"; $(w, "phone").dispatchEvent(new w.Event("input"));
  assert.match($(w, "phoneNote").textContent, /Kenya/);
  $(w, "swC").click();
  assert.equal($(w, "country").value, "KE");
  $(w, "country").value = ""; $(w, "country").dispatchEvent(new w.Event("change"));
  $(w, "fullName").value = "Amina Wanjiru"; $(w, "email").value = "a@x.com"; $(w, "pw").value = "password123";
  $(w, "authBtn").click(); await tick();
  assert.match($(w, "authMsg").textContent, /Choose your country/);
});

test("if countries cannot load, a retry button appears instead of an empty box", async () => {
  const w = await load({ data: {} });
  assert.equal($(w, "retryC").hidden, false);
  assert.match($(w, "country").options[0].textContent, /unavailable/);
});

test("logged-in home shows balance, greeting and four category tiles", async () => {
  const svc = (id, name, short, cat) => ({ id, country: "KE", name, short, field_label: "Phone number", color: "#3FA535", text_color: "#fff", badge: "X", sort: 1, category: cat, input_kind: "phone" });
  const data = { countries: C, profiles: { full_name: "Amina Wanjiru", country: "KE", currency: "KES", phone: null },
    currencies: [{ code: "KES", name: "Kenyan shilling", symbol: "KSh", decimals: 0, per_usd: 130, updated_at: "2026-11-28T00:00:00Z" }],
    settings: { value: 0.01 }, wallets: { balance_usd: 107.48 }, transactions: [],
    services: [svc("a", "Safaricom airtime", "Safaricom", "airtime"), svc("b", "Water bill", "Water", "bills"), svc("c", "Send to M-Pesa", "Send", "send"), svc("d", "Netflix", "Netflix", "online")] };
  const w = await load({ session: { user: { id: "u1", email: "amina@x.com" } }, data, rpcs: { my_limits: { tier: "Basic", daily_limit_usd: 100, spent_24h_usd: 0 } } });
  assert.equal($(w, "app").hidden, false);
  assert.equal($(w, "welcome").hidden, true);
  assert.equal($(w, "bal").textContent, "$107.48");
  assert.match($(w, "hi").textContent, /Amina/);
  assert.equal($(w, "homeTiles").querySelectorAll("button").length, 4);
});

test("a failed account load shows a clear message and a retry, never an empty shell", async () => {
  const data = { countries: C, profiles: null, currencies: [], settings: { value: 0.01 }, services: [] };
  const w = await load({ session: { user: { id: "u1", email: "amina@x.com" } }, data });
  assert.equal($(w, "bootErr").hidden, false);
  assert.match($(w, "bootMsg").textContent, /missing its profile/);
  assert.equal(w.document.querySelector("nav").hidden, true);
  assert.ok($(w, "bootRetry") && $(w, "bootOut"));
});
