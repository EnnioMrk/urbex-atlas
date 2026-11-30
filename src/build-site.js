import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { openDb, stats } from "./db.js";
import { clusterPlaces } from "./export.js";

const QUALITY_RANK = { documented: 0, listed: 1, generated: 2, imported: 3 };

function inBerlin(r) {
  return (
    (r.lat != null && r.lon != null && r.lat >= 52.33 && r.lat <= 52.69 && r.lon >= 13.08 && r.lon <= 13.78) ||
    /berlin/i.test(r.city ?? "") ||
    /berlin/i.test(r.region ?? "")
  );
}

export function buildSite(dbPath = "data/urbex.sqlite", outDir = "web/data") {
  const db = openDb(dbPath);
  const rows = db.prepare("SELECT * FROM places").all().filter(inBerlin);
  const mapped = rows.filter((r) => r.lat != null && r.lon != null);

  const clusters = clusterPlaces(mapped).filter((c) => c.lat != null && c.lon != null);

  const sites = clusters.map((c, i) => {
    const members = [...c.rows].sort(
      (a, b) => (QUALITY_RANK[a.quality] ?? 9) - (QUALITY_RANK[b.quality] ?? 9)
    );
    const best = members[0];
    const sources = [...new Set(members.map((m) => m.source))];
    const quality = best.quality;
    const description =
      members
        .map((m) => m.description)
        .map((d) => (d ? d.replace(/https?:\/\/\S+/g, " ").replace(/\s+/g, " ").trim() : null))
        .find((d) => d && d.length > 20) ?? null;
    const url = best.source_url ?? members.map((m) => m.source_url).find(Boolean) ?? null;
    const category = members.map((m) => m.category).find(Boolean) ?? null;
    return {
      id: i + 1,
      frame: `B-${String(i + 1).padStart(3, "0")}`,
      name: best.name,
      lat: Number(c.lat.toFixed(6)),
      lon: Number(c.lon.toFixed(6)),
      sources,
      quality,
      category,
      city: best.city ?? "Berlin",
      description: description ? description.slice(0, 420) : null,
      url,
      records: members.length,
      n: c.n,
    };
  });

  sites.sort((a, b) => {
    const q = (QUALITY_RANK[a.quality] ?? 9) - (QUALITY_RANK[b.quality] ?? 9);
    if (q !== 0) return q;
    return a.name.localeCompare(b.name, "de");
  });
  sites.forEach((s, i) => {
    s.frame = `B-${String(i + 1).padStart(3, "0")}`;
    s.id = i + 1;
  });

  const bySource = {};
  for (const r of rows) bySource[r.source] = (bySource[r.source] ?? 0) + 1;
  const byQuality = {};
  for (const s of sites) byQuality[s.quality] = (byQuality[s.quality] ?? 0) + 1;

  const payload = {
    generated_at: new Date().toISOString(),
    center: [13.405, 52.52],
    zoom: 10.6,
    counts: {
      records: rows.length,
      mapped_records: mapped.length,
      sites: sites.length,
      missing_coords: rows.length - mapped.length,
      by_source: bySource,
      by_quality: byQuality,
    },
    sites,
  };

  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "site.json"), JSON.stringify(payload));
  writeFileSync(join(outDir, "stats.json"), JSON.stringify(stats(db), null, 2));
  console.log(
    `site: ${sites.length} sites from ${rows.length} Berlin records (${mapped.length} mapped, ${rows.length - mapped.length} without coords)`
  );
  return payload;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  buildSite(process.argv[2] ?? "data/urbex.sqlite", process.argv[3] ?? "web/data");
}
