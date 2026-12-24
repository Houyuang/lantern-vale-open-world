// Career systems: contract chain, weather fronts that reprice routes,
// upgrades, badges, persistent save, and synthesized audio (no assets).
// The four systems cross on one decision: route × ride × weather × kit.
import { CONTRACTS, UPGRADES, BADGES, WEATHER_FRONTS, districtById } from "./world-data.js";

const SAVE_KEY = "lantern-vale-save-v1";

export class Career {
  constructor() {
    this.coins = 140; this.rank = 1; this.contractIndex = 6; // start mid-career, Day 1
    this.done = new Set([1, 2, 3, 4, 5, 6]);
    this.owned = new Set(["Trail Boots-1", "Storm Lantern-1"]);
    this.badges = new Set([1, 4, 5, 8, 11, 14, 17, 18, 22]);
    this.discovered = new Set(["port", "market", "mill"]);
    this.beaconsLit = new Set(["port", "market"]);
    this.load();
  }
  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY); if (!raw) return;
      const s = JSON.parse(raw);
      this.coins = s.coins ?? this.coins; this.rank = s.rank ?? this.rank;
      this.contractIndex = s.contractIndex ?? this.contractIndex;
      this.done = new Set(s.done ?? []); this.owned = new Set(s.owned ?? []);
      this.badges = new Set(s.badges ?? []); this.discovered = new Set(s.discovered ?? []);
      this.beaconsLit = new Set(s.beaconsLit ?? []);
    } catch { /* fresh career */ }
  }
  save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        coins: this.coins, rank: this.rank, contractIndex: this.contractIndex,
        done: [...this.done], owned: [...this.owned], badges: [...this.badges],
        discovered: [...this.discovered], beaconsLit: [...this.beaconsLit],
      }));
    } catch { /* private mode: career still plays */ }
  }
  get contract() { return CONTRACTS[this.contractIndex % CONTRACTS.length]; }
  completeContract(weather) {
    const c = this.contract;
    const pay = Math.round(c.pay * weather.pay);
    this.coins += pay; this.done.add(c.id);
    this.beaconsLit.add(c.to);
    if (weather.id === "fog") this.badges.add(2);
    if (weather.id === "rain") this.badges.add(11);
    if (weather.id === "wind") this.badges.add(12);
    if (c.kind === "race") this.badges.add(9);
    if (this.done.size % 6 === 0) this.rank = Math.min(7, this.rank + 1);
    this.contractIndex += 1;
    this.save();
    return pay;
  }
  buy(upgrade) {
    if (this.owned.has(upgrade.id) || this.coins < upgrade.cost) return false;
    this.coins -= upgrade.cost; this.owned.add(upgrade.id); this.save();
    return true;
  }
  has(track, level = 1) { return this.owned.has(`${track}-${level}`); }
  rankTitle() { return ["", "Wayfarer", "Runner", "Pathfinder", "Storm Courier", "Beacon Keeper", "Vale Master", "Lantern Legend"][this.rank]; }
}

export class WeatherCycle {
  constructor() { this.index = 0; this.timer = 150; this.nextIn = 150; }
  get front() { return WEATHER_FRONTS[this.index]; }
  get next() { return WEATHER_FRONTS[(this.index + 1) % WEATHER_FRONTS.length]; }
  update(dt) {
    this.timer -= dt;
    if (this.timer <= 0) { this.index = (this.index + 1) % WEATHER_FRONTS.length; this.timer = 150; return true; }
    return false;
  }
  force(id) { const i = WEATHER_FRONTS.findIndex((f) => f.id === id); if (i >= 0) { this.index = i; this.timer = 150; } }
  describe() {
    const f = this.front;
    return `${f.name} · grip ${Math.round(f.grip * 100)}% · pay ×${f.pay.toFixed(2).replace(/0$/, "")}`;
  }
}

export function contractRouteText(contract) {
  return `ROUTE · ${districtById(contract.from).name} → ${districtById(contract.to).name}`;
}

// Tiny WebAudio synth: pickup chime, delivery fanfare, engine hum, rain
// noise. Created on first user gesture; silent in screenshots.
export class SoundBank {
  constructor() { this.ctx = null; this.engine = null; }
  unlock() {
    if (this.ctx) { this.ctx.resume(); return; }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.32;
      this.master.connect(this.ctx.destination);
    } catch { this.ctx = null; }
  }
  tone(freq, dur = 0.16, type = "sine", gain = 0.5, slide = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, osc = this.ctx.createOscillator(), g = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g); g.connect(this.master); osc.start(t); osc.stop(t + dur);
  }
  pickup() { this.tone(880, 0.12, "triangle", 0.5); setTimeout(() => this.tone(1320, 0.18, "triangle", 0.45), 70); }
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.34, "triangle", 0.55), i * 110)); }
  thud() { this.tone(90, 0.2, "sine", 0.8, -40); }
  splash() { this.tone(320, 0.25, "sine", 0.3, -180); }
  setEngine(speedNorm, riding) {
    if (!this.ctx) return;
    if (riding && !this.engine) {
      this.engine = this.ctx.createOscillator(); this.engineGain = this.ctx.createGain();
      this.engine.type = "sawtooth"; this.engineGain.gain.value = 0.0;
      const filter = this.ctx.createBiquadFilter(); filter.type = "lowpass"; filter.frequency.value = 420;
      this.engine.connect(filter); filter.connect(this.engineGain); this.engineGain.connect(this.master);
      this.engine.start();
    }
    if (this.engine) {
      this.engine.frequency.value = 55 + speedNorm * 130;
      this.engineGain.gain.value = riding ? 0.05 + speedNorm * 0.1 : 0;
    }
  }
}

export { UPGRADES, BADGES };
