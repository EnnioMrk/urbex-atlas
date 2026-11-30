import { jaccard, normalizeName, distanceKm } from "./normalize.js";

const GENERIC = /^(abandoned\b|haus$|gebaude$|\d+$)/i;

export function resolveMissingCoords(db, { minScore = 0.9, margin = 0.04 } = {}) {
  const missing = db.prepare(`
    SELECT * FROM places
    WHERE source = 'urbex_buddies' AND (lat IS NULL OR lon IS NULL)
  `).all();

  const candidates = db.prepare(`
    SELECT * FROM places
    WHERE lat IS NOT NULL AND lon IS NOT NULL AND source <> 'urbex_buddies'
  `).all();

  const byToken = new Map();
  for (const c of candidates) {
    const tokens = normalizeName(c.name).split(" ").filter((t) => t.length > 2);
    for (const t of tokens.slice(0, 3)) {
      if (!byToken.has(t)) byToken.set(t, []);
      byToken.get(t).push(c);
    }
  }

  const update = db.prepare(`
    UPDATE places SET lat = ?, lon = ?, coord_status = 'matched', raw = ?
    WHERE id = ?
  `);

  let matched = 0;
  let ambiguous = 0;
  let skipped = 0;
  const examples = [];

  db.exec("BEGIN");
  try {
    for (const row of missing) {
      if (!row.name_norm || GENERIC.test(row.name) || row.name.length < 4) {
        skipped++;
        continue;
      }
      const tokens = row.name_norm.split(" ").filter((t) => t.length > 2);
      const pool = new Map();
      for (const t of tokens.slice(0, 3)) {
        for (const c of byToken.get(t) ?? []) pool.set(c.id, c);
      }
      if (!pool.size) {
        skipped++;
        continue;
      }

      const scored = [];
      for (const c of pool.values()) {
        const exact = c.name_norm === row.name_norm ? 1 : 0;
        const score = Math.max(exact, jaccard(row.name, c.name));
        if (score >= minScore) scored.push({ c, score });
      }
      scored.sort((a, b) => b.score - a.score);
      if (!scored.length) {
        skipped++;
        continue;
      }
      if (scored.length > 1 && scored[0].score - scored[1].score < margin) {
        ambiguous++;
        continue;
      }

      const best = scored[0];
      const raw = row.raw ? JSON.parse(row.raw) : {};
      raw.resolved = {
        from: best.c.source,
        source_id: best.c.source_id,
        name: best.c.name,
        score: Number(best.score.toFixed(3)),
        distance_km: Number(distanceKm(row, best.c).toFixed(3)),
        at: new Date().toISOString(),
      };
      update.run(best.c.lat, best.c.lon, JSON.stringify(raw), row.id);
      matched++;
      if (examples.length < 8) examples.push({ name: row.name, to: best.c.name, source: best.c.source, score: best.score });
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return { missing: missing.length, matched, ambiguous, skipped, examples };
}
