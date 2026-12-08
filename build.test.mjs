// Tests the single-file build: it must be self-contained and must run on its own.
import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { build } from "../../scripts/build.mjs";

const html = build();
const C = [{ code: "KE", name: "Kenya", currency: "KES", dial: "+254" }, { code: "UG", name: "Uganda", currency: "UGX", dial: "+256" }];
const stub = (DATA, session, rpcs) => () => {
  const q = t => { const o = { one: false, select: () => o, order: () => o, eq: () => o, limit: () => o, or: () => o,
    maybeSingle: () => { o.one = true; return o; },
    then: (res, rej) => Promise.resolve({ data: DATA[t] ?? (o.one ? null : []), error: null }).then(res, rej) }; return o; };
  const ok = async () => ({ data: {}, error: null });
  return { from: q, rpc: n => Promise.resolve({ data: rpcs?.[n] ?? null, error: null }),
    auth: { getSession: async () => ({ data: { session } }), onAuthStateChange: () => ({ data: { subscription: {} } }),
      signUp: ok, signInWithPassword: ok, resetPasswordForEmail: ok, updateUser: ok, signOut: ok } };
};
const open = ({ session = null, data = {}, rpcs = {}, tz = "Africa/Kampala" } = {}) => new Promise(res => {
  const dom = new JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "https://example.test/IMARA/",
    beforeParse(w) {
      w.supabase = { createClient: stub(data, session, rpcs) };
      Object.defineProperty(w, "crypto", { value: { randomUUID: () => "00000000-0000-4000-8000-000000000000" }, configurable: true });
      w.Intl.DateTimeFormat = function () { return { resolvedOptions: () => ({ timeZone: tz }) }; };
    } });
  setTimeout(() => res(dom.window), 150);
});
const $ = (w, id) => w.document.getElementById(id);

test("the built file needs no other files", () => {
  assert.doesNotMatch(html, /(?:src|href)="(?:js|css)\//);
  assert.doesNotMatch(html, /type="module"/);
  assert.match(html, /<style>/);
  assert.match(html, /supabase-js@2\.45\.4/);
  assert.match(html, /Version 0\.5\.\d/);
});
test("the built file starts on its own: welcome screen and country guess", async () => {
  const w = await open({ data: { countries: C } });
  assert.equal($(w, "welcome").hidden, false);
  assert.equal($(w, "country").value, "UG");
});
test("the built file loads a logged-in account", async () => {
  const svc = (id, cat) => ({ id, country: "KE", name: id, short: id, field_label: "Phone number", color: "#3FA535", text_color: "#fff", badge: "X", sort: 1, category: cat, input_kind: "phone" });
  const data = { countries: C, profiles: { full_name: "Amina Wanjiru", country: "KE", currency: "KES", phone: null },
    currencies: [{ code: "KES", name: "Kenyan shilling", symbol: "KSh", decimals: 0, per_usd: 130, updated_at: "2026-11-28T00:00:00Z" }],
    settings: { value: 0.01 }, wallets: { balance_usd: 107.48 }, transactions: [],
    services: [svc("a", "airtime"), svc("b", "bills"), svc("c", "send"), svc("d", "online")] };
  const w = await open({ session: { user: { id: "u1", email: "a@x.com" } }, data, rpcs: { my_limits: { tier: "Basic", daily_limit_usd: 100, spent_24h_usd: 0 } } });
  assert.equal($(w, "bal").textContent, "$107.48");
  assert.equal($(w, "homeTiles").querySelectorAll("button").length, 4);
});
test("terms and privacy are inside the same file", async () => {
  const w = await open({ data: { countries: C } });
  assert.match($(w, "legalDlg").textContent, /Not legal advice/);
});
