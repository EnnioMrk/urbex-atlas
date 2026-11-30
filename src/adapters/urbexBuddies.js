import { getText } from "../http.js";
import { decodeEntities, normalizeName, pickText } from "../normalize.js";

function itemListFromHtml(html) {
  const scripts = [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)];
  for (const s of scripts) {
    try {
      const data = JSON.parse(s[1].trim());
      const graph = Array.isArray(data) ? data : data["@graph"] ?? [data];
      for (const node of graph) {
        if (node?.["@type"] === "ItemList" && Array.isArray(node.itemListElement)) {
          return node.itemListElement
            .map((el) => ({
              name: decodeEntities(el.name ?? "").trim(),
              url: el.url ?? el.item ?? null,
            }))
            .filter((el) => el.name && el.url);
        }
      }
    } catch {
      // ignore malformed JSON-LD
    }
  }
  return [];
}

export const urbexBuddiesAdapter = {
  id: "urbex_buddies",
  name: "Urbex Buddies — Berlin",
  base_url: "https://urbex-buddies.com/en/lost-places/germany/berlin",
  access: "public",
  notes: "Server-rendered list. Names and URLs public; coordinates not exposed on the web page.",
  async scrape({ limit = Infinity, log = () => {} } = {}) {
    const seen = new Set();
    const rows = [];
    for (let page = 1; page <= 60 && rows.length < limit; page++) {
      const url = `https://urbex-buddies.com/en/lost-places/germany/berlin?page=${page}`;
      let html;
      try {
        html = await getText(url);
      } catch (err) {
        log(`urbex_buddies: stop at page ${page}: ${err.message}`);
        break;
      }
      const items = itemListFromHtml(html);
      if (!items.length) {
        log(`urbex_buddies: no ItemList on page ${page}`);
        break;
      }
      let added = 0;
      for (const item of items) {
        if (seen.has(item.url)) continue;
        seen.add(item.url);
        const slug = item.url.split("/").filter(Boolean).pop();
        const generic = /^abandoned building$/i.test(item.name);
        rows.push({
          source: "urbex_buddies",
          source_id: slug,
          source_url: item.url,
          name: item.name,
          name_norm: normalizeName(item.name),
          lat: null,
          lon: null,
          country: "Germany",
          region: "Berlin",
          city: "Berlin",
          category: null,
          description: null,
          quality: generic ? "imported" : "listed",
          access: "public",
          coord_status: "missing",
          raw: { page, generic },
        });
        added++;
        if (rows.length >= limit) break;
      }
      log(`urbex_buddies: page ${page}, +${added}, total ${rows.length}`);
      if (added === 0) break;
    }
    return rows;
  },
};
