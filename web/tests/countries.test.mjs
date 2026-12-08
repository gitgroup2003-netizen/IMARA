import test from "node:test";
import assert from "node:assert/strict";
import { detectCountry, dialMatch, phoneHint, countryLabel } from "../js/countries.js";

const C = [{ code: "KE", name: "Kenya", dial: "+254" }, { code: "UG", name: "Uganda", dial: "+256" }];

test("country is guessed from the time zone only when it is offered", () => {
  assert.equal(detectCountry("Africa/Kampala", C), "UG");
  assert.equal(detectCountry("Africa/Nairobi", C), "KE");
  assert.equal(detectCountry("Africa/Lagos", C), "");      // known zone, country not offered
  assert.equal(detectCountry("Europe/Paris", C), "");      // unknown zone: never guess
});
test("phone prefix identifies the country, with + or 00", () => {
  assert.equal(dialMatch("+254 712 345 678", C).code, "KE");
  assert.equal(dialMatch("00256771234567", C).code, "UG");
  assert.equal(dialMatch("0771234567", C), null);          // local format: no judgement
  assert.equal(dialMatch("", C), null);
});
test("a hint appears only when the number contradicts the selection", () => {
  assert.equal(phoneHint("+254712345678", "UG", C).code, "KE");
  assert.equal(phoneHint("+256771234567", "UG", C), null);
  assert.equal(phoneHint("+256771234567", "", C).code, "UG");
});
test("country label shows the dial code", () => { assert.equal(countryLabel(C[0]), "Kenya (+254)"); });
