import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

export const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS sources (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  base_url    TEXT,
  access      TEXT NOT NULL DEFAULT 'public',
  notes       TEXT,
  status      TEXT NOT NULL DEFAULT 'idle',
  last_run    TEXT,
  count       INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS places (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  source       TEXT NOT NULL,
  source_id    TEXT NOT NULL,
  source_url   TEXT,
  name         TEXT NOT NULL,
  name_norm    TEXT NOT NULL,
  lat          REAL,
  lon          REAL,
  country      TEXT,
  region       TEXT,
  city         TEXT,
  category     TEXT,
  description  TEXT,
  place_status TEXT,
  access       TEXT,
  premium      INTEGER NOT NULL DEFAULT 0,
  quality      TEXT NOT NULL DEFAULT 'listed',
  coord_status TEXT NOT NULL DEFAULT 'missing',
  first_seen   TEXT NOT NULL,
  last_seen    TEXT NOT NULL,
  raw          TEXT,
  UNIQUE (source, source_id)
);

CREATE INDEX IF NOT EXISTS idx_places_source ON places(source);
CREATE INDEX IF NOT EXISTS idx_places_norm ON places(name_norm);
CREATE INDEX IF NOT EXISTS idx_places_coord ON places(lat, lon);
CREATE INDEX IF NOT EXISTS idx_places_city ON places(city);

CREATE TABLE IF NOT EXISTS clusters (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  key       TEXT UNIQUE NOT NULL,
  name      TEXT,
  name_norm TEXT,
  lat       REAL,
  lon       REAL,
  n         INTEGER NOT NULL DEFAULT 0,
  sources   TEXT
);

CREATE TABLE IF NOT EXISTS cluster_members (
  cluster_id INTEGER NOT NULL REFERENCES clusters(id) ON DELETE CASCADE,
  place_id   INTEGER NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  score      REAL NOT NULL DEFAULT 1.0,
  PRIMARY KEY (cluster_id, place_id)
);

CREATE TABLE IF NOT EXISTS run_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  source     TEXT NOT NULL,
  started_at TEXT NOT NULL,
  ended_at   TEXT,
  status     TEXT,
  fetched    INTEGER NOT NULL DEFAULT 0,
  inserted   INTEGER NOT NULL DEFAULT 0,
  updated    INTEGER NOT NULL DEFAULT 0,
  error      TEXT
);
`;

export function openDb(path) {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(SCHEMA);
  return db;
}

export function upsertSource(db, source) {
  db.prepare(`
    INSERT INTO sources (id, name, base_url, access, notes, status, last_run, count)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      base_url = excluded.base_url,
      access = excluded.access,
      notes = excluded.notes,
      status = excluded.status,
      last_run = excluded.last_run,
      count = excluded.count
  `).run(
    source.id,
    source.name,
    source.base_url ?? null,
    source.access ?? "public",
    source.notes ?? null,
    source.status ?? "idle",
    source.last_run ?? null,
    source.count ?? 0
  );
}

const insertPlace = (db) => db.prepare(`
  INSERT INTO places (
    source, source_id, source_url, name, name_norm, lat, lon,
    country, region, city, category, description, place_status, access,
    premium, quality, coord_status, first_seen, last_seen, raw
  ) VALUES (
    ?, ?, ?, ?, ?, ?, ?,
    ?, ?, ?, ?, ?, ?, ?,
    ?, ?, ?, ?, ?, ?
  )
  ON CONFLICT(source, source_id) DO UPDATE SET
    source_url = excluded.source_url,
    name = excluded.name,
    name_norm = excluded.name_norm,
    lat = COALESCE(excluded.lat, places.lat),
    lon = COALESCE(excluded.lon, places.lon),
    country = COALESCE(excluded.country, places.country),
    region = COALESCE(excluded.region, places.region),
    city = COALESCE(excluded.city, places.city),
    category = COALESCE(excluded.category, places.category),
    description = excluded.description,
    place_status = COALESCE(excluded.place_status, places.place_status),
    access = COALESCE(excluded.access, places.access),
    premium = excluded.premium,
    quality = excluded.quality,
    coord_status = excluded.coord_status,
    last_seen = excluded.last_seen,
    raw = excluded.raw
`);

export function upsertPlaces(db, places) {
  const stmt = insertPlace(db);
  let inserted = 0;
  let updated = 0;
  db.exec("BEGIN");
  try {
    for (const p of places) {
      const before = db.prepare("SELECT id FROM places WHERE source = ? AND source_id = ?").get(p.source, p.source_id);
      stmt.run(
        p.source,
        p.source_id,
        p.source_url ?? null,
        p.name,
        p.name_norm,
        p.lat ?? null,
        p.lon ?? null,
        p.country ?? null,
        p.region ?? null,
        p.city ?? null,
        p.category ?? null,
        p.description ?? null,
        p.place_status ?? null,
        p.access ?? null,
        p.premium ? 1 : 0,
        p.quality ?? "listed",
        p.coord_status ?? (Number.isFinite(p.lat) && Number.isFinite(p.lon) ? "exact" : "missing"),
        p.first_seen ?? new Date().toISOString(),
        p.last_seen ?? new Date().toISOString(),
        p.raw ? JSON.stringify(p.raw) : null
      );
      if (before) updated++;
      else inserted++;
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return { inserted, updated };
}

export function sourceCount(db, source) {
  return db.prepare("SELECT COUNT(*) AS n FROM places WHERE source = ?").get(source).n;
}

export function allSources(db) {
  return db.prepare("SELECT * FROM sources ORDER BY id").all();
}

export function stats(db) {
  const total = db.prepare("SELECT COUNT(*) AS n FROM places").get().n;
  const withCoords = db.prepare("SELECT COUNT(*) AS n FROM places WHERE lat IS NOT NULL AND lon IS NOT NULL").get().n;
  const bySource = db.prepare(`
    SELECT source, COUNT(*) AS n,
           SUM(CASE WHEN lat IS NOT NULL AND lon IS NOT NULL THEN 1 ELSE 0 END) AS with_coords,
           SUM(CASE WHEN quality = 'generated' THEN 1 ELSE 0 END) AS generated
    FROM places GROUP BY source ORDER BY n DESC
  `).all();
  const byQuality = db.prepare("SELECT quality, COUNT(*) AS n FROM places GROUP BY quality ORDER BY n DESC").all();
  return { total, withCoords, bySource, byQuality };
}
