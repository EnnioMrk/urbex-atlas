import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { adapters, blockedSources } from "./adapters/index.js";
import { upsertSource, upsertPlaces, sourceCount } from "./db.js";

export function makeLogger(logPath) {
  mkdirSync(dirname(logPath), { recursive: true });
  return (msg) => {
    const line = `[${new Date().toISOString()}] ${msg}`;
    console.log(line);
    appendFileSync(logPath, line + "\n");
  };
}

function startRun(db, source) {
  const info = db.prepare(`
    INSERT INTO run_log (source, started_at, status, fetched, inserted, updated)
    VALUES (?, ?, 'running', 0, 0, 0)
  `).run(source, new Date().toISOString());
  return Number(info.lastInsertRowid);
}

function endRun(db, id, patch) {
  db.prepare(`
    UPDATE run_log SET ended_at = ?, status = ?, fetched = ?, inserted = ?, updated = ?, error = ?
    WHERE id = ?
  `).run(
    new Date().toISOString(),
    patch.status,
    patch.fetched ?? 0,
    patch.inserted ?? 0,
    patch.updated ?? 0,
    patch.error ?? null,
    id
  );
}

export async function scrape({ db, logPath, sourceId = null, limit = null, includeBlocked = true }) {
  const log = makeLogger(logPath);
  const selected = sourceId ? adapters.filter((a) => a.id === sourceId) : adapters;
  if (sourceId && !selected.length) throw new Error(`Unknown source: ${sourceId}`);

  for (const adapter of selected) {
    log(`START ${adapter.id}`);
    upsertSource(db, { ...adapter, status: "running" });
    const runId = startRun(db, adapter.id);
    try {
      const rows = await adapter.scrape({ limit: limit ?? undefined, log });
      const { inserted, updated } = upsertPlaces(db, rows);
      const count = sourceCount(db, adapter.id);
      upsertSource(db, { ...adapter, status: "ok", last_run: new Date().toISOString(), count });
      endRun(db, runId, { status: "ok", fetched: rows.length, inserted, updated });
      log(`DONE ${adapter.id}: fetched=${rows.length} inserted=${inserted} updated=${updated} total=${count}`);
    } catch (err) {
      const count = sourceCount(db, adapter.id);
      upsertSource(db, { ...adapter, status: "error", last_run: new Date().toISOString(), count });
      endRun(db, runId, { status: "error", error: String(err?.stack ?? err) });
      log(`ERROR ${adapter.id}: ${err?.message ?? err}`);
    }
  }

  if (!sourceId && includeBlocked) {
    for (const src of blockedSources) {
      upsertSource(db, { ...src, status: "blocked", last_run: new Date().toISOString(), count: sourceCount(db, src.id) });
      log(`BLOCKED ${src.id}: ${src.access} — ${src.notes}`);
    }
  }
}
