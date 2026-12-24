// Lantern Vale world data: seven districts, named landmarks, road graph,
// 36 career contracts, 3 rides, 18 upgrades, 24 badges, 4 weather fronts.
// Every system writes into the same decision: which route, on which ride,
// in which weather, for how much pay and risk.

export const WORLD_SIZE = 520; // metres, square valley rim to rim

export const DISTRICTS = [
  { id: "port",    name: "Port Saffron",    x: -150, z: 150,  color: "#ffb340", note: "Fish market, ferry bells, and the fastest scooter ramp in the vale." },
  { id: "market",  name: "Ember Market",    x: -40,  z: 70,   color: "#ff6b4a", note: "Lantern stalls and spice roofs. Crowds slow feet, not wheels." },
  { id: "mill",    name: "Windmill Fields", x: 90,   z: 130,  color: "#7ed957", note: "Wheat, three great windmills, and wind that shoves the high road." },
  { id: "lake",    name: "Mirror Lake",     x: 150,  z: -30,  color: "#38b6d9", note: "A skiff crosses in a minute; the shore road takes five." },
  { id: "pine",    name: "Pinewatch",       x: -140, z: -90,  color: "#2e9e6b", note: "Timber yards under black pines. Fog sits here longest." },
  { id: "observ",  name: "Star Observatory",x: 30,   z: -170, color: "#8b7fe8", note: "The dome road is steep, starlit, and pays double at night." },
  { id: "light",   name: "Gullwatch Light", x: 185,  z: 175,  color: "#ffd166", note: "The lighthouse causeway floods when the storm front lands." },
];

export const LANDMARKS = [
  { name: "Gullwatch Lighthouse", x: 196, z: 186, kind: "lighthouse" },
  { name: "Clocktower of Ember",  x: -40, z: 58,  kind: "clocktower" },
  { name: "Three Windmills",      x: 96,  z: 138, kind: "windmills" },
  { name: "Star Dome",            x: 30,  z: -182, kind: "observatory" },
  { name: "Ferry Crane",          x: -168, z: 138, kind: "crane" },
  { name: "Mirror Lake Pier",     x: 118, z: -18, kind: "pier" },
  { name: "Pinewatch Sawmill",    x: -140, z: -104, kind: "sawmill" },
  { name: "Beacon Shrine",        x: 0,   z: -40, kind: "shrine" },
  { name: "Causeway Gate",        x: 140, z: 150, kind: "gate" },
  { name: "Old Stone Bridge",     x: 60,  z: 20,  kind: "bridge" },
];

// Road graph: polylines the route planner and minimap both read, so the
// map always matches the world the player crosses.
export const ROADS = [
  [[-150,150],[-95,118],[-40,70],[20,42],[60,20],[118,-18]],
  [[-40,70],[25,105],[90,130],[140,150],[185,175]],
  [[-40,70],[-90,0],[-140,-90],[-70,-140],[30,-170]],
  [[60,20],[30,-70],[0,-40],[30,-170]],
  [[118,-18],[150,-30],[165,60],[140,150]],
  [[-150,150],[-170,40],[-140,-90]],
  [[90,130],[150,60],[165,-10]],
];

const CONTRACT_SEEDS = [
  ["Escort the mapmaker across Mirror Lake", "lake", "observ", "escort"],
  ["Carry hot soup to the Pinewatch sawyers", "market", "pine", "deliver"],
  ["Race the rival courier to Ember Market", "port", "market", "race"],
  ["Photograph the Star Dome at dusk", "market", "observ", "photo"],
  ["Rescue the ferryman's lantern from the pier", "lake", "port", "rescue"],
  ["Haul wheat sacks to the Three Windmills", "mill", "market", "haul"],
  ["Deliver the tide charts to Gullwatch Light", "port", "light", "deliver"],
  ["Relight the Port Saffron beacon", "market", "port", "beacon"],
  ["Deliver star charts down the dome road", "observ", "market", "deliver"],
  ["Beat the fog to Gullwatch Light", "mill", "light", "race"],
  ["Collect six glow-mushrooms in Pinewatch", "pine", "pine", "collect"],
  ["Carry medicine to the Mirror Lake pier", "market", "lake", "deliver"],
];
const CONTRACT_TWISTS = ["before the rain front lands", "without using the causeway", "while the wind shoves the high road", "and ring the district bell on arrival"];

export const CONTRACTS = Array.from({ length: 36 }, (_, i) => {
  const [title, from, to, kind] = CONTRACT_SEEDS[i % CONTRACT_SEEDS.length];
  const tier = Math.floor(i / CONTRACT_SEEDS.length); // sawtooth: easy, hard, breather
  return {
    id: i + 1, kind, from, to,
    title: tier === 0 ? title : `${title} — ${CONTRACT_TWISTS[(i + tier) % CONTRACT_TWISTS.length]}`,
    pay: 45 + i * 7 + (kind === "race" ? 40 : 0),
    risk: ["calm roads", "weather turning", "front inbound"][tier],
    minutes: 4 + (i % 5),
  };
});

export const RIDES = [
  { id: "scooter", name: "Saffron Scooter", topSpeed: 26, grip: 0.92, note: "Fast on roads, skittish in rain." },
  { id: "cart",    name: "Ember Cargo Cart", topSpeed: 17, grip: 1.0, note: "Slow, carries double, never slides." },
  { id: "skiff",   name: "Mirror Skiff",     topSpeed: 21, grip: 0.85, note: "Owns the lake; useless on land." },
];

export const UPGRADE_TRACKS = [
  ["Trail Boots", "foot speed +12%", "🏃"], ["Storm Lantern", "fog sight +40%", "🏮"],
  ["Scooter Engine", "top speed +15%", "🛵"], ["Rain Tires", "wet grip +30%", "🌧"],
  ["Big Satchel", "carry two contracts", "🎒"], ["Cartographer", "route shows shortcuts", "🗺"],
];
export const UPGRADES = UPGRADE_TRACKS.flatMap(([name, effect, icon], t) =>
  [1, 2, 3].map((level) => ({ id: `${name}-${level}`, name, level, effect, icon, cost: 60 * level * (t + 1) })));

export const BADGES = [
  "First Delivery", "Fog Runner", "Causeway Crosser", "Beacon Lighter", "Market Regular",
  "Lake Skimmer", "Night Owl", "Storm Chaser", "Rival Beaten", "Seven Districts",
  "Rain Paid Double", "Wind Rider", "Photo Finish", "Soup Still Hot", "Dome Climber",
  "Pier Rescuer", "Wheat Hauler", "Bell Ringer", "Map Complete", "Cart Master",
  "Scooter Saint", "Lantern Keeper", "Vale Legend", "All Beacons Lit",
].map((name, i) => ({ id: i + 1, name, hint: ["finish a contract", "deliver in fog", "cross to Gullwatch", "relight a beacon"][i % 4] }));

// Weather is a route decision, not a backdrop: it moves grip, sight,
// vehicle choice and pay at the same time.
export const WEATHER_FRONTS = [
  { id: "clear", name: "☀ Clear",  grip: 1.0,  sight: 420, pay: 1.0, wind: 0,   sky: [0.45, 0.75, 0.92], fog: [0.72, 0.86, 0.94] },
  { id: "rain",  name: "🌧 Rain",   grip: 0.72, sight: 300, pay: 1.4, wind: 0.4, sky: [0.36, 0.48, 0.62], fog: [0.55, 0.66, 0.76] },
  { id: "fog",   name: "🌫 Fog",    grip: 0.88, sight: 130, pay: 1.6, wind: 0,   sky: [0.72, 0.78, 0.82], fog: [0.78, 0.83, 0.86] },
  { id: "wind",  name: "🌬 Wind",   grip: 0.95, sight: 380, pay: 1.25, wind: 2.2, sky: [0.5, 0.72, 0.88], fog: [0.7, 0.83, 0.92] },
];

export function districtById(id) { return DISTRICTS.find((d) => d.id === id); }
export function nearestDistrict(x, z) {
  let best = DISTRICTS[0], bestD = 1e9;
  for (const d of DISTRICTS) { const dd = (d.x - x) ** 2 + (d.z - z) ** 2; if (dd < bestD) { bestD = dd; best = d; } }
  return best;
}
