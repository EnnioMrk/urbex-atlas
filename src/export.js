import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { isSamePlace, normalizeName } from "./normalize.js";

function csvCell(v) {
  if (v == null) return "";
  const s = String(v);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function clusterPlaces(rows) {
  const clusters = [];
  const buckets = new Map();

  const bucketKey = (lat, lon) => `${Math.round(lat / 0.02)}:${Math.round(lon / 0.02)}`;

  for (const row of rows) {
    let match = null;
    if (row.lat != null && row.lon != null) {
      const bx = Math.round(row.lat / 0.02);
      const by = Math.round(row.lon / 0.02);
      for (let dx = -1; dx <= 1 && !match; dx++) {
        for (let dy = -1; dy <= 1 && !match; dy++) {
          const list = buckets.get(`${bx + dx}:${by + dy}`) ?? [];
          for (const c of list) {
            if (isSamePlace(row, c, { maxKm: 0.5, minScore: 0.8 })) {
              match = c;
              break;
            }
          }
        }
      }
    } else {
      const list = buckets.get(`n:${row.name_norm}`) ?? [];
      match = list.find((c) => c.name_norm === row.name_norm) ?? null;
    }

    if (match) {
      match.rows.push(row);
      match.n++;
      if (!match.sources.includes(row.source)) match.sources.push(row.source);
      if (match.lat == null && row.lat != null) {
        match.lat = row.lat;
        match.lon = row.lon;
        match.name = row.name;
      }
      continue;
    }

    const cluster = {
      id: clusters.length + 1,
      key: `${row.name_norm}|${row.lat?.toFixed(4) ?? "na"}|${row.lon?.toFixed(4) ?? "na"}`,
      name: row.name,
      name_norm: row.name_norm || normalizeName(row.name),
      lat: row.lat ?? null,
      lon: row.lon ?? null,
      n: 1,
      sources: [row.source],
      rows: [row],
    };
    clusters.push(cluster);
    const k = row.lat != null && row.lon != null ? bucketKey(row.lat, row.lon) : `n:${cluster.name_norm}`;
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(cluster);
  }

  return clusters;
}

export function exportAll(db, outDir) {
  mkdirSync(outDir, { recursive: true });
  const rows = db.prepare("SELECT * FROM places ORDER BY source, name").all();
  const clusters = clusterPlaces(rows);

  writeFileSync(join(outDir, "places.jsonl"), rows.map((r) => JSON.stringify(r)).join("\n") + "\n");

  const cols = [
    "id", "source", "source_id", "source_url", "name", "lat", "lon", "country", "region", "city",
    "category", "description", "place_status", "access", "premium", "quality", "coord_status", "first_seen", "last_seen",
  ];
  const csv = [cols.join(",")]
    .concat(rows.map((r) => cols.map((c) => csvCell(r[c])).join(",")))
    .join("\n") + "\n";
  writeFileSync(join(outDir, "places.csv"), csv);

  const berlinRows = rows.filter(
    (r) =>
      (r.lat != null && r.lon != null && r.lat >= 52.33 && r.lat <= 52.69 && r.lon >= 13.08 && r.lon <= 13.78) ||
      /berlin/i.test(r.city ?? "") ||
      /berlin/i.test(r.region ?? "")
  );
  writeFileSync(join(outDir, "berlin.jsonl"), berlinRows.map((r) => JSON.stringify(r)).join("\n") + "\n");
  const berlinCsv = [cols.join(",")]
    .concat(berlinRows.map((r) => cols.map((c) => csvCell(r[c])).join(",")))
    .join("\n") + "\n";
  writeFileSync(join(outDir, "berlin.csv"), berlinCsv);

  const features = rows
    .filter((r) => r.lat != null && r.lon != null)
    .map((r) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [r.lon, r.lat] },
      properties: {
        id: r.id,
        source: r.source,
        name: r.name,
        city: r.city,
        region: r.region,
        category: r.category,
        quality: r.quality,
        url: r.source_url,
      },
    }));
  writeFileSync(
    join(outDir, "places.geojson"),
    JSON.stringify({ type: "FeatureCollection", features }, null, 2)
  );

  const clusterOut = clusters.map((c) => ({
    id: c.id,
    name: c.name,
    lat: c.lat,
    lon: c.lon,
    n: c.n,
    sources: c.sources,
    members: c.rows.map((r) => ({ source: r.source, source_id: r.source_id, name: r.name, lat: r.lat, lon: r.lon, url: r.source_url })),
  }));
  writeFileSync(join(outDir, "clusters.json"), JSON.stringify(clusterOut, null, 2));

  const berlin = rows.filter(
    (r) => r.lat != null && r.lon != null && r.lat >= 52.33 && r.lat <= 52.69 && r.lon >= 13.08 && r.lon <= 13.78
  );
  const cityCounts = {};
  for (const r of rows) {
    if (!r.city) continue;
    cityCounts[r.city] = (cityCounts[r.city] ?? 0) + 1;
  }

  const summary = {
    exported_at: new Date().toISOString(),
    places: rows.length,
    with_coords: rows.filter((r) => r.lat != null && r.lon != null).length,
    berlin_bbox: berlin.length,
    berlin_total: berlinRows.length,
    berlin_by_source: Object.fromEntries(
      [...new Set(berlinRows.map((r) => r.source))].map((s) => [s, berlinRows.filter((r) => r.source === s).length])
    ),
    clusters: clusters.length,
    multi_source_clusters: clusters.filter((c) => c.sources.length > 1).length,
    by_source: Object.fromEntries(
      [...new Set(rows.map((r) => r.source))].map((s) => [s, rows.filter((r) => r.source === s).length])
    ),
    by_quality: Object.fromEntries(
      [...new Set(rows.map((r) => r.quality))].map((q) => [q, rows.filter((r) => r.quality === q).length])
    ),
    top_cities: Object.entries(cityCounts).sort((a, b) => b[1] - a[1]).slice(0, 15),
  };
  writeFileSync(join(outDir, "stats.json"), JSON.stringify(summary, null, 2));

  return { rows, clusters, summary };
}
