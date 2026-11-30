export const blockedSources = [
  {
    id: "urbexology",
    name: "Urbexology",
    base_url: "https://urbexology.com/",
    access: "paywall",
    notes:
      "Full map is Pro-only. Site states positions are OSM-derived and 'ALMOST ALL OBSOLETE'; no proof of abandonment. Not scraped.",
  },
  {
    id: "lostplace_map",
    name: "Lostplace Map (lostplace-map.com)",
    base_url: "https://lostplace-map.com/",
    access: "login",
    notes: "Full map and most articles require a paid community membership. Public index only.",
  },
  {
    id: "lostplace_club",
    name: "Lostplace Club",
    base_url: "https://lostplace.club/",
    access: "login",
    notes: "Map requires a member account. No public place list.",
  },
  {
    id: "decay_nation",
    name: "Decay Nation",
    base_url: "https://www.decaynation.de/",
    access: "app",
    notes: "Database is served through the Decay Nation app; no public web map endpoint.",
  },
  {
    id: "urbex_vault",
    name: "UrbexVault",
    base_url: "https://www.urbexvault.com/",
    access: "paywall",
    notes: "Paid location database. Public counts conflict; not scraped.",
  },
];
