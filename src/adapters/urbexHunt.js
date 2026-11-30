import { getText } from "../http.js";
import { decodeEntities, normalizeName, pickText } from "../normalize.js";

const SITE = "https://urbexhunt.com";
const PAGE = `${SITE}/en/lost-places/map`;

function placeLinks(html) {
  return [...new Set([...html.matchAll(/href="([^"]*\/place\/[0-9a-f-]{20,})"/gi)].map((m) => m[1]))];
}

function jsonLdNodes(html) {
  const out = [];
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(m[1].trim());
      if (Array.isArray(data)) out.push(...data);
      else if (data["@graph"]) out.push(...data["@graph"]);
      else out.push(data);
    } catch {
      // ignore
    }
  }
  return out;
}

function parsePlacePage(html, url) {
  const nodes = jsonLdNodes(html);
  const placeNode = nodes.find((n) => n?.geo) ?? null;
  const geo = placeNode?.geo ?? null;
  const lat = Number(geo?.latitude);
  const lon = Number(geo?.longitude);
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const name = decodeEntities((placeNode?.name ?? (h1 ? h1[1].replace(/<[^>]+>/g, "") : "")).trim());
  const addr = placeNode?.address ?? {};
  const desc = placeNode?.description ?? null;
  return {
    name,
    lat: Number.isFinite(lat) ? lat : null,
    lon: Number.isFinite(lon) ? lon : null,
    city: addr.addressLocality ?? null,
    region: addr.addressRegion ?? null,
    country: addr.addressCountry ?? "Germany",
    description: pickText(decodeEntities(desc ?? ""), 1200),
    source_url: url,
  };
}

async function discoverSupabase() {
  const html = await getText(PAGE);
  const srcs = [...new Set([...html.matchAll(/<script[^>]+src="([^"]+\.js[^"]*)"/g)].map((m) => m[1]))]
    .map((s) => (s.startsWith("http") ? s : SITE + s));
  for (const src of srcs) {
    try {
      const js = await getText(src, { retries: 1 });
      const url = js.match(/https:\/\/([a-z0-9]+)\.supabase\.co/i)?.[0];
      const key = js.match(/eyJ[A-Za-z0-9_\-]{20,}\.[A-Za-z0-9_\-]{20,}\.[A-Za-z0-9_\-]{10,}/)?.[0];
      if (url && key) return { url, key };
    } catch {
      // try next chunk
    }
  }
  return null;
}

async function supabaseGet(base, key, path) {
  const res = await fetch(`${base}/rest/v1/${path}`, {
    headers: { apikey: key, authorization: `Bearer ${key}` },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${text.slice(0, 200)}`);
  return JSON.parse(text);
}

export const urbexHuntAdapter = {
  id: "urbex_hunt",
  name: "UrbexHunt — Germany",
  base_url: `${SITE}/en/lost-places-in/germany`,
  access: "public",
  notes:
    "Uses the site's public Supabase anon endpoint (same data the map loads). Germany filter: 10,970 rows.",
  async scrape({ limit = Infinity, log = () => {} } = {}) {
    const sb = await discoverSupabase();
    if (sb) {
      log(`urbex_hunt: Supabase ${sb.url}`);
      const cats = await supabaseGet(sb.url, sb.key, "categories?select=id,name&limit=500").catch(() => []);
      const catMap = new Map(cats.map((c) => [c.id, c.name]));

      const rows = [];
      const pageSize = 1000;
      let offset = 0;
      while (rows.length < limit) {
        const take = Math.min(pageSize, limit - rows.length);
        const q = [
          "lost_places?select=id,name,description,country,city,address,longitude,latitude,category_id,status,visible,is_verified,metadata,published_at,updated_at",
          "country=eq.Germany",
          "visible=eq.true",
          "order=id.asc",
          `limit=${take}`,
          `offset=${offset}`,
        ].join("&");
        const batch = await supabaseGet(sb.url, sb.key, q);
        if (!batch.length) break;
        for (const p of batch) {
          const lat = Number(p.latitude);
          const lon = Number(p.longitude);
          rows.push({
            source: "urbex_hunt",
            source_id: p.id,
            source_url: `${SITE}/en/lost-places-in/germany/place/${p.id}`,
            name: decodeEntities(p.name ?? "").trim(),
            name_norm: normalizeName(p.name ?? ""),
            lat: Number.isFinite(lat) ? lat : null,
            lon: Number.isFinite(lon) ? lon : null,
            country: p.country ?? "Germany",
            region: p.metadata?.geocode?.state ?? null,
            city: p.city ?? p.metadata?.geocode?.city ?? null,
            category: p.category_id ? catMap.get(p.category_id) ?? null : null,
            description: pickText(decodeEntities(p.description ?? ""), 1200),
            place_status: p.status ?? null,
            quality: p.is_verified ? "documented" : "listed",
            access: "public",
            coord_status: Number.isFinite(lat) && Number.isFinite(lon) ? "exact" : "missing",
            raw: { supabase: true, created_at: p.published_at ?? null, updated_at: p.updated_at ?? null, address: p.address ?? null },
          });
          if (rows.length >= limit) break;
        }
        log(`urbex_hunt: supabase offset ${offset}, +${batch.length}, total ${rows.length}`);
        if (batch.length < take) break;
        offset += batch.length;
      }
      return rows;
    }

    log("urbex_hunt: Supabase discovery failed; falling back to HTML list");
    const seen = new Set();
    const links = [];
    for (let page = 1; page <= 700 && links.length < limit; page++) {
      const url = page === 1 ? `${SITE}/en/lost-places-in/germany` : `${SITE}/en/lost-places-in/germany?page=${page}`;
      let html;
      try {
        html = await getText(url);
      } catch (err) {
        log(`urbex_hunt: stop at page ${page}: ${err.message}`);
        break;
      }
      const found = placeLinks(html);
      let added = 0;
      for (const link of found) {
        const abs = link.startsWith("http") ? link : `${SITE}${link}`;
        if (seen.has(abs)) continue;
        seen.add(abs);
        links.push(abs);
        added++;
        if (links.length >= limit) break;
      }
      log(`urbex_hunt: page ${page}, +${added}, queued ${links.length}`);
      if (added === 0) break;
    }

    const rows = [];
    for (const url of links) {
      try {
        const html = await getText(url);
        const parsed = parsePlacePage(html, url);
        if (!parsed.name) continue;
        const uuid = url.match(/place\/([0-9a-f-]{20,})/i)?.[1] ?? url;
        rows.push({
          source: "urbex_hunt",
          source_id: uuid,
          source_url: url,
          name: parsed.name,
          name_norm: normalizeName(parsed.name),
          lat: parsed.lat,
          lon: parsed.lon,
          country: parsed.country,
          region: parsed.region,
          city: parsed.city,
          category: null,
          description: parsed.description,
          quality: "listed",
          access: "public",
          coord_status: parsed.lat != null && parsed.lon != null ? "exact" : "missing",
          raw: null,
        });
      } catch (err) {
        log(`urbex_hunt: place failed ${url}: ${err.message}`);
      }
    }
    return rows;
  },
};
