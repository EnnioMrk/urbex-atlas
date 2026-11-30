import { kmlAdapter } from "./kml.js";
import { urbexBuddiesAdapter } from "./urbexBuddies.js";
import { urbexHuntAdapter } from "./urbexHunt.js";
import { lostFoundationsAdapter } from "./lostFoundations.js";
import { blockedSources } from "./blocked.js";

export const adapters = [
  kmlAdapter({
    id: "abandoned_berlin",
    name: "Abandoned Berlin",
    mid: "1ijtlVCD3JxljvbI540TB2YmKD6Y",
    baseUrl: "https://www.abandonedberlin.com/map",
    notes: "Curated blog map. KML feed is public. 110 pins, 78 in the Berlin area.",
  }),
  kmlAdapter({
    id: "digital_cosmonaut",
    name: "Digital Cosmonaut",
    mid: "1JJ41VpPnlFSMP4qb9AW4uq35rwqOBBpF",
    baseUrl: "https://digitalcosmonaut.com/map/",
    notes: "Curated blog map for Berlin, Brandenburg and beyond. KML feed is public.",
  }),
  urbexBuddiesAdapter,
  urbexHuntAdapter,
  lostFoundationsAdapter,
];

export { blockedSources };
