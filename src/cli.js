#!/usr/bin/env node
import { resolve } from "node:path";
import { openDb, stats, allSources, upsertSource, sourceCount } from "./db.js";
import { scrape } from "./run.js";
import { exportAll } from "./export.js";
import { blockedSources } from "./adapters/index.js";
import { resolveMissingCoords } from "./resolve.js";
import { geocodeMissing } from "./geocode.js";

function arg(name, fallback = null) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}

const cmd = process.argv[2] ?? "help";
const dbPath = resolve(arg("db", "data/urbex.sqlite"));
const outDir = resolve(arg("out", "exports"));
const logPath = resolve(arg("log", `logs/run-${new Date().toISOString().slice(0, 10)}.log`));

const db = openDb(dbPath);

if (cmd === "scrape") {
  const source = arg("source");
  const limitRaw = arg("limit");
  const limit = limitRaw ? Number(limitRaw) : null;
  if (limitRaw && (!Number.isFinite(limit) || limit <= 0)) throw new Error("--limit must be a positive number");
  await scrape({ db, logPath, sourceId: source, limit });
} else if (cmd === "export") {
  const { summary } = exportAll(db, outDir);
  console.log(JSON.stringify(summary, null, 2));
} else if (cmd === "stats") {
  console.log(JSON.stringify(stats(db), null, 2));
} else if (cmd === "sources") {
  console.log(JSON.stringify(allSources(db), null, 2));
} else if (cmd === "blocked") {
  for (const src of blockedSources) {
    upsertSource(db, { ...src, status: "blocked", last_run: new Date().toISOString(), count: sourceCount(db, src.id) });
  }
  console.log(JSON.stringify(allSources(db).filter((s) => s.status === "blocked"), null, 2));
} else if (cmd === "resolve") {
  const result = resolveMissingCoords(db);
  console.log(JSON.stringify(result, null, 2));
} else if (cmd === "geocode") {
  const limitRaw = arg("limit", "40");
  const limit = Number(limitRaw);
  const result = await geocodeMissing(db, { limit });
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log(`urbex-atlas

Usage:
  node src/cli.js scrape [--source=<id>] [--limit=<n>] [--db=<path>]
  node src/cli.js resolve [--db=<path>]
  node src/cli.js geocode [--limit=<n>] [--db=<path>]
  node src/cli.js export [--out=<dir>] [--db=<path>]
  node src/cli.js stats [--db=<path>]
  node src/cli.js sources [--db=<path>]

Sources:
  abandoned_berlin, digital_cosmonaut, urbex_buddies, urbex_hunt, lost_foundations
`);
}
