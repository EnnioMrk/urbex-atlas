import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { normalizeName } from "./normalize.js";

const GENERIC = /^(abandoned\b|haus$|gebaude$|\d+$)/i;

function loadCache(path) {
  if (!existsSync(path)) return {};
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return {};
  }
}

function saveCache(path, cache) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(cache, null, 2));
}

async function nominatim(query) {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  url.searchParams.set("countrycodes", "de");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("q", query);

  const res = await fetch(url, {
    headers: {
      "user-agent": "urbex-atlas/0.1 (personal research database; contact: local)",
      accept: "application/json",
      "accept-language": "de,en",
    },
  });
  if (!res.ok) throw new Error(`Nominatim ${res.status}`);
  const rows = await res.json();
  if (!rows.length) return null;
  const r = rows[0];
  return {
    lat: Number(r.lat),
    lon: Number(r.lon),
    display_name: r.display_name,
    type: r.type,
    importance: r.importance,
  };
}

export async function geocodeMissing(db, { limit = 40, cachePath = "data/geocode-cache.json", log = console.log } = {}) {
  const rows = db.prepare(`
    SELECT * FROM places
    WHERE source = 'urbex_buddies' AND (lat IS NULL OR lon IS NULL)
    ORDER BY name
  `).all();

  const cache = loadCache(cachePath);
  const update = db.prepare(`
    UPDATE places SET lat = ?, lon = ?, coord_status = 'approx', raw = ?
    WHERE id = ?
  `);

  let done = 0;
  let hit = 0;
  let miss = 0;
  let cached = 0;

  for (const row of rows) {
    if (done >= limit) break;
    if (!row.name_norm || GENERIC.test(row.name) || row.name.length < 4) continue;
    const clean = row.name.replace(/^abandoned\s+/i, "").replace(/\s*\([^)]*\)\s*/g, "").trim();
    if (clean.length < 4 || /^\d+$/.test(clean)) continue;
    const key = `${normalizeName(clean)}|berlin`;
    let result = cache[key];

    if (result === undefined) {
      try {
        result = await nominatim(`${clean}, Berlin, Germany`);
      } catch (err) {
        log(`geocode: ${row.name} failed: ${err.message}`);
        await delay(1500);
        continue;
      }
      cache[key] = result;
      saveCache(cachePath, cache);
      await delay(1150);
    } else {
      cached++;
    }

    if (!result) {
      miss++;
      done++;
      continue;
    }

    const raw = row.raw ? JSON.parse(row.raw) : {};
    raw.geocode = {
      provider: "nominatim",
      query: `${clean}, Berlin, Germany`,
      display_name: result.display_name,
      type: result.type,
      at: new Date().toISOString(),
    };
    update.run(result.lat, result.lon, JSON.stringify(raw), row.id);
    hit++;
    done++;
    if (done % 10 === 0) log(`geocode: ${done}/${limit} (${row.name})`);
  }

  return { candidates: rows.length, attempted: done, hit, miss, cached };
}
