// Pure helpers for the country picker (no DOM), unit tested in Node.
const TZ = {
  "Africa/Kampala": "UG", "Africa/Nairobi": "KE", "Africa/Dar_es_Salaam": "TZ",
  "Africa/Kigali": "RW", "Africa/Lagos": "NG", "Africa/Accra": "GH"
};
// Best-effort guess from the device time zone. Returns "" when unsure or the country is not offered.
export const detectCountry = (tz, countries) => {
  const code = TZ[tz];
  return countries.some(c => c.code === code) ? code : "";
};
// Which country does a typed phone number belong to? Only judges numbers that start with + or 00.
export const dialMatch = (phone, countries) => {
  const p = String(phone || "").replace(/[\s()-]/g, "").replace(/^00/, "+");
  if (!p.startsWith("+")) return null;
  return [...countries].sort((a, b) => b.dial.length - a.dial.length).find(c => p.startsWith(c.dial)) || null;
};
// A country the number points to, but only when it differs from the one selected.
export const phoneHint = (phone, selected, countries) => {
  const m = dialMatch(phone, countries);
  return m && m.code !== selected ? m : null;
};
export const countryLabel = c => `${c.name} (${c.dial})`;
