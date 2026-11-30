import { getText } from "../http.js";
import { decodeEntities, normalizeName, pickText } from "../normalize.js";

function placeLinks(html) {
  return [...new Set([...html.matchAll(/href="([^"]*\/place\/[0-9a-f]{16,}\/[^"#?]+)"/gi)].map((m) => m[1]))];
}

function parsePlace(html, url) {
  const geo = html.match(/"geo"\s*:\s*\{[^}]*"latitude"\s*:\s*([-\d.]+)[^}]*"longitude"\s*:\s*([-\d.]+)/i);
  const lat = geo ? Number(geo[1]) : null;
  const lon = geo ? Number(geo[2]) : null;
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const title = html.match(/<title>([^<]*)<\/title>/i);
  const name = decodeEntities(
    (h1 ? h1[1].replace(/<[^>]+>/g, "") : title ? title[1].split("–")[0] : "").trim()
  );
  const desc = html.match(/<meta[^>]+name="description"[^>]+content="([^"]*)"/i);
  return { name, lat: Number.isFinite(lat) ? lat : null, lon: Number.isFinite(lon) ? lon : null, description: pickText(decodeEntities(desc?.[1] ?? ""), 1200) };
}

export const lostFoundationsAdapter = {
  id: "lost_foundations",
  name: "LostFoundations — Berlin",
  base_url: "https://lostfoundations.org/places/berlin",
  access: "public",
  notes:
    "Uses the public /api/hub/berlin endpoint (robots-allowed). Many entries use synthetic names, so quality is marked generated.",
  async scrape({ limit = 200, log = () => {} } = {}) {
    const rows = [];
    const seen = new Set();

    try {
      const res = await fetch("https://lostfoundations.org/api/hub/berlin", {
        headers: { "user-agent": "Mozilla/5.0 Chrome/126", accept: "application/json" },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const hub = await res.json();
      for (const p of hub.places ?? []) {
        if (rows.length >= limit) break;
        const lat = Number(p.coordinates?.lat);
        const lon = Number(p.coordinates?.lng);
        rows.push({
          source: "lost_foundations",
          source_id: p.id,
          source_url: `https://lostfoundations.org/place/${p.id}/${encodeURIComponent(String(p.title ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-"))}`,
          name: decodeEntities(p.title ?? "").trim(),
          name_norm: normalizeName(p.title ?? ""),
          lat: Number.isFinite(lat) ? lat : null,
          lon: Number.isFinite(lon) ? lon : null,
          country: "Germany",
          region: "Berlin",
          city: p.city ?? "Berlin",
          category: (p.tags ?? [])[0] ?? null,
          description: pickText(decodeEntities(p.description ?? ""), 1200),
          quality: "generated",
          access: "public",
          coord_status: Number.isFinite(lat) && Number.isFinite(lon) ? "exact" : "missing",
          raw: { hub_total: hub.total, createdAt: p.createdAt ?? null, safetyRating: p.safetyRating ?? null },
        });
        seen.add(p.id);
      }
      log(`lost_foundations: hub ${hub.places?.length ?? 0}/${hub.total ?? "?"}`);
    } catch (err) {
      log(`lost_foundations: hub failed: ${err.message}`);
    }

    let html;
    try {
      html = await getText("https://lostfoundations.org/places/berlin");
    } catch (err) {
      log(`lost_foundations: index failed: ${err.message}`);
      return rows;
    }

    for (const link of placeLinks(html)) {
      if (rows.length >= limit) break;
      const id = link.match(/\/place\/([0-9a-f]{16,})\//i)?.[1];
      if (!id || seen.has(id)) continue;
      const url = link.startsWith("http") ? link : `https://lostfoundations.org${link}`;
      try {
        const page = await getText(url);
        const parsed = parsePlace(page, url);
        if (!parsed.name) continue;
        rows.push({
          source: "lost_foundations",
          source_id: id,
          source_url: url,
          name: parsed.name,
          name_norm: normalizeName(parsed.name),
          lat: parsed.lat,
          lon: parsed.lon,
          country: "Germany",
          region: "Berlin",
          city: "Berlin",
          category: null,
          description: parsed.description,
          quality: "generated",
          access: "public",
          coord_status: parsed.lat != null && parsed.lon != null ? "exact" : "missing",
          raw: null,
        });
        seen.add(id);
      } catch (err) {
        log(`lost_foundations: place failed ${url}: ${err.message}`);
      }
    }

    log(`lost_foundations: total ${rows.length}`);
    return rows;
  },
};
