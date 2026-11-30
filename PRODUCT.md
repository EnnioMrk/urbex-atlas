# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: static HTML, CSS and JavaScript. A build step turns the SQLite database into a compact JSON file. MapLibre GL draws the map. No server, no accounts, no database at runtime.

## Users

Urban explorers and photographers in Berlin. They browse at a desk before a walk, or on a phone while planning. They want to see what is documented, where it is, and how strong the evidence is. They do not need an account. They cannot add, edit or comment.

## Product Purpose

A read-only field atlas of documented abandoned places in Berlin and Brandenburg. It merges public records from several sources into one map, shows the source and confidence for each pin, and links back to the original record.

Success: a visitor can open the site, see the shape of the dataset, find a place, and judge whether the record is worth trusting.

## Positioning

One merged, provenance-first index. Every pin names its source and its confidence. The site does not sell spots, hide pins behind a login, or give access instructions.

## Operating Context

The visitor scans a map, narrows it by source or confidence, clicks a pin, and reads a short record. The record shows name, category, coordinates, source and a link to the original page. The site is a reference, not a trip planner.

## Capabilities and Constraints

- Read-only. No accounts, submissions, comments or edits.
- Static site. No runtime database.
- Exact coordinates, as published by the source.
- Berlin focus, with Brandenburg places where a source covers them.
- Every row keeps a source URL.
- No access instructions, no entry advice, no legal claims.
- Lightweight: one map view, one data file, no framework.

## Evidence on Hand

- `data/urbex.sqlite` — merged database.
- `exports/places.jsonl`, `exports/berlin.jsonl`, `exports/stats.json`.
- Sources: Abandoned Berlin, Digital Cosmonaut, Urbex Buddies, UrbexHunt, LostFoundations.
- Counts as of 30 Nov 2026: 11,909 places; 11,296 with coordinates; 1,126 tagged Berlin; 499 in the Berlin bbox.

## Product Principles

1. Show the source, not just the pin.
2. Prefer a clear map over a busy interface.
3. Mark confidence. Do not flatten weak and strong records into one rank.
4. Stay quiet and precise. The places carry the atmosphere, not the chrome.
5. Publish locations, not instructions.
