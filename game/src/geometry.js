// Terrain height field + a tiny merged-geometry builder. The whole static
// valley (terrain, roads, houses, trees, landmarks) merges into one draw;
// actors merge into one dynamic draw per frame. No library, no assets.

export function seededRandom(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// Analytic height: rim mountains, a lake bowl in the east, a lighthouse
// headland, gentle meadow noise. Roads and districts sit on flatter ground.
export function terrainHeight(x, z) {
  const rim = Math.max(0, (Math.hypot(x, z) - 215) / 60) ** 2 * 26;
  const hills = Math.sin(x * 0.018) * Math.cos(z * 0.021) * 5.2
              + Math.sin((x + z) * 0.008) * 4.0
              + Math.cos(x * 0.045 + z * 0.03) * 1.1;
  const lake = -9 * Math.exp(-(((x - 168) / 62) ** 2 + ((z + 28) / 78) ** 2));
  const headland = 7 * Math.exp(-(((x - 196) / 46) ** 2 + ((z - 186) / 46) ** 2));
  const pineRidge = 6 * Math.exp(-(((x + 160) / 70) ** 2 + ((z + 110) / 70) ** 2));
  const domeHill = 10 * Math.exp(-(((x - 30) / 58) ** 2 + ((z + 178) / 58) ** 2));
  return hills + rim + lake + headland + pineRidge + domeHill;
}
export const WATER_LEVEL = -2.6;

export class MeshBuilder {
  constructor() { this.pos = []; this.nor = []; this.col = []; }
  tri(a, b, c, color) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1; nx /= len; ny /= len; nz /= len;
    for (const p of [a, b, c]) { this.pos.push(p[0], p[1], p[2]); this.nor.push(nx, ny, nz); this.col.push(color[0], color[1], color[2]); }
  }
  quad(a, b, c, d, color) { this.tri(a, b, c, color); this.tri(a, c, d, color); }
  // Axis-aligned or yaw-rotated box centred at (x,y,z).
  box(x, y, z, w, h, d, color, yaw = 0, shadeTop = 1.12) {
    const c = Math.cos(yaw), s = Math.sin(yaw), hw = w / 2, hd = d / 2;
    const P = (px, py, pz) => [x + px * c - pz * s, y + py, z + px * s + pz * c];
    const top = shade(color, shadeTop), side = shade(color, 0.86), dark = shade(color, 0.68);
    this.quad(P(-hw, h, -hd), P(hw, h, -hd), P(hw, h, hd), P(-hw, h, hd), top);
    this.quad(P(-hw, 0, hd), P(hw, 0, hd), P(hw, h, hd), P(-hw, h, hd), side);
    this.quad(P(hw, 0, -hd), P(-hw, 0, -hd), P(-hw, h, -hd), P(hw, h, -hd), dark);
    this.quad(P(hw, 0, hd), P(hw, 0, -hd), P(hw, h, -hd), P(hw, h, hd), shade(color, 0.78));
    this.quad(P(-hw, 0, -hd), P(-hw, 0, hd), P(-hw, h, hd), P(-hw, h, -hd), shade(color, 0.94));
  }
  // Pitched roof prism sitting on y.
  roof(x, y, z, w, h, d, color, yaw = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw), hw = w / 2, hd = d / 2;
    const P = (px, py, pz) => [x + px * c - pz * s, y + py, z + px * s + pz * c];
    this.quad(P(-hw, 0, hd), P(0, h, hd), P(0, h, -hd), P(-hw, 0, -hd), shade(color, 1.05));
    this.quad(P(0, h, hd), P(hw, 0, hd), P(hw, 0, -hd), P(0, h, -hd), shade(color, 0.8));
    this.tri(P(-hw, 0, hd), P(hw, 0, hd), P(0, h, hd), shade(color, 0.92));
    this.tri(P(hw, 0, -hd), P(-hw, 0, -hd), P(0, h, -hd), shade(color, 0.7));
  }
  cone(x, y, z, r, h, color, sides = 7) {
    for (let i = 0; i < sides; i++) {
      const a1 = (i / sides) * Math.PI * 2, a2 = ((i + 1) / sides) * Math.PI * 2;
      const tone = 0.82 + 0.3 * ((i % 3) / 2);
      this.tri([x + Math.cos(a1) * r, y, z + Math.sin(a1) * r],
               [x + Math.cos(a2) * r, y, z + Math.sin(a2) * r],
               [x, y + h, z], shade(color, tone));
    }
  }
  cylinder(x, y, z, r, h, color, sides = 9, rTop = null) {
    const rt = rTop ?? r;
    for (let i = 0; i < sides; i++) {
      const a1 = (i / sides) * Math.PI * 2, a2 = ((i + 1) / sides) * Math.PI * 2;
      const tone = 0.8 + 0.34 * Math.abs(Math.sin(a1 * 1.7));
      this.quad([x + Math.cos(a1) * r, y, z + Math.sin(a1) * r],
                [x + Math.cos(a2) * r, y, z + Math.sin(a2) * r],
                [x + Math.cos(a2) * rt, y + h, z + Math.sin(a2) * rt],
                [x + Math.cos(a1) * rt, y + h, z + Math.sin(a1) * rt], shade(color, tone));
    }
    this.cone(x, y + h, z, rt, 0.01, shade(color, 1.1), sides);
  }
  sphere(x, y, z, r, color, squash = 1) {
    const rings = 5, segs = 8;
    for (let i = 0; i < rings; i++) {
      const p1 = (i / rings) * Math.PI, p2 = ((i + 1) / rings) * Math.PI;
      for (let j = 0; j < segs; j++) {
        const a1 = (j / segs) * Math.PI * 2, a2 = ((j + 1) / segs) * Math.PI * 2;
        const P = (p, a) => [x + Math.sin(p) * Math.cos(a) * r, y + Math.cos(p) * r * squash, z + Math.sin(p) * Math.sin(a) * r];
        this.quad(P(p1, a1), P(p1, a2), P(p2, a2), P(p2, a1), shade(color, 0.82 + 0.3 * Math.cos(p1)));
      }
    }
  }
  get vertexCount() { return this.pos.length / 3; }
}

export function shade([r, g, b], f) { return [Math.min(1, r * f), Math.min(1, g * f), Math.min(1, b * f)]; }
export function hexColor(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export const PALETTE = {
  grass: hexColor("#69b84e"), meadow: hexColor("#93d165"), wheat: hexColor("#e8c85a"),
  pine: hexColor("#1f7a4d"), leaf: hexColor("#3fae5a"), trunk: hexColor("#7a4a28"),
  sand: hexColor("#eed9a0"), rock: hexColor("#8d99a6"), snow: hexColor("#f4f8fa"),
  road: hexColor("#c9a86a"), roadEdge: hexColor("#a9854f"), water: hexColor("#2fa8c9"),
  cream: hexColor("#fff3d6"), terracotta: hexColor("#d95f43"), teal: hexColor("#12808a"),
  coral: hexColor("#ff6b4a"), gold: hexColor("#ffb340"), plum: hexColor("#7a4a8c"),
  slate: hexColor("#3d5a6c"), white: hexColor("#ffffff"), ink: hexColor("#22303a"),
};
