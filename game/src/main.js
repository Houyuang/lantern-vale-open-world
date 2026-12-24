// Lantern Vale — main loop. Third-person open world: cross seven districts
// on foot or by scooter/cart/skiff, run a 36-contract courier career while
// weather fronts reprice every route, and relight the district beacons.
// Juice stack: ≤50ms input response, squash-and-stretch, trauma camera
// shake, speed FOV, pickup bursts, floating pay, synthesized audio.
import { Renderer } from "./renderer.js";
import { buildStaticWorld } from "./world-build.js";
import { MeshBuilder, terrainHeight, WATER_LEVEL, PALETTE, hexColor } from "./geometry.js";
import { drawCourier, drawRide, drawTownsfolk, drawRival, drawBeacon, drawBirds, drawParticles } from "./actors.js";
import { Career, WeatherCycle, SoundBank, contractRouteText } from "./systems.js";
import { DISTRICTS, RIDES, nearestDistrict, districtById } from "./world-data.js";
import { drawMinimap, showPanel, toast } from "./hud.js";

const $ = (id) => document.getElementById(id);
const canvas = $("gl");
const renderer = new Renderer(canvas);
const staticWorld = buildStaticWorld();
renderer.uploadStatic(staticWorld);

const career = new Career();
const weather = new WeatherCycle();
const sound = new SoundBank();

const state = {
  started: false, time: 0, dayMinutes: 9 * 60 + 12,
  player: { x: -138, z: 138, yaw: 2.25, vx: 0, vz: 0, airY: 0, vy: 0, walkPhase: 0, stamina: 1, squash: 1 },
  ride: null, // null = on foot; else ride id, vehicle follows player
  vehicles: [
    { id: "scooter", x: -132, z: 132, yaw: 2.2 },
    { id: "cart", x: -30, z: 62, yaw: 0.6 },
    { id: "skiff", x: 128, z: -14, yaw: -1.2 },
  ],
  camYaw: 2.25, camPitch: 0.34, camDist: 26, fovKick: 0, trauma: 0, hitstop: 0,
  particles: [], panel: null, district: "port", target: null, carrying: true,
  rival: { t: 0.32 }, keys: new Set(), shotMode: null,
};

// Townsfolk wander their home districts; the rival courier laps the road
// ring so the world always has a live opponent in it.
const folk = [];
{
  const colors = ["#ff6b4a", "#12808a", "#e8a13a", "#7a4a8c", "#3d7a5c", "#d95f43"].map(hexColor);
  let seed = 7;
  for (const d of DISTRICTS) for (let i = 0; i < 5; i++) {
    seed = (seed * 16807) % 2147483647;
    folk.push({ x: d.x + (seed % 41) - 20, z: d.z + ((seed >> 4) % 41) - 20, yaw: seed % 6.28,
      home: d, seed: seed % 10, color: colors[seed % colors.length], hat: colors[(seed >> 3) % colors.length], crate: i === 0 });
  }
}
const RIVAL_RING = [[-150,150],[-40,70],[60,20],[118,-18],[150,-30],[165,60],[140,150],[90,130],[25,105],[-95,118]];
function rivalPos(t) {
  const n = RIVAL_RING.length, ft = (t % 1) * n, i = Math.floor(ft), f = ft - i;
  const [x1, z1] = RIVAL_RING[i], [x2, z2] = RIVAL_RING[(i + 1) % n];
  return { x: x1 + (x2 - x1) * f, z: z1 + (z2 - z1) * f, yaw: Math.atan2(x2 - x1, z2 - z1) };
}

function contractTarget() {
  const c = career.contract;
  return districtById(state.carrying ? c.to : c.from);
}
function refreshQuestCard() {
  const c = career.contract, target = contractTarget();
  state.target = target;
  $("quest-no").textContent = `${c.id} / 36`;
  $("quest-title").textContent = state.carrying ? c.title : `Pick up the parcel in ${districtById(c.from).name}`;
  $("quest-body").textContent = `${c.kind.toUpperCase()} · ${c.risk} · about ${c.minutes} min. ${weather.front.name} pays ×${weather.front.pay} right now; the next front (${weather.next.name}) reprices this route.`;
  $("quest-pay").textContent = `◉ ${Math.round(c.pay * weather.front.pay)}`;
  $("route-label").textContent = contractRouteText(c);
  $("career-chip").textContent = `Courier Rank ${career.rank} · ${career.rankTitle()} · ${career.done.size}/36 delivered`;
  $("coin-chip").textContent = `◉ ${career.coins} lanterns`;
  $("weather-chip").textContent = weather.describe();
  $("district-stats").textContent = `Discovery ${career.discovered.size}/7 districts · ${career.badges.size}/24 badges · beacons ${career.beaconsLit.size}/7 lit`;
}
function burst(x, y, z, color, count = 22, power = 6) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, v = (0.4 + Math.random()) * power;
    state.particles.push({ x, y, z, vx: Math.cos(a) * v, vy: 3 + Math.random() * 5, vz: Math.sin(a) * v,
      life: 0.9, maxLife: 0.9, size: 0.42, color, spin: Math.random() * 3 });
  }
}

const SHOTS = {
  // Deterministic screenshot poses: real renders of this same code.
  1: { x: 30, z: 100, yaw: 1.14, camYaw: 1.14, camPitch: 0.24, camDist: 20, ride: "scooter", weather: "clear", panel: null, minutes: 9 * 60 + 12 },
  2: { x: -112, z: 126, yaw: 2.0, camYaw: 2.0, camPitch: 0.22, camDist: 19, ride: null, weather: "clear", panel: null, minutes: 12 * 60 + 5 },
  3: { x: 92, z: -2, yaw: 2.35, camYaw: 2.35, camPitch: 0.26, camDist: 21, ride: "scooter", weather: "rain", panel: null, minutes: 17 * 60 + 40 },
  4: { x: 96, z: 108, yaw: 0.9, camYaw: 0.9, camPitch: 0.42, camDist: 34, ride: "cart", weather: "wind", panel: "map", minutes: 15 * 60 + 20 },
};
function applyShot(n) {
  const s = SHOTS[n]; if (!s) return;
  state.shotMode = n; state.started = true;
  $("title-screen").style.display = "none";
  Object.assign(state.player, { x: s.x, z: s.z, yaw: s.yaw, vx: 0, vz: 0 });
  state.camYaw = s.camYaw; state.camPitch = s.camPitch; state.camDist = s.camDist;
  state.dayMinutes = s.minutes;
  weather.force(s.weather);
  state.ride = s.ride;
  if (s.ride) { const v = state.vehicles.find((v) => v.id === s.ride); v.x = s.x; v.z = s.z; v.yaw = s.yaw; }
  state.time = 42 + n * 3.7; // lively birds, beacon pulse, folk mid-stride
  const nd = nearestDistrict(s.x, s.z); state.district = nd.id;
  $("district-name").textContent = nd.name; $("district-note").textContent = nd.note;
  refreshQuestCard();
  $("clock-chip").textContent = `Day 1 · ${String(Math.floor(s.minutes/60)).padStart(2,"0")}:${String(s.minutes%60).padStart(2,"0")}`;
  if (s.panel) { state.panel = s.panel; showPanel(s.panel, career, weather); }
}

function startGame() {
  if (state.started) return;
  state.started = true;
  $("title-screen").style.display = "none";
  sound.unlock();
  toast("🏮 Contract 7: deliver the tide charts to Gullwatch Light");
  refreshQuestCard();
}
$("start-btn").addEventListener("click", startGame);

addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  state.keys.add(k);
  if (!state.started && (k === "enter" || k === " ")) startGame();
  if (k === "e") toggleRide();
  if (k === "f") interact();
  if (k === " ") { e.preventDefault(); jump(); }
  const panels = { m: "map", c: "contracts", b: "upgrades", p: "badges" };
  if (panels[k]) {
    state.panel = state.panel === panels[k] ? null : panels[k];
    showPanel(state.panel, career, weather);
  }
  if (k === "escape") { state.panel = null; showPanel(null, career, weather); }
});
addEventListener("keyup", (e) => state.keys.delete(e.key.toLowerCase()));
let dragging = false, lastMX = 0, lastMY = 0;
canvas.addEventListener("pointerdown", (e) => { dragging = true; lastMX = e.clientX; lastMY = e.clientY; sound.unlock(); });
addEventListener("pointerup", () => dragging = false);
addEventListener("pointermove", (e) => {
  if (!dragging) return;
  state.camYaw -= (e.clientX - lastMX) * 0.005;
  state.camPitch = Math.min(1.15, Math.max(0.06, state.camPitch + (e.clientY - lastMY) * 0.004));
  lastMX = e.clientX; lastMY = e.clientY;
});
addEventListener("wheel", (e) => { state.camDist = Math.min(64, Math.max(12, state.camDist + Math.sign(e.deltaY) * 3)); });

function nearestVehicle() {
  let best = null, bestD = 7;
  for (const v of state.vehicles) {
    const d = Math.hypot(v.x - state.player.x, v.z - state.player.z);
    if (d < bestD) { bestD = d; best = v; }
  }
  return best;
}
function toggleRide() {
  if (!state.started) return;
  if (state.ride) {
    const v = state.vehicles.find((v) => v.id === state.ride);
    v.x = state.player.x; v.z = state.player.z; v.yaw = state.player.yaw;
    state.ride = null; toast("On foot — shortcuts open up");
  } else {
    const v = nearestVehicle();
    if (v) {
      state.ride = v.id;
      toast(`🛵 Riding the ${RIDES.find((r) => r.id === v.id).name}`);
      burst(state.player.x, terrainHeight(state.player.x, state.player.z) + 1.5, state.player.z, PALETTE.gold, 14, 4);
      sound.pickup();
    }
  }
}
function jump() {
  const p = state.player;
  if (!state.ride && p.airY <= 0.01) { p.vy = 8.5; p.squash = 1.14; }
}
function interact() {
  const target = contractTarget(), p = state.player;
  if (Math.hypot(target.x - p.x, target.z - p.z) > 16) return;
  if (!state.carrying) {
    state.carrying = true; sound.pickup();
    toast(`📦 Parcel aboard — to ${districtById(career.contract.to).name}!`);
    burst(p.x, terrainHeight(p.x, p.z) + 2.4, p.z, PALETTE.gold, 26, 6);
  } else {
    const pay = career.completeContract(weather.front);
    state.carrying = false; state.hitstop = 0.07; state.trauma = Math.min(1, state.trauma + 0.35);
    sound.fanfare();
    toast(`🏮 Delivered! +◉ ${pay} · beacon lit in ${target.name}`);
    burst(target.x, terrainHeight(target.x, target.z) + 9, target.z, hexColor(target.color), 60, 10);
  }
  refreshQuestCard();
}

function update(dt) {
  state.time += dt;
  state.dayMinutes += dt * 2.2; // a vale day in ~11 real minutes
  if (weather.update(dt)) { toast(`${weather.front.name} front lands — routes repriced`); refreshQuestCard(); }
  const p = state.player, keys = state.keys;
  const rideDef = state.ride ? RIDES.find((r) => r.id === state.ride) : null;
  const inWater = terrainHeight(p.x, p.z) < WATER_LEVEL - 0.4;
  let topSpeed = rideDef ? rideDef.topSpeed : 11.5;
  if (!rideDef && career.has("Trail Boots")) topSpeed *= 1.12;
  if (rideDef?.id === "scooter" && career.has("Scooter Engine")) topSpeed *= 1.15;
  if (inWater && state.ride !== "skiff") topSpeed *= 0.42; // wading is slow; the skiff owns water
  if (state.ride === "skiff" && !inWater) topSpeed *= 0.3;
  const sprinting = keys.has("shift") && p.stamina > 0.02 && !rideDef;
  if (sprinting) { topSpeed *= 1.65; p.stamina = Math.max(0, p.stamina - dt * 0.3); }
  else p.stamina = Math.min(1, p.stamina + dt * 0.16);

  // Camera-relative WASD; input shows on screen within one frame (≤50ms).
  let ix = 0, iz = 0;
  if (keys.has("w") || keys.has("arrowup")) iz += 1;
  if (keys.has("s") || keys.has("arrowdown")) iz -= 1;
  if (keys.has("a") || keys.has("arrowleft")) ix -= 1;
  if (keys.has("d") || keys.has("arrowright")) ix += 1;
  const grip = weather.front.grip * (rideDef ? rideDef.grip : 1)
    * (career.has("Rain Tires") && weather.front.id === "rain" ? 1.3 : 1);
  const accel = (rideDef ? 15 : 42) * Math.min(1, grip + 0.25);
  if (ix || iz) {
    const moveYaw = state.camYaw + Math.atan2(ix, iz);
    const tx = Math.sin(moveYaw) * topSpeed, tz = Math.cos(moveYaw) * topSpeed;
    const blend = Math.min(1, dt * (rideDef ? 1.5 * grip + 0.4 : 9));
    p.vx += (tx - p.vx) * blend; p.vz += (tz - p.vz) * blend;
    let dy = moveYaw - p.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    p.yaw += dy * Math.min(1, dt * (rideDef ? 3.2 * grip : 11));
  } else {
    const drag = Math.exp(-dt * (rideDef ? 0.85 / Math.max(grip, 0.4) : 7));
    p.vx *= drag; p.vz *= drag;
  }
  // Wind front shoves riders on the high road; boots shrug it off.
  if (weather.front.wind && rideDef) p.vx += weather.front.wind * dt * 2.4;
  p.x += p.vx * dt; p.z += p.vz * dt;
  const rim = Math.hypot(p.x, p.z);
  if (rim > 252) { p.x *= 252 / rim; p.z *= 252 / rim; }
  const speed = Math.hypot(p.vx, p.vz), speedNorm = Math.min(1, speed / 26);
  p.walkPhase += dt * (3 + speed * 1.15);
  if (p.airY > 0 || p.vy > 0) {
    p.vy -= 26 * dt; p.airY += p.vy * dt;
    if (p.airY <= 0) { p.airY = 0; p.vy = 0; p.squash = 0.78; state.trauma = Math.min(1, state.trauma + 0.12); sound.thud(); }
  }
  p.squash += (1 - p.squash) * Math.min(1, dt * 10);
  if (state.ride) {
    const v = state.vehicles.find((v) => v.id === state.ride);
    v.x = p.x; v.z = p.z; v.yaw = p.yaw;
    if (speed > 9 && Math.random() < dt * 22) // dust / spray trail
      state.particles.push({ x: p.x - Math.sin(p.yaw) * 2, y: Math.max(terrainHeight(p.x, p.z), WATER_LEVEL) + 0.6,
        z: p.z - Math.cos(p.yaw) * 2, vx: -p.vx * 0.16, vy: 1.6, vz: -p.vz * 0.16,
        life: 0.7, maxLife: 0.7, size: 0.75, color: inWater ? PALETTE.white : hexColor("#d9c49a"), spin: 0 });
  }
  sound.setEngine(speedNorm, !!state.ride);
  state.fovKick += ((rideDef ? speedNorm * 0.16 : speedNorm * 0.05) - state.fovKick) * Math.min(1, dt * 4);
  state.trauma = Math.max(0, state.trauma - dt * 1.7);

  for (const f of folk) { // townsfolk amble around home
    f.yaw += Math.sin(state.time * 0.24 + f.seed * 7) * dt * 0.7;
    f.x += Math.sin(f.yaw) * dt * 1.7; f.z += Math.cos(f.yaw) * dt * 1.7;
    if (Math.hypot(f.x - f.home.x, f.z - f.home.z) > 30) f.yaw = Math.atan2(f.home.x - f.x, f.home.z - f.z);
  }
  state.rival.t += dt * 0.0042;
  for (const pt of state.particles) {
    pt.life -= dt; pt.x += pt.vx * dt; pt.z += pt.vz * dt; pt.y += pt.vy * dt; pt.vy -= 7 * dt; pt.spin += dt * 5;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);

  // District discovery + HUD readouts.
  const district = nearestDistrict(p.x, p.z);
  if (district.id !== state.district && Math.hypot(district.x - p.x, district.z - p.z) < 46) {
    state.district = district.id;
    $("district-name").textContent = district.name;
    $("district-note").textContent = district.note;
    if (!career.discovered.has(district.id)) {
      career.discovered.add(district.id);
      if (career.discovered.size === 7) career.badges.add(10);
      career.save(); toast(`🗺 Discovered ${district.name} (${career.discovered.size}/7)`);
    }
    refreshQuestCard();
  }
  const target = contractTarget();
  const dist = Math.round(Math.hypot(target.x - p.x, target.z - p.z));
  $("quest-dist").textContent = `◆ ${dist} m to ${target.name}`;
  $("quest-risk").textContent = `⚠ ${weather.next.name} front in ${Math.floor(weather.timer / 60)}:${String(Math.floor(weather.timer % 60)).padStart(2, "0")}`;
  $("route-fill").style.width = `${Math.max(4, Math.min(100, 100 - dist / 3.4))}%`;
  const hh = Math.floor(state.dayMinutes / 60) % 24, mm = Math.floor(state.dayMinutes % 60);
  $("clock-chip").textContent = `Day ${1 + Math.floor(state.dayMinutes / 1440)} · ${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  $("stamina-fill").style.width = `${p.stamina * 100}%`;
  $("speed-fill").style.width = `${speedNorm * 100}%`;
  $("speed-label").firstChild.textContent = state.ride ? `${RIDES.find((r) => r.id === state.ride).name.toUpperCase()} ` : "ON FOOT ";
  $("speed-read").textContent = `${Math.round(speed * 3.6)} km/h · ${state.ride ? "E dismount" : "E ride · Shift sprint · Space jump"} · grip ${Math.round(grip * 100)}%`;
  const bearing = Math.round(((Math.atan2(target.x - p.x, target.z - p.z) * 180 / Math.PI) + 360) % 360);
  $("compass-target").textContent = `target ${bearing}° · ${dist} m`;
  const near = state.ride ? null : nearestVehicle();
  const prompt = $("prompt");
  if (dist < 16) { prompt.style.display = "block"; prompt.textContent = state.carrying ? `F — deliver in ${target.name}` : `F — pick up the parcel in ${target.name}`; }
  else if (near) { prompt.style.display = "block"; prompt.textContent = `E — ride the ${RIDES.find((r) => r.id === near.id).name}`; }
  else prompt.style.display = "none";
  drawMinimap($("minimap"), p, target, p.yaw);
  return speedNorm;
}

function render(speedNorm) {
  const p = state.player;
  const groundY = Math.max(terrainHeight(p.x, p.z), WATER_LEVEL);
  const shake = state.trauma * state.trauma * 1.6;
  const shakeX = (Math.random() - 0.5) * shake, shakeY = (Math.random() - 0.5) * shake;
  const camX = p.x - Math.sin(state.camYaw) * Math.cos(state.camPitch) * state.camDist + shakeX;
  const camZ = p.z - Math.cos(state.camYaw) * Math.cos(state.camPitch) * state.camDist;
  const camY = groundY + 4 + Math.sin(state.camPitch) * state.camDist + shakeY;
  const lookX = p.x + Math.sin(state.camYaw) * 9, lookZ = p.z + Math.cos(state.camYaw) * 9;
  const hour = (state.dayMinutes / 60) % 24;
  const dayness = Math.max(0.14, Math.min(1, Math.sin(((hour - 6) / 12) * Math.PI)));
  const warm = Math.max(0, 1 - Math.abs(hour - 17.7) / 1.6) + Math.max(0, 1 - Math.abs(hour - 6.6) / 1.4) * 0.7;
  const front = weather.front;
  const skyTop = front.sky.map((v, i) => v * (0.35 + dayness * 0.75) + (i === 0 ? warm * 0.18 : 0));
  const horizon = front.fog.map((v, i) => Math.min(1, v * (0.45 + dayness * 0.62) + warm * [0.3, 0.13, -0.08][i]));
  const sight = front.sight * (career.has("Storm Lantern") && front.id === "fog" ? 1.4 : 1);

  const dyn = new MeshBuilder();
  const target = contractTarget();
  drawBeacon(dyn, target.x, target.z, state.time, hexColor(target.color));
  for (const v of state.vehicles) drawRide(dyn, v.id, v.x, v.z, v.yaw, v.id === state.ride ? speedNorm : 0, state.time);
  if (state.ride) { // seated courier on the ride
    const seatY = state.ride === "cart" ? 2.1 : state.ride === "skiff" ? 1.3 : 1.55;
    drawCourier(dyn, p.x, p.z, p.yaw, state.time * 2, 0.12, seatY, 0.92);
  } else {
    drawCourier(dyn, p.x, p.z, p.yaw, p.walkPhase, speedNorm, p.airY, p.squash);
  }
  drawTownsfolk(dyn, folk, state.time);
  const rival = rivalPos(state.rival.t);
  drawRival(dyn, rival.x, rival.z, rival.yaw, state.time);
  drawBirds(dyn, state.time);
  drawParticles(dyn, state.particles);
  if (weather.front.id === "rain") { // rain streaks around the camera
    for (let i = 0; i < 130; i++) {
      const rx = p.x + ((i * 37.7 + state.time * 60) % 90) - 45;
      const rz = p.z + ((i * 53.3) % 90) - 45;
      const ry = groundY + 26 - ((i * 29.1 + state.time * 55) % 26);
      dyn.box(rx, ry, rz, 0.07, 1.7, 0.07, hexColor("#cfe8f5"));
    }
  }
  renderer.render({
    camera: [camX, camY, camZ], target: [lookX, groundY + 3.2, lookZ],
    fov: 1.02 + state.fovKick, skyTop, skyHorizon: horizon, fog: horizon, sight,
    sunDir: [0.55, 0.35 + dayness * 0.75, 0.4], sunScreen: [0.55, 0.35 + warm * 0.2],
    warm, dynamicMesh: dyn,
  });
}

const shotParam = new URLSearchParams(location.search).get("shot");
if (shotParam) applyShot(Number(shotParam));
refreshQuestCard();
let last = performance.now(), speedNorm = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.09, (now - last) / 1000); last = now;
  if (state.hitstop > 0) { state.hitstop -= dt; dt *= 0.12; } // hitstop: impact you can feel
  if (state.started && !state.panel) speedNorm = update(dt);
  else if (state.started) { state.time += dt; drawMinimap($("minimap"), state.player, contractTarget(), state.player.yaw); }
  render(speedNorm);
}
requestAnimationFrame(frame);
window.__lanternVale = { state, career, weather, applyShot, startGame, vertices: staticWorld.vertexCount };
