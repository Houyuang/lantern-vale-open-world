// Dynamic actors drawn into the per-frame merged mesh: the courier (with
// walk swing, squash on landing, lantern in hand), three rides, wandering
// townsfolk, the rival courier, birds, pickup particles and the route
// beacon that pulls the eye to the contract target.
import { terrainHeight, shade, hexColor, PALETTE } from "./geometry.js";

const SKIN = hexColor("#f2b98a"), COAT = hexColor("#12808a"), SCARF = hexColor("#ff6b4a"),
      PANTS = hexColor("#3d5a6c"), BOOTS = hexColor("#5a3a22"), HAT = hexColor("#ffb340");

export function drawCourier(m, x, z, yaw, walkPhase, speedNorm, airY = 0, squash = 1) {
  const y = Math.max(terrainHeight(x, z), -2.2) + airY;
  const swing = Math.sin(walkPhase) * (0.25 + speedNorm * 0.75);
  const bob = Math.abs(Math.sin(walkPhase)) * 0.14 * speedNorm;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const L = (lx, ly, lz) => [x + lx * c - lz * s, y + ly, z + lx * s + lz * c];
  const limb = (lx, ly, lz, w, h, d, color, tilt) => {
    const p = L(lx, ly, lz + tilt);
    m.box(p[0], p[1], p[2], w, h, d, color, yaw);
  };
  // Blob shadow keeps the character grounded at any camera height.
  m.cylinder(x, Math.max(terrainHeight(x, z), -2.2) + 0.06, z, 0.95, 0.05, shade(PALETTE.grass, 0.55), 10);
  limb(-0.34, 0, swing * 0.55, 0.42, 1.25 * squash, 0.46, PANTS, 0);
  limb(0.34, 0, -swing * 0.55, 0.42, 1.25 * squash, 0.46, PANTS, 0);
  limb(-0.34, 0, swing * 0.55 + 0.18, 0.46, 0.3, 0.72, BOOTS, 0);
  limb(0.34, 0, -swing * 0.55 + 0.18, 0.46, 0.3, 0.72, BOOTS, 0);
  const torsoY = y + 1.22 * squash + bob;
  m.box(x, torsoY, z, 1.15, 1.35 * squash, 0.72, COAT, yaw);
  m.box(x, torsoY + 1.18 * squash, z, 1.3, 0.34, 0.85, SCARF, yaw); // scarf ring
  const scarfTail = L(0, 0, -0.75 - speedNorm * 0.5);
  m.box(scarfTail[0], torsoY + 0.72, scarfTail[2], 0.5, 0.95, 0.16, SCARF, yaw);
  limb(-0.78, torsoY - y + 0.25, -swing * 0.5, 0.36, 1.15, 0.4, COAT, 0);
  limb(0.78, torsoY - y + 0.25, swing * 0.5, 0.36, 1.15, 0.4, COAT, 0);
  const headY = torsoY + 1.52 * squash;
  m.sphere(x, headY + 0.52, z, 0.56, SKIN, 1.05);
  const face = L(0, 0, 0.5);
  m.box(face[0], headY + 0.42, face[2], 0.62, 0.2, 0.14, PALETTE.ink, yaw); // eyes band
  m.cylinder(x, headY + 0.92, z, 0.86, 0.16, HAT, 10);
  m.cylinder(x, headY + 1.02, z, 0.54, 0.52, HAT, 10);
  const pack = L(0, 0, -0.62);
  m.box(pack[0], torsoY + 0.28, pack[2], 0.95, 1.1, 0.45, hexColor("#e8a13a"), yaw); // parcel satchel
  m.box(pack[0], torsoY + 0.78, pack[2], 0.7, 0.5, 0.5, PALETTE.cream, yaw);
  const hand = L(1.05, 0, swing * 0.5 + 0.25);
  m.box(hand[0], torsoY + 0.02, hand[2], 0.42, 0.62, 0.42, PALETTE.gold, yaw); // hand lantern
  m.sphere(hand[0], torsoY + 0.34, hand[2], 0.3, hexColor("#ffe9a8"), 1.2);
}

export function drawRide(m, ride, x, z, yaw, speedNorm, time) {
  const y = Math.max(terrainHeight(x, z), -2.2);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const L = (lx, ly, lz) => [x + lx * c - lz * s, y + ly, z + lx * s + lz * c];
  const part = (lx, ly, lz, w, h, d, color) => { const p = L(lx, ly, lz); m.box(p[0], p[1], p[2], w, h, d, color, yaw); };
  if (ride === "scooter") {
    part(0, 0.55, 0, 0.9, 0.7, 2.9, PALETTE.coral);
    part(0, 1.2, -0.7, 1.0, 0.35, 1.3, PALETTE.ink);
    part(0, 1.35, 1.15, 0.24, 1.25, 0.24, PALETTE.slate);
    part(0, 2.45, 1.15, 1.5, 0.18, 0.18, PALETTE.ink);
    part(0, 2.0, 1.42, 0.55, 0.55, 0.2, hexColor("#ffe9a8"));
    part(0, 1.3, -1.75, 1.25, 1.15, 0.9, hexColor("#e8a13a")); // delivery crate
    for (const lz of [1.35, -1.35]) { const p = L(0, 0.55, lz); m.cylinder(p[0] - 0.3 * c, p[1] - 0.55, p[2] - 0.3 * s, 0.55, 0.0, PALETTE.ink, 10); m.sphere(p[0], p[1], p[2], 0.58, PALETTE.ink, 1); }
  } else if (ride === "cart") {
    part(0, 0.9, 0, 2.6, 1.0, 4.4, hexColor("#b07a45"));
    part(0, 1.9, -0.4, 2.4, 0.3, 3.2, PALETTE.teal);
    for (const [lx, lz] of [[-1.15, 1.5], [1.15, 1.5], [-1.15, -1.5], [1.15, -1.5]]) {
      const p = L(lx, 0.85, lz); m.sphere(p[0], p[1], p[2], 0.85, PALETTE.trunk, 1);
    }
    for (let i = 0; i < 4; i++) part(-0.7 + (i % 2) * 1.4, 1.9, -1.3 + Math.floor(i / 2) * 1.5, 1.15, 1.0, 1.15, i % 2 ? PALETTE.cream : PALETTE.gold);
    part(0, 2.2, 1.9, 2.2, 0.24, 0.24, PALETTE.ink);
    const lamp = L(1.3, 3.1 + Math.sin(time * 6) * 0.08, 1.9);
    m.sphere(lamp[0], lamp[1], lamp[2], 0.42, PALETTE.gold, 1.2);
  } else { // skiff
    const bobY = Math.sin(time * 1.8) * 0.16;
    part(0, 0.1 + bobY, 0, 2.2, 1.0, 5.6, PALETTE.teal);
    part(0, 1.05 + bobY, 2.2, 1.7, 0.7, 1.6, PALETTE.coral);
    part(0, 1.1 + bobY, -0.6, 1.8, 0.24, 2.6, PALETTE.cream);
    const mast = L(0, 1.2 + bobY, 0.4);
    m.cylinder(mast[0], mast[1], mast[2], 0.14, 5.6, PALETTE.trunk, 6);
    const a = L(0, 6.4 + bobY, 0.4), b = L(0, 1.7 + bobY, 0.4), cc = L(2.6, 1.7 + bobY, -0.6);
    m.tri(a, b, cc, PALETTE.white);
    m.tri(a, cc, L(-2.2, 1.7 + bobY, -0.4), shade(PALETTE.white, 0.9));
  }
}

export function drawTownsfolk(m, folk, time) {
  for (const f of folk) {
    const y = Math.max(terrainHeight(f.x, f.z), -2.2);
    const bob = Math.abs(Math.sin(time * 5 + f.seed)) * 0.09;
    m.cylinder(x0(f.x), y + 0.04, f.z, 0.7, 0.05, shade(PALETTE.grass, 0.6), 8);
    m.box(f.x, y + bob, f.z, 0.85, 1.7, 0.6, f.color, f.yaw);
    m.sphere(f.x, y + 2.15 + bob, f.z, 0.44, SKIN, 1.05);
    m.cylinder(f.x, y + 2.5 + bob, f.z, 0.62, 0.14, f.hat, 8);
    if (f.crate) m.box(f.x, y + 2.9 + bob, f.z, 0.9, 0.8, 0.9, PALETTE.trunk, f.yaw);
  }
  function x0(v) { return v; }
}

export function drawRival(m, x, z, yaw, time) {
  drawRide(m, "scooter", x, z, yaw, 0.8, time);
  const y = Math.max(terrainHeight(x, z), -2.2);
  m.box(x, y + 1.7, z, 1.0, 1.2, 0.65, PALETTE.plum, yaw);
  m.sphere(x, y + 3.35, z, 0.52, SKIN, 1.05);
  m.cylinder(x, y + 3.72, z, 0.78, 0.16, PALETTE.plum, 9);
  m.sphere(x, y + 5.1 + Math.sin(time * 4) * 0.25, z, 0.5, PALETTE.plum, 1.15); // rival marker
}

export function drawBeacon(m, x, z, time, color = PALETTE.gold) {
  const y = Math.max(terrainHeight(x, z), -2.2);
  const pulse = 1 + Math.sin(time * 3.2) * 0.16;
  m.cylinder(x, y, z, 2.6 * pulse, 0.35, color, 14, 2.6 * pulse);
  m.cylinder(x, y, z, 0.55, 30, shade(color, 1.15), 8, 0.12);
  m.sphere(x, y + 6.4 + Math.sin(time * 2.4) * 0.8, z, 1.25, color, 1.3);
  for (let i = 0; i < 5; i++) {
    const a = time * 1.6 + i * (Math.PI * 2 / 5);
    m.sphere(x + Math.cos(a) * 3.4, y + 2.2 + Math.sin(time * 3 + i) * 0.7, z + Math.sin(a) * 3.4, 0.42, color, 1.2);
  }
}

export function drawBirds(m, time) {
  for (let i = 0; i < 14; i++) {
    const a = time * 0.05 + i * 0.9, r = 90 + (i % 5) * 34;
    const x = Math.cos(a) * r, z = Math.sin(a) * r - 20, y = 52 + Math.sin(time + i) * 4 + (i % 3) * 7;
    const flap = Math.sin(time * 7 + i * 2) * 0.85;
    m.tri([x, y, z], [x - 2.2, y + flap, z - 0.7], [x + 0.4, y, z + 1.1], PALETTE.white);
    m.tri([x, y, z], [x + 0.4, y, z + 1.1], [x + 2.2, y + flap, z - 0.7], shade(PALETTE.white, 0.88));
  }
}

export function drawParticles(m, particles) {
  for (const p of particles) {
    const s = p.size * Math.max(0.15, p.life / p.maxLife);
    m.box(p.x, p.y, p.z, s, s, s, p.color, p.spin);
  }
}
