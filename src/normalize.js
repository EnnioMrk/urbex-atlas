const UMLAUTS = { ä: "ae", ö: "oe", ü: "ue", ß: "ss", é: "e", è: "e", ê: "e", á: "a", à: "a", â: "a", ç: "c", ñ: "n", ó: "o", ô: "o", í: "i", ì: "i", ú: "u", ù: "u", ł: "l", ś: "s", ż: "z", ź: "z", ą: "a", ę: "e" };

export function normalizeName(input = "") {
  let s = String(input).toLowerCase().trim();
  s = s.replace(/[äöüßéèêáàâçñóôíìúùłśżźąę]/g, (c) => UMLAUTS[c] ?? c);
  s = s.replace(/&amp;/g, "&");
  s = s.replace(/[’'`´]/g, "");
  s = s.replace(/\b(der|die|das|the|a|an|of|am|an der|e\.v\.)\b/g, " ");
  s = s.replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
  return s;
}

export function slugify(input = "") {
  return normalizeName(input).replace(/\s+/g, "-").slice(0, 80) || "place";
}

export function stableId(...parts) {
  const base = parts.filter((x) => x != null && x !== "").join("-");
  return slugify(base);
}

export function roundCoord(n, digits = 4) {
  if (!Number.isFinite(n)) return null;
  return Number(n.toFixed(digits));
}

export function distanceKm(a, b) {
  if (!a || !b) return Infinity;
  if (![a.lat, a.lon, b.lat, b.lon].every(Number.isFinite)) return Infinity;
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function tokenSet(name = "") {
  return new Set(normalizeName(name).split(" ").filter((t) => t.length > 1));
}

export function jaccard(a, b) {
  const A = typeof a === "string" ? tokenSet(a) : a;
  const B = typeof b === "string" ? tokenSet(b) : b;
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / (A.size + B.size - inter);
}

export function isSamePlace(a, b, { maxKm = 0.35, minScore = 0.82 } = {}) {
  if (a.name_norm && b.name_norm && a.name_norm === b.name_norm) {
    if (a.lat == null || b.lat == null) return true;
    return distanceKm(a, b) <= maxKm;
  }
  if (a.lat == null || b.lat == null) return false;
  if (distanceKm(a, b) > maxKm) return false;
  return jaccard(a.name, b.name) >= minScore;
}

export function pickText(value, max = 2000) {
  if (value == null) return null;
  const s = String(value).replace(/\s+/g, " ").trim();
  return s ? s.slice(0, max) : null;
}

export function decodeEntities(s = "") {
  return String(s)
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}
