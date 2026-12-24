// Builds the static valley once: terrain, road ribbons, seven districts of
// houses and stalls, forests, fields, and ten named landmarks that pull
// the eye across the horizon. Deterministic seed: same vale every load.
import { MeshBuilder, terrainHeight, WATER_LEVEL, seededRandom, shade, hexColor, PALETTE } from "./geometry.js";
import { DISTRICTS, LANDMARKS, ROADS, WORLD_SIZE } from "./world-data.js";

const rng = seededRandom(20261224);
const pick = (arr) => arr[Math.floor(rng() * arr.length)];
const WALLS = ["#fff3d6", "#ffe3b3", "#ffd9c2", "#e8f3d8", "#d9ecf5", "#f7e3ef"].map(hexColor);
const ROOFS = ["#d95f43", "#12808a", "#e8a13a", "#7a4a8c", "#3d7a5c", "#c2501e"].map(hexColor);

function buildTerrain(m) {
  const step = 8, half = WORLD_SIZE / 2;
  for (let x = -half; x < half; x += step) {
    for (let z = -half; z < half; z += step) {
      const cx = x + step / 2, cz = z + step / 2;
      const h = terrainHeight(cx, cz);
      let color = PALETTE.grass;
      if (h < WATER_LEVEL + 0.7) color = PALETTE.sand;
      else if (h > 20) color = PALETTE.snow;
      else if (h > 13) color = PALETTE.rock;
      else if (cx > 40 && cz > 60) color = PALETTE.wheat;          // windmill fields
      else if (cx < -70 && cz < -20) color = shade(PALETTE.grass, 0.82); // pine country
      else if ((Math.sin(cx * 0.11) + Math.cos(cz * 0.09)) > 1.15) color = PALETTE.meadow;
      const jitter = 0.94 + rng() * 0.12;
      const P = (px, pz) => [px, terrainHeight(px, pz), pz];
      m.quad(P(x, z), P(x + step, z), P(x + step, z + step), P(x, z + step), shade(color, jitter));
    }
  }
}

function buildRoads(m) {
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i++) {
      const [x1, z1] = road[i], [x2, z2] = road[i + 1];
      const len = Math.hypot(x2 - x1, z2 - z1), steps = Math.ceil(len / 6);
      const dx = (x2 - x1) / len, dz = (z2 - z1) / len, px = -dz, pz = dx;
      for (let s = 0; s < steps; s++) {
        const ax = x1 + dx * 6 * s, az = z1 + dz * 6 * s;
        const bx = x1 + dx * 6 * (s + 1), bz = z1 + dz * 6 * (s + 1);
        const P = (cx, cz, side, w) => [cx + px * side * w, Math.max(terrainHeight(cx + px * side * w, cz + pz * side * w), WATER_LEVEL + 0.55) + 0.14, cz + pz * side * w];
        m.quad(P(ax, az, -1, 3.4), P(bx, bz, -1, 3.4), P(bx, bz, 1, 3.4), P(ax, az, 1, 3.4), PALETTE.roadEdge);
        m.quad(P(ax, az, -1, 2.7), P(bx, bz, -1, 2.7), P(bx, bz, 1, 2.7), P(ax, az, 1, 2.7), PALETTE.road);
        if (s % 2 === 0) { // centre dashes read as a route at screenshot size
          const mx = (ax + bx) / 2, mz = (az + bz) / 2;
          m.box(mx, Math.max(terrainHeight(mx, mz), WATER_LEVEL + 0.55) + 0.2, mz, 0.5, 0.06, 2.2, PALETTE.cream, Math.atan2(dx, dz));
        }
      }
    }
  }
}

function house(m, x, z, yaw, scale = 1) {
  const y = terrainHeight(x, z) - 0.3, w = (7 + rng() * 5) * scale, d = (6 + rng() * 4) * scale, h = (4.5 + rng() * 3) * scale;
  m.box(x, y, z, w, h, d, pick(WALLS), yaw);
  m.roof(x, y + h, z, w + 1.2, 2.6 * scale, d + 1.2, pick(ROOFS), yaw);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (const off of [-w / 4, w / 4]) { // lit windows
    m.box(x + off * c + (d / 2 + 0.06) * s, y + h * 0.45, z + off * s - (d / 2 + 0.06) * c, 1.1, 1.3, 0.12, PALETTE.gold, yaw);
  }
  m.box(x + (d / 2 + 0.06) * s, y, z - (d / 2 + 0.06) * c, 1.4, 2.6, 0.14, PALETTE.trunk, yaw);
}

function stall(m, x, z, yaw) {
  const y = terrainHeight(x, z);
  m.box(x, y, z, 4.6, 1.5, 2.6, PALETTE.trunk, yaw);
  for (const [ox, oz] of [[-2, -1], [2, -1], [-2, 1], [2, 1]]) m.cylinder(x + ox, y, z + oz, 0.14, 3.4, PALETTE.trunk, 5);
  m.roof(x, y + 3.3, z, 5.6, 1.5, 3.6, pick(ROOFS), yaw);
  for (let i = 0; i < 5; i++) m.sphere(x - 1.6 + i * 0.8, y + 1.85, z, 0.42, pick([PALETTE.coral, PALETTE.gold, PALETTE.teal, PALETTE.plum]), 0.85);
}

function lampPost(m, x, z) {
  const y = Math.max(terrainHeight(x, z), WATER_LEVEL + 0.4);
  m.cylinder(x, y, z, 0.16, 4.6, PALETTE.ink, 6);
  m.sphere(x, y + 4.9, z, 0.55, PALETTE.gold, 1.15);
  m.cone(x, y + 5.35, z, 0.85, 0.7, PALETTE.teal, 6);
}

function tree(m, x, z, pine) {
  const y = terrainHeight(x, z); if (y < WATER_LEVEL + 0.5) return;
  const s = 0.8 + rng() * 0.9;
  m.cylinder(x, y - 0.2, z, 0.34 * s, 2.6 * s, PALETTE.trunk, 6);
  if (pine) {
    m.cone(x, y + 1.8 * s, z, 2.3 * s, 5.5 * s, PALETTE.pine, 8);
    m.cone(x, y + 4.6 * s, z, 1.6 * s, 4.2 * s, shade(PALETTE.pine, 1.18), 8);
  } else {
    m.sphere(x, y + 4.6 * s, z, 2.5 * s, pick([PALETTE.leaf, shade(PALETTE.leaf, 1.2), hexColor("#e88ca0"), hexColor("#f2a541")]), 0.92);
    m.sphere(x + 1.5 * s, y + 3.6 * s, z + 0.6, 1.6 * s, PALETTE.leaf, 0.9);
  }
}

function buildDistricts(m) {
  for (const d of DISTRICTS) {
    const ring = d.id === "light" ? 5 : 11;
    for (let i = 0; i < ring; i++) {
      const a = (i / ring) * Math.PI * 2 + rng() * 0.4, r = 17 + rng() * 20;
      house(m, d.x + Math.cos(a) * r, d.z + Math.sin(a) * r, -a + Math.PI / 2, d.id === "market" ? 1.15 : 1);
    }
    for (let i = 0; i < 6; i++) {
      const a = rng() * Math.PI * 2, r = 8 + rng() * 13;
      stall(m, d.x + Math.cos(a) * r, d.z + Math.sin(a) * r, rng() * Math.PI);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      lampPost(m, d.x + Math.cos(a) * 13, d.z + Math.sin(a) * 13);
    }
    // District beacon: the relight-the-vale goal, visible across the map.
    const by = terrainHeight(d.x, d.z);
    m.cylinder(d.x, by, d.z, 1.5, 9, PALETTE.slate, 8, 1.0);
    m.sphere(d.x, by + 10.2, d.z, 1.7, hexColor(d.color), 1.2);
    m.cone(d.x, by + 11.6, d.z, 2.1, 2.4, PALETTE.ink, 8);
    for (let i = 0; i < 14; i++) { // crates, barrels, fences: lived-in clutter
      const a = rng() * Math.PI * 2, r = 10 + rng() * 26, x = d.x + Math.cos(a) * r, z = d.z + Math.sin(a) * r;
      if (rng() > 0.5) m.box(x, terrainHeight(x, z), z, 1.5, 1.5, 1.5, PALETTE.trunk, rng() * 3);
      else m.cylinder(x, terrainHeight(x, z), z, 0.75, 1.7, pick(ROOFS), 8);
    }
  }
}

function buildLandmark(m, lm) {
  const { x, z } = lm, y = terrainHeight(x, z);
  if (lm.kind === "lighthouse") {
    for (let i = 0; i < 5; i++) m.cylinder(x, y + i * 5.2, z, 3.4 - i * 0.32, 5.2, i % 2 ? PALETTE.coral : PALETTE.white, 12, 3.1 - i * 0.32);
    m.cylinder(x, y + 26, z, 2.2, 3.4, PALETTE.gold, 10);
    m.cone(x, y + 29.4, z, 3.0, 3.6, PALETTE.ink, 10);
    m.box(x + 7, y, z + 4, 8, 5, 7, PALETTE.cream, 0.4); m.roof(x + 7, y + 5, z + 4, 9, 3, 8, PALETTE.coral, 0.4);
  } else if (lm.kind === "clocktower") {
    m.box(x, y, z, 7, 26, 7, hexColor("#e8dcc0"));
    m.box(x, y + 26, z, 8.6, 5, 8.6, PALETTE.teal);
    m.cylinder(x, y + 28.5, z + 4.35, 2.5, 0.3, PALETTE.white, 14);
    m.cone(x, y + 31, z, 6.4, 8, PALETTE.plum, 4);
    m.sphere(x, y + 39.6, z, 1.1, PALETTE.gold);
  } else if (lm.kind === "windmills") {
    for (const [ox, oz, s] of [[-14, 0, 1], [4, -8, 1.25], [18, 6, 0.9]]) {
      m.cylinder(x + ox, terrainHeight(x + ox, z + oz), z + oz, 3.4 * s, 15 * s, PALETTE.cream, 10, 2.4 * s);
      m.cone(x + ox, terrainHeight(x + ox, z + oz) + 15 * s, z + oz, 3.4 * s, 4 * s, PALETTE.terracotta, 10);
      const cy = terrainHeight(x + ox, z + oz) + 13.5 * s;
      for (let b = 0; b < 4; b++) { // sails frozen mid-turn; hub faces the road
        const a = b * Math.PI / 2 + 0.6;
        m.box(x + ox + Math.cos(a) * 5.4 * s, cy + Math.sin(a) * 5.4 * s - 4.6 * s, z + oz + 3.2 * s, 1.7 * s, 9.2 * s, 0.24, PALETTE.white, 0);
      }
      m.sphere(x + ox, cy, z + oz + 3.4 * s, 0.9 * s, PALETTE.trunk);
    }
  } else if (lm.kind === "observatory") {
    m.cylinder(x, y, z, 11, 9, hexColor("#dfe6f2"), 14);
    m.sphere(x, y + 9, z, 11, PALETTE.plum, 0.62);
    m.box(x + 5, y + 13, z, 3, 9, 3, PALETTE.gold, 0.7); // telescope slit beam
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; lampPost(m, x + Math.cos(a) * 17, z + Math.sin(a) * 17); }
  } else if (lm.kind === "crane") {
    m.box(x, y, z, 2, 20, 2, PALETTE.trunk); m.box(x + 7, y + 18, z, 17, 1.6, 1.6, PALETTE.trunk);
    m.box(x + 13, y + 9, z, 0.3, 9, 0.3, PALETTE.ink); m.box(x + 13, y + 6.4, z, 3.4, 2.6, 3.4, PALETTE.gold);
    for (let i = 0; i < 4; i++) { // moored boats
      const bx = x - 12 + i * 9, bz = z + 20 + (i % 2) * 7;
      m.box(bx, WATER_LEVEL + 0.2, bz, 3.2, 1.6, 8, pick(ROOFS), 0.3 * i);
      m.cylinder(bx, WATER_LEVEL + 1.6, bz, 0.18, 7, PALETTE.trunk, 5);
      m.tri([bx, WATER_LEVEL + 8.2, bz], [bx, WATER_LEVEL + 2.4, bz], [bx + 3.4, WATER_LEVEL + 2.4, bz], PALETTE.white);
    }
  } else if (lm.kind === "pier") {
    for (let i = 0; i < 9; i++) m.box(x + i * 4.4, WATER_LEVEL + 0.9, z, 4.6, 0.5, 5, PALETTE.trunk);
    for (let i = 0; i < 5; i++) lampPost(m, x + i * 9, z + 2.6);
    m.box(x + 38, WATER_LEVEL + 0.3, z + 6, 3.4, 1.8, 9, PALETTE.teal, 0.2);
    m.cylinder(x + 38, WATER_LEVEL + 2, z + 6, 0.18, 8, PALETTE.trunk, 5);
    m.tri([x + 38, WATER_LEVEL + 9.6, z + 6], [x + 38, WATER_LEVEL + 2.6, z + 6], [x + 42, WATER_LEVEL + 2.6, z + 6], PALETTE.coral);
  } else if (lm.kind === "sawmill") {
    m.box(x, y, z, 16, 8, 11, hexColor("#b07a45")); m.roof(x, y + 8, z, 17.4, 4.4, 12.4, PALETTE.slate);
    m.cylinder(x + 11, y + 4.6, z, 4.4, 0.5, PALETTE.rock, 16);
    for (let i = 0; i < 9; i++) m.cylinder(x - 13 + (i % 3) * 2.4, y + Math.floor(i / 3) * 1.7, z + 9, 0.85, 9, PALETTE.trunk, 7);
  } else if (lm.kind === "shrine") {
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; m.box(x + Math.cos(a) * 7, y, z + Math.sin(a) * 7, 1.6, 7.5, 1.6, PALETTE.rock, a); }
    m.cylinder(x, y, z, 3.2, 1.2, PALETTE.rock, 10);
    m.sphere(x, y + 3.4, z, 1.9, PALETTE.gold, 1.25);
  } else if (lm.kind === "gate") {
    m.box(x - 6, y, z, 2.4, 13, 2.4, PALETTE.slate); m.box(x + 6, y, z, 2.4, 13, 2.4, PALETTE.slate);
    m.box(x, y + 12.4, z, 15, 2.2, 3, PALETTE.coral);
    m.sphere(x, y + 15.6, z, 1.5, PALETTE.gold);
  } else if (lm.kind === "bridge") {
    for (let i = 0; i < 11; i++) {
      const bx = x - 25 + i * 5, arc = Math.sin(i / 10 * Math.PI) * 3.4;
      m.box(bx, Math.max(terrainHeight(bx, z), WATER_LEVEL) + arc, z, 5.4, 1.1, 8.4, PALETTE.rock, 0.35);
      m.box(bx, Math.max(terrainHeight(bx, z), WATER_LEVEL) + arc + 1.1, z - 4, 5.4, 1.5, 0.6, PALETTE.cream, 0.35);
      m.box(bx, Math.max(terrainHeight(bx, z), WATER_LEVEL) + arc + 1.1, z + 4, 5.4, 1.5, 0.6, PALETTE.cream, 0.35);
    }
  }
}

function buildNature(m) {
  for (let i = 0; i < 1500; i++) {
    const x = (rng() - 0.5) * 500, z = (rng() - 0.5) * 500;
    if (DISTRICTS.some((d) => Math.hypot(d.x - x, d.z - z) < 34)) continue;
    const pineCountry = x < -60 && z < 0;
    if (rng() < (pineCountry ? 0.92 : 0.55)) tree(m, x, z, pineCountry || rng() > 0.6);
    else if (rng() > 0.55) { const y = terrainHeight(x, z); if (y > WATER_LEVEL) m.sphere(x, y + 0.7, z, 0.8 + rng() * 1.6, PALETTE.rock, 0.7); }
    else { const y = terrainHeight(x, z); if (y > WATER_LEVEL) m.cone(x, y, z, 0.7, 1.6, pick([PALETTE.coral, PALETTE.gold, hexColor("#e88ca0")]), 5); }
  }
  for (let i = 0; i < 26; i++) { // clouds: fat low-poly puffs over the rim
    const x = (rng() - 0.5) * 620, z = (rng() - 0.5) * 620, y = 86 + rng() * 34;
    for (let j = 0; j < 4; j++) m.sphere(x + j * 9 - 13, y + rng() * 3, z + rng() * 6, 8 + rng() * 7, shade(PALETTE.white, 0.99), 0.52);
  }
  for (let i = 0; i < 130; i++) { // wheat tufts in the mill fields
    const x = 45 + rng() * 130, z = 70 + rng() * 120, y = terrainHeight(x, z);
    m.cone(x, y, z, 0.9, 2.6, PALETTE.wheat, 5);
  }
}

export function buildStaticWorld() {
  const m = new MeshBuilder();
  buildTerrain(m); buildRoads(m); buildDistricts(m);
  for (const lm of LANDMARKS) buildLandmark(m, lm);
  buildNature(m);
  return m;
}
