// HUD: minimap that matches the world (same road graph, same districts),
// full map panel, contract board, upgrade shop and badge wall. These are
// the gearbox screens: choose before the run, collect after it.
import { DISTRICTS, ROADS, LANDMARKS, CONTRACTS, UPGRADES, BADGES, WORLD_SIZE } from "./world-data.js";

const $ = (id) => document.getElementById(id);

export function drawMinimap(canvas, player, target, yaw) {
  const ctx = canvas.getContext("2d"), S = canvas.width, half = WORLD_SIZE / 2;
  const px = (x) => ((x + half) / WORLD_SIZE) * S, pz = (z) => ((z + half) / WORLD_SIZE) * S;
  ctx.fillStyle = "#8fce6e"; ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = "#2fa8c9"; // Mirror Lake + harbour water
  ctx.beginPath(); ctx.ellipse(px(168), pz(-28), 24, 31, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(px(-205), pz(185), 34, 26, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#e8c85a"; ctx.fillRect(px(45), pz(70), px(175) - px(45), pz(190) - pz(70)); // wheat
  ctx.fillStyle = "#3d8a52"; ctx.fillRect(0, pz(-190), px(-55), pz(10) - pz(-190)); // pine country
  ctx.strokeStyle = "#c9a86a"; ctx.lineWidth = 4; ctx.lineCap = "round";
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach(([x, z], i) => i ? ctx.lineTo(px(x), pz(z)) : ctx.moveTo(px(x), pz(z)));
    ctx.stroke();
  }
  // Route line to the contract target: dashed gold, unmissable.
  ctx.strokeStyle = "#ff8a3d"; ctx.lineWidth = 3.4; ctx.setLineDash([7, 5]);
  ctx.beginPath(); ctx.moveTo(px(player.x), pz(player.z)); ctx.lineTo(px(target.x), pz(target.z)); ctx.stroke();
  ctx.setLineDash([]);
  for (const d of DISTRICTS) {
    ctx.fillStyle = d.color; ctx.strokeStyle = "#123c4d"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px(d.x), pz(d.z), 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = "#c2501e";
  ctx.beginPath(); ctx.arc(px(target.x), pz(target.z), 6 + Math.sin(performance.now() / 240) * 2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.4; ctx.stroke();
  // Player arrow.
  ctx.save(); ctx.translate(px(player.x), pz(player.z)); ctx.rotate(-yaw);
  ctx.fillStyle = "#123c4d"; ctx.strokeStyle = "#ffd98a"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8); ctx.closePath();
  ctx.fill(); ctx.stroke(); ctx.restore();
  ctx.fillStyle = "#123c4d"; ctx.font = "900 15px Trebuchet MS"; ctx.fillText("N ↑", 12, 22);
}

export function toast(text, ms = 2600) {
  const el = $("toast"); el.textContent = text; el.classList.add("show");
  clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("show"), ms);
}

export function showPanel(kind, career, weather) {
  const panel = $("panel");
  if (!kind) { panel.hidden = true; return; }
  panel.hidden = false;
  if (kind === "map") {
    panel.innerHTML = `<h2>🗺 Lantern Vale — 7 districts, one valley</h2>
      <div class="sub">Gold dashes are your contract route. Weather now: ${weather.describe()} · next front ${weather.next.name} reprices every road.</div>
      <canvas id="bigmap" width="1060" height="452"></canvas>
      <div class="panel-grid" style="margin-top:14px">${DISTRICTS.map((d) =>
        `<div class="panel-card ${career.beaconsLit.has(d.id) ? "done" : ""}"><span class="tag">${career.beaconsLit.has(d.id) ? "🏮 BEACON LIT" : "○ BEACON DARK"}</span><br><b>${d.name}</b><p>${d.note}</p></div>`).join("")}</div>`;
    drawBigMap($("bigmap"));
  } else if (kind === "contracts") {
    panel.innerHTML = `<h2>📦 Contract board — 36 in the career</h2>
      <div class="sub">Rank ${career.rank} · ${career.rankTitle()} · ${career.done.size} delivered · weather pay ×${weather.front.pay} right now. Sawtooth difficulty: calm, turning, front inbound.</div>
      <div class="panel-grid">${CONTRACTS.slice(0, 12).map((c) =>
        `<div class="panel-card ${career.done.has(c.id) ? "done" : c.id === career.contract.id ? "" : "locked"}">
         <span class="tag">#${c.id} · ${c.kind.toUpperCase()} · ${c.risk.toUpperCase()}</span><br><b>${c.title}</b>
         <p>◉ ${c.pay} lanterns · ~${c.minutes} min · ${career.done.has(c.id) ? "✓ delivered" : c.id === career.contract.id ? "◆ active now" : "locked by rank"}</p></div>`).join("")}</div>`;
  } else if (kind === "upgrades") {
    panel.innerHTML = `<h2>⚙ Upgrade your kit — 18 pieces</h2>
      <div class="sub">◉ ${career.coins} lanterns in hand. Every piece changes a route decision: boots for shortcuts, tires for rain, lantern for fog.</div>
      <div class="panel-grid">${UPGRADES.map((u) =>
        `<div class="panel-card ${career.owned.has(u.id) ? "done" : career.coins >= u.cost ? "" : "locked"}">
         <span class="tag">${u.icon} LEVEL ${u.level}</span><br><b>${u.name} ${"●".repeat(u.level)}${"○".repeat(3 - u.level)}</b>
         <p>${u.effect} · ${career.owned.has(u.id) ? "✓ owned" : `◉ ${u.cost}`}</p></div>`).join("")}</div>`;
  } else if (kind === "badges") {
    panel.innerHTML = `<h2>🏅 Badge wall — ${career.badges.size} / 24 earned</h2>
      <div class="sub">Badges pay for brave routes: fog, rain and wind deliveries earn their own marks.</div>
      <div class="panel-grid">${BADGES.map((b) =>
        `<div class="panel-card ${career.badges.has(b.id) ? "done" : "locked"}">
         <span class="tag">${career.badges.has(b.id) ? "🏅 EARNED" : "○ LOCKED"}</span><br><b>${b.name}</b><p>${b.hint}</p></div>`).join("")}</div>`;
  }
}

function drawBigMap(canvas) {
  const ctx = canvas.getContext("2d"), W = canvas.width, H = canvas.height, half = WORLD_SIZE / 2;
  const px = (x) => ((x + half) / WORLD_SIZE) * W, pz = (z) => ((z + half) / WORLD_SIZE) * H;
  ctx.fillStyle = "#8fce6e"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#2fa8c9";
  ctx.beginPath(); ctx.ellipse(px(168), pz(-28), 92, 118, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(px(-208), pz(190), 110, 80, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#e8c85a"; ctx.fillRect(px(45), pz(70), px(178) - px(45), pz(192) - pz(70));
  ctx.fillStyle = "#3d8a52"; ctx.fillRect(0, pz(-195), px(-52), pz(12) - pz(-195));
  ctx.fillStyle = "#a8c6d8"; // rim mountains
  for (let i = 0; i < 46; i++) {
    const a = i / 46 * Math.PI * 2, x = Math.cos(a) * 248, z = Math.sin(a) * 248;
    ctx.beginPath(); ctx.moveTo(px(x) - 20, pz(z) + 14); ctx.lineTo(px(x), pz(z) - 24); ctx.lineTo(px(x) + 20, pz(z) + 14); ctx.fill();
  }
  ctx.strokeStyle = "#c9a86a"; ctx.lineWidth = 7; ctx.lineCap = "round";
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach(([x, z], i) => i ? ctx.lineTo(px(x), pz(z)) : ctx.moveTo(px(x), pz(z)));
    ctx.stroke();
  }
  ctx.font = "900 19px Trebuchet MS";
  for (const d of DISTRICTS) {
    ctx.fillStyle = d.color; ctx.strokeStyle = "#123c4d"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(px(d.x), pz(d.z), 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#123c4d"; ctx.fillText(d.name, px(d.x) + 18, pz(d.z) + 6);
  }
  ctx.font = "800 14px Trebuchet MS"; ctx.fillStyle = "#40565f";
  for (const lm of LANDMARKS) ctx.fillText("◆ " + lm.name, px(lm.x) + 8, pz(lm.z) - 8);
}
