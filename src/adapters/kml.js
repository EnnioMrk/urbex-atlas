import { getText } from "../http.js";
import { decodeEntities, normalizeName, pickText, slugify } from "../normalize.js";

export function parseKml(xml) {
  const out = [];
  const blocks = xml.split(/<Placemark\b/i).slice(1);
  blocks.forEach((block, index) => {
    const nameMatch = block.match(/<name>\s*([\s\S]*?)\s*<\/name>/i);
    if (!nameMatch) return;
    const name = decodeEntities(nameMatch[1].replace(/<!\[CDATA\[|\]\]>/g, "")).trim();
    if (!name) return;

    const coordMatch = block.match(/<coordinates>\s*([-\d.]+)\s*,\s*([-\d.]+)/i);
    const lon = coordMatch ? Number(coordMatch[1]) : null;
    const lat = coordMatch ? Number(coordMatch[2]) : null;

    const descMatch = block.match(/<description>\s*([\s\S]*?)<\/description>/i);
    let description = descMatch ? descMatch[1] : "";
    description = description.replace(/<!\[CDATA\[|\]\]>/g, "");
    const linkMatch = description.match(/href=["']([^"']+)["']/i);
    const textUrl = description.match(/https?:\/\/[^\s"'<>]+/i)?.[0] ?? null;
    const plain = decodeEntities(description.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    const isUrlOnly = !!textUrl && plain.replace(/[.,;]+$/, "") === textUrl;

    out.push({
      name,
      lat: Number.isFinite(lat) ? lat : null,
      lon: Number.isFinite(lon) ? lon : null,
      description: isUrlOnly ? null : pickText(plain, 1200),
      source_url: linkMatch ? linkMatch[1] : textUrl,
      source_id: `${slugify(name)}-${index}`,
    });
  });
  return out;
}

export function kmlAdapter({ id, name, mid, baseUrl, notes = "" }) {
  return {
    id,
    name,
    base_url: baseUrl,
    access: "public",
    notes,
    async scrape({ limit = Infinity, log = () => {} } = {}) {
      const url = `https://www.google.com/maps/d/kml?mid=${mid}&forcekml=1`;
      const xml = await getText(url, { retries: 3 });
      const rows = parseKml(xml);
      const sliced = rows.slice(0, limit);
      log(`${id}: ${rows.length} placemarks in KML, using ${sliced.length}`);
      return sliced.map((r) => ({
        ...r,
        source: id,
        name_norm: normalizeName(r.name),
        country: "Germany",
        quality: "documented",
        access: "public",
        raw: { kml_mid: mid, kml_index: r.source_id },
      }));
    },
  };
}
