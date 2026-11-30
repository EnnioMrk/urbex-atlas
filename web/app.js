const QUALITY_LABEL = {
  documented: "Documented",
  listed: "Listed",
  generated: "Generated",
};

const SOURCE_LABEL = {
  abandoned_berlin: "Abandoned Berlin",
  digital_cosmonaut: "Digital Cosmonaut",
  urbex_hunt: "UrbexHunt",
  urbex_buddies: "Urbex Buddies",
  lost_foundations: "LostFoundations",
};

const SOURCE_SHORT = {
  abandoned_berlin: "AB",
  digital_cosmonaut: "DC",
  urbex_hunt: "UH",
  urbex_buddies: "UB",
  lost_foundations: "LF",
};

const state = {
  data: null,
  query: "",
  quality: "all",
  source: "all",
  selected: null,
  filtered: [],
};

const el = {
  list: document.getElementById("list"),
  empty: document.getElementById("empty"),
  countSites: document.getElementById("countSites"),
  countDocumented: document.getElementById("countDocumented"),
  countRecords: document.getElementById("countRecords"),
  topcount: document.getElementById("topcount"),
  footCount: document.getElementById("footCount"),
  readout: document.getElementById("readout"),
  detail: document.getElementById("detail"),
  detailFrame: document.getElementById("detailFrame"),
  detailQuality: document.getElementById("detailQuality"),
  detailName: document.getElementById("detailName"),
  detailMeta: document.getElementById("detailMeta"),
  detailDesc: document.getElementById("detailDesc"),
  detailLinks: document.getElementById("detailLinks"),
  detailClose: document.getElementById("detailClose"),
  q: document.getElementById("q"),
  method: document.getElementById("method"),
  methodBtn: document.getElementById("methodBtn"),
  methodClose: document.getElementById("methodClose"),
  methodCounts: document.getElementById("methodCounts"),
};

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function normalize(value) {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

const FRAME_PARAM = "f";

function sharedFrame() {
  const value = new URL(location.href).searchParams.get(FRAME_PARAM);
  return value ? decodeURIComponent(value) : null;
}

function linkForSite(site) {
  const url = new URL(location.href);
  url.search = "";
  url.hash = "";
  if (site) url.searchParams.set(FRAME_PARAM, site.frame);
  return url.toString();
}

function writeUrl(site, mode = "push") {
  const next = linkForSite(site);
  if (next === location.href) return;
  try {
    history[mode === "replace" ? "replaceState" : "pushState"]({ f: site ? site.frame : null }, "", next);
  } catch {
    // history is unavailable in some embedded viewers
  }
}

function bboxOf(sites) {
  if (!sites.length) return null;
  let minLon = 180, minLat = 90, maxLon = -180, maxLat = -90;
  for (const s of sites) {
    minLon = Math.min(minLon, s.lon);
    maxLon = Math.max(maxLon, s.lon);
    minLat = Math.min(minLat, s.lat);
    maxLat = Math.max(maxLat, s.lat);
  }
  return [[minLon, minLat], [maxLon, maxLat]];
}

function applyFilters() {
  const q = normalize(state.query);
  state.filtered = state.data.sites.filter((s) => {
    if (state.quality !== "all" && s.quality !== state.quality) return false;
    if (state.source !== "all" && !s.sources.includes(state.source)) return false;
    if (!q) return true;
    const hay = normalize([s.name, s.city, s.category, ...s.sources.map((x) => SOURCE_LABEL[x] ?? x)].join(" "));
    return q.split(/\s+/).every((part) => hay.includes(part));
  });
  renderList();
  updateMapData();
  renderStats();
}

function renderStats() {
  const n = state.filtered.length;
  el.countSites.textContent = String(n);
  el.countDocumented.textContent = String(state.filtered.filter((s) => s.quality === "documented").length);
  el.countRecords.textContent = String(state.data.counts.records);
  el.footCount.textContent = `${state.data.counts.sites} mapped frames`;
  el.topcount.textContent = `${state.data.counts.sites} frames · ${Object.keys(state.data.counts.by_source).length} sources`;
  el.empty.hidden = n !== 0;
}

function renderList() {
  const frag = document.createDocumentFragment();
  for (const s of state.filtered) {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "row" + (state.selected?.id === s.id ? " is-selected" : "");
    btn.dataset.id = String(s.id);
    btn.setAttribute("aria-label", `${s.frame} ${s.name}`);

    const frame = document.createElement("span");
    frame.className = "frame";
    frame.textContent = s.frame;

    const main = document.createElement("span");
    main.className = "row-main";

    const name = document.createElement("span");
    name.className = "row-name";
    name.textContent = s.name;

    const meta = document.createElement("span");
    meta.className = "row-meta";
    const dot = document.createElement("i");
    dot.className = `dot ${s.quality}`;
    meta.appendChild(dot);
    const label = document.createElement("span");
    label.textContent = QUALITY_LABEL[s.quality] ?? s.quality;
    meta.appendChild(label);
    const sep = document.createElement("span");
    sep.textContent = "·";
    meta.appendChild(sep);
    const src = document.createElement("span");
    src.textContent = s.sources.map((x) => SOURCE_SHORT[x] ?? x).join("+");
    meta.appendChild(src);
    if (s.city && normalize(s.city) !== "berlin") {
      const sep2 = document.createElement("span");
      sep2.textContent = "·";
      meta.appendChild(sep2);
      const city = document.createElement("span");
      city.textContent = s.city;
      meta.appendChild(city);
    }

    main.appendChild(name);
    main.appendChild(meta);
    btn.appendChild(frame);
    btn.appendChild(main);
    btn.addEventListener("click", () => selectSite(s));
    li.appendChild(btn);
    frag.appendChild(li);
  }
  el.list.replaceChildren(frag);
}

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path
  }
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.top = "-1000px";
  document.body.appendChild(field);
  field.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  field.remove();
  return ok;
}

function renderDetail(site) {
  if (!site) {
    el.detail.hidden = true;
    return;
  }
  el.detail.hidden = false;
  el.detailFrame.textContent = site.frame;
  el.detailQuality.textContent = QUALITY_LABEL[site.quality] ?? site.quality;
  el.detailQuality.className = `detail-quality is-${site.quality}`;
  el.detailName.textContent = site.name;
  el.detailMeta.textContent = [
    `${site.lat.toFixed(5)}° N  ${site.lon.toFixed(5)}° E`,
    site.sources.map((x) => SOURCE_LABEL[x] ?? x).join(" / "),
    site.category ? site.category : null,
  ]
    .filter(Boolean)
    .join("  ·  ");
  el.detailDesc.textContent = site.description ?? "";
  el.detailDesc.hidden = !site.description;

  const links = [];

  const copy = document.createElement("button");
  copy.type = "button";
  copy.textContent = "Copy link";
  copy.setAttribute("aria-label", `Copy the link to ${site.name}`);
  copy.addEventListener("click", async () => {
    const link = linkForSite(site);
    const ok = await copyText(link);
    copy.textContent = ok ? "Link copied" : "Copy failed";
    copy.classList.toggle("is-copied", ok);
    setTimeout(() => {
      copy.textContent = "Copy link";
      copy.classList.remove("is-copied");
    }, 1800);
  });
  links.push(copy);

  if (navigator.share) {
    const share = document.createElement("button");
    share.type = "button";
    share.textContent = "Share";
    share.setAttribute("aria-label", `Share ${site.name}`);
    share.addEventListener("click", () => {
      navigator
        .share({ title: `${site.name} · ${site.frame}`, text: `${site.name} (${site.frame}) — Urbex Atlas Berlin`, url: linkForSite(site) })
        .catch(() => {});
    });
    links.push(share);
  }

  if (site.url) {
    const a = document.createElement("a");
    a.href = site.url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = "Source record ↗";
    links.push(a);
  }
  const osm = document.createElement("a");
  osm.href = `https://www.openstreetmap.org/?mlat=${site.lat}&mlon=${site.lon}#map=17/${site.lat}/${site.lon}`;
  osm.target = "_blank";
  osm.rel = "noopener noreferrer";
  osm.textContent = "OpenStreetMap ↗";
  links.push(osm);
  el.detailLinks.replaceChildren(...links);

  el.detailClose.onclick = () => selectSite(null);
}

let map;
let mapReady = false;
let selectedSource;

function siteFeature(site) {
  return {
    type: "Feature",
    geometry: { type: "Point", coordinates: [site.lon, site.lat] },
    properties: {
      id: site.id,
      name: site.name,
      quality: site.quality,
      frame: site.frame,
    },
  };
}

function updateMapData() {
  if (!mapReady || !map || !map.getSource("sites")) return;
  map.getSource("sites").setData({
    type: "FeatureCollection",
    features: state.filtered.map(siteFeature),
  });
}

function updateSelected() {
  if (!mapReady || !map) return;
  const src = selectedSource ?? map.getSource("selected");
  if (!src) return;
  src.setData(
    state.selected
      ? { type: "FeatureCollection", features: [siteFeature(state.selected)] }
      : { type: "FeatureCollection", features: [] }
  );
}

function selectSite(site, options = {}) {
  const { write = "push", fly = true, scroll = true, replace = false } = options;
  state.selected = site;
  renderDetail(site);
  renderList();
  updateSelected();

  if (write !== "none") writeUrl(site, replace ? "replace" : write);

  if (!site) {
    el.readout.textContent = "52.5200° N  13.4050° E";
    document.title = "Urbex Atlas · Berlin, after use";
    return;
  }
  el.readout.textContent = `${site.frame}  ${site.name.toUpperCase()}`;
  document.title = `${site.name} · ${site.frame} · Urbex Atlas`;
  if (fly) {
    if (map && mapReady) {
      map.flyTo({
        center: [site.lon, site.lat],
        zoom: Math.max(map.getZoom(), 14.2),
        duration: 900,
        essential: true,
      });
    } else {
      state.pendingFly = site;
    }
  }
  if (scroll) el.detail.scrollIntoView({ behavior: "smooth", block: "nearest" });
  const row = el.list.querySelector(".row.is-selected");
  if (row) row.scrollIntoView({ block: "nearest" });
}

function initMap() {
  if (typeof maplibregl === "undefined") {
    document.getElementById("map").innerHTML =
      '<p style="padding:20px;font-family:monospace;font-size:11px">Map library did not load.</p>';
    return;
  }

  map = new maplibregl.Map({
    container: "map",
    style: {
      version: 8,
      glyphs: "https://fonts.openmaptiles.org/{fontstack}/{range}.pbf",
      sources: {
        osm: {
          type: "raster",
          tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
          tileSize: 256,
          maxzoom: 19,
          attribution: "© OpenStreetMap contributors",
        },
      },
      layers: [
        {
          id: "osm",
          type: "raster",
          source: "osm",
          paint: {
            "raster-saturation": -0.82,
            "raster-contrast": 0.02,
            "raster-brightness-min": 0.05,
            "raster-brightness-max": 0.97,
          },
        },
        {
          id: "veil",
          type: "background",
          paint: { "background-color": "#e3e4dd", "background-opacity": 0.18 },
        },
      ],
    },
    center: state.data.center,
    zoom: state.data.zoom,
    minZoom: 8,
    maxZoom: 17.5,
    attributionControl: false,
    dragRotate: false,
    pitchWithRotate: false,
  });

  window.__map = map;
  window.__state = state;
  map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

  map.on("load", () => {
    mapReady = true;

    map.addSource("sites", {
      type: "geojson",
      data: { type: "FeatureCollection", features: state.filtered.map(siteFeature) },
      cluster: true,
      clusterRadius: 26,
      clusterMaxZoom: 13,
    });

    map.addSource("selected", {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    });
    selectedSource = map.getSource("selected");

    map.addLayer({
      id: "clusters",
      type: "circle",
      source: "sites",
      filter: ["has", "point_count"],
      paint: {
        "circle-color": "#e3e4dd",
        "circle-radius": ["step", ["get", "point_count"], 7, 10, 10, 30, 13],
        "circle-stroke-width": 1.3,
        "circle-stroke-color": "#151513",
      },
    });

    map.addLayer({
      id: "points",
      type: "circle",
      source: "sites",
      filter: ["!", ["has", "point_count"]],
      paint: {
        "circle-radius": 5.0,
        "circle-color": [
          "match",
          ["get", "quality"],
          "documented",
          "#b23a2a",
          "generated",
          "#4f7c78",
          "#151513",
        ],
        "circle-stroke-width": 1.4,
        "circle-stroke-color": "#e3e4dd",
      },
    });

    map.addLayer({
      id: "selected-halo",
      type: "circle",
      source: "selected",
      paint: {
        "circle-radius": 24,
        "circle-color": "rgba(178,58,42,0.14)",
        "circle-stroke-width": 1,
        "circle-stroke-color": "rgba(178,58,42,0.55)",
      },
    });

    map.addLayer({
      id: "selected-ring",
      type: "circle",
      source: "selected",
      paint: {
        "circle-radius": 13,
        "circle-color": "rgba(0,0,0,0)",
        "circle-stroke-width": 1.8,
        "circle-stroke-color": "#b23a2a",
      },
    });

    map.addLayer({
      id: "selected-dot",
      type: "circle",
      source: "selected",
      paint: {
        "circle-radius": 2.4,
        "circle-color": "#b23a2a",
      },
    });

    map.on("click", "clusters", (e) => {
      const feature = map.queryRenderedFeatures(e.point, { layers: ["clusters"] })[0];
      const clusterId = feature.properties.cluster_id;
      map.getSource("sites").getClusterExpansionZoom(clusterId, (err, zoom) => {
        if (err) return;
        map.easeTo({ center: feature.geometry.coordinates, zoom });
      });
    });

    map.on("click", "points", (e) => {
      const id = Number(e.features[0].properties.id);
      const site = state.data.sites.find((s) => s.id === id);
      if (site) selectSite(site);
    });

    map.on("mouseenter", "points", () => { map.getCanvas().style.cursor = "pointer"; });
    map.on("mouseleave", "points", () => { map.getCanvas().style.cursor = ""; });
    map.on("mouseenter", "clusters", () => { map.getCanvas().style.cursor = "pointer"; });
    map.on("mouseleave", "clusters", () => { map.getCanvas().style.cursor = ""; });

    map.on("mousemove", (e) => {
      if (state.selected) return;
      el.readout.textContent = `${e.lngLat.lat.toFixed(4)}° N  ${e.lngLat.lng.toFixed(4)}° E`;
    });

    updateMapData();
    updateSelected();

    if (state.pendingFly) {
      const target = state.pendingFly;
      state.pendingFly = null;
      map.jumpTo({ center: [target.lon, target.lat], zoom: 14.2 });
    }
  });

  map.on("error", (e) => {
    console.warn("Map error", e?.error ?? e);
  });
}

function wireChips(containerId, key) {
  const container = document.getElementById(containerId);
  container.addEventListener("click", (event) => {
    const chip = event.target.closest(".chip");
    if (!chip) return;
    for (const c of container.querySelectorAll(".chip")) {
      c.classList.remove("is-on");
      c.setAttribute("aria-pressed", "false");
    }
    chip.classList.add("is-on");
    chip.setAttribute("aria-pressed", "true");
    state[key] = chip.dataset[key];
    applyFilters();
  });
}

function wireMethod() {
  el.methodBtn.addEventListener("click", () => el.method.showModal());
  el.methodClose.addEventListener("click", () => el.method.close());
  el.method.addEventListener("click", (event) => {
    if (event.target === el.method) el.method.close();
  });
}

async function boot() {
  wireMethod();
  wireChips("qualityChips", "quality");
  wireChips("sourceChips", "source");

  let timer;
  el.q.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      state.query = el.q.value;
      applyFilters();
    }, 70);
  });

  try {
    const res = await fetch("data/site.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.data = await res.json();
  } catch (err) {
    el.list.innerHTML = `<li class="empty">Could not load the atlas data. ${escapeHtml(err.message)}</li>`;
    return;
  }

  const c = state.data.counts;
  el.countSites.textContent = String(c.sites);
  el.countDocumented.textContent = String(c.by_quality.documented ?? 0);
  el.countRecords.textContent = String(c.records);
  el.footCount.textContent = `${c.sites} mapped frames · ${c.missing_coords} records without coordinates`;
  el.methodCounts.textContent = `${c.records} Berlin records; ${c.mapped_records} with coordinates; ${c.sites} mapped frames; ${c.missing_coords} records without coordinates. Sources: ${Object.entries(c.by_source).map(([k, v]) => `${SOURCE_LABEL[k] ?? k} ${v}`).join(", ")}.`;

  applyFilters();
  initMap();

  const frame = sharedFrame();
  if (frame) {
    const site =
      state.data.sites.find((s) => s.frame.toLowerCase() === frame.toLowerCase()) ??
      state.data.sites.find((s) => String(s.id) === frame);
    if (site) {
      selectSite(site, { write: "none", fly: true, scroll: false });
    }
  }

  window.addEventListener("popstate", () => {
    const next = sharedFrame();
    if (!next) {
      selectSite(null, { write: "none", scroll: false });
      return;
    }
    const site =
      state.data.sites.find((s) => s.frame.toLowerCase() === next.toLowerCase()) ??
      state.data.sites.find((s) => String(s.id) === next);
    selectSite(site ?? null, { write: "none", scroll: false });
  });
}

boot();
