# urbex-atlas

Headless scraper and shared database for urban-exploration places in Berlin and Germany.

It collects public place data from several sites, normalizes it into one schema, and exports JSONL, CSV and GeoJSON.

## Results (30 Nov 2026)

| Source | Rows | Coordinates | Notes |
|---|---:|---:|---|
| urbex_hunt | 10,970 | 10,970 | Germany; public Supabase endpoint |
| urbex_buddies | 613 | 135 | Berlin public list; 135 coordinates resolved or geocoded |
| digital_cosmonaut | 116 | 116 | KML feed |
| abandoned_berlin | 110 | 110 | KML feed |
| lost_foundations | 100 | 100 | Berlin hub; entries marked `generated` |
| **Total** | **11,909** | **11,431** | 631 in the Berlin bbox; 568 map frames |

Blocked, not scraped: Urbexology (Pro), Lostplace Map (membership), Lostplace Club (login), Decay Nation (app), UrbexVault (paid).

## Commands

```bash
# scrape one source
node src/cli.js scrape --source=abandoned_berlin
node src/cli.js scrape --source=urbex_buddies
node src/cli.js scrape --source=urbex_hunt --limit=1000

# scrape all public sources
node src/cli.js scrape

# resolve missing coordinates from other sources, then geocode the rest
node src/cli.js resolve
node src/cli.js geocode --limit=80

# record blocked sources
node src/cli.js blocked

# inspect
node src/cli.js stats
node src/cli.js sources

# export
node src/cli.js export

# rebuild the website data
node src/build-site.js
```

Live site: https://urbex.ennio.vip

The site is a read-only static build in `web/`. It uses MapLibre GL, local fonts and a compact `web/data/site.json`. Each frame has a shareable address, `?f=<frame>`. `Dockerfile` and `deploy/nginx.conf` serve it on Dokploy.

Outputs go to `exports/`:

- `places.jsonl` — one row per source record
- `places.csv` — flat table
- `places.geojson` — points with coordinates
- `clusters.json` — merged places, with members
- `berlin.jsonl`, `berlin.csv` — Berlin subset
- `stats.json` — counts

Database: `data/urbex.sqlite` (SQLite, WAL).

## Schema

`places` keeps one row per source record. The same physical place can appear once per source.

```text
source, source_id, source_url, name, name_norm,
lat, lon, country, region, city, category, description,
place_status, access, premium, quality, coord_status,
first_seen, last_seen, raw
```

`quality` values:

- `documented` — curated source with a story or verified flag
- `listed` — public listing
- `imported` — bulk import with no name (for example `Abandoned Building`)
- `generated` — automated or synthetic entry

`coord_status`: `exact`, `approx`, `missing`.

`clusters` and `cluster_members` merge records within 500 m when the name similarity is high, or when the normalized name is identical.

## Source adapters

- `src/adapters/kml.js` — Google My Maps KML feeds
- `src/adapters/urbexBuddies.js` — paginated HTML + JSON-LD
- `src/adapters/urbexHunt.js` — Supabase REST with HTML fallback
- `src/adapters/lostFoundations.js` — `/api/hub/berlin` + HTML fallback
- `src/adapters/blocked.js` — sources that need login, payment or an app

## Rules

- Public data only. No login, paywall or access-control bypass.
- Respect `robots.txt` and rate limits.
- Keep the source URL on every row.
- Do not publish exact coordinates for sensitive sites without checking the source.

## Requirements

Node.js 22 or newer. `playwright-core` is installed for future browser-based adapters, but the current adapters use public HTTP endpoints.
