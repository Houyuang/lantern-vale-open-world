// Minimal WebGL renderer: gradient sky dome, lambert sun, distance fog
// (fog distance is the weather system's sight value), translucent water.
// Two draw calls for the world: one static merge, one dynamic merge.
import { WATER_LEVEL } from "./geometry.js";

const VERT = `
attribute vec3 aPos; attribute vec3 aNor; attribute vec3 aCol;
uniform mat4 uMVP; uniform vec3 uCam;
varying vec3 vCol; varying vec3 vNor; varying float vDist; varying float vY;
void main(){
  gl_Position = uMVP * vec4(aPos, 1.0);
  vCol = aCol; vNor = aNor; vDist = distance(aPos, uCam); vY = aPos.y;
}`;
const FRAG = `
precision mediump float;
varying vec3 vCol; varying vec3 vNor; varying float vDist; varying float vY;
uniform vec3 uSun; uniform vec3 uFog; uniform float uSight; uniform float uAlpha; uniform float uWarm;
void main(){
  vec3 n = normalize(vNor);
  float diff = max(dot(n, normalize(uSun)), 0.0);
  vec3 lit = vCol * (0.52 + 0.62 * diff);
  lit += vec3(1.0, 0.72, 0.38) * uWarm * max(vY - 8.0, 0.0) * 0.004;
  float f = smoothstep(uSight * 0.42, uSight, vDist);
  gl_FragColor = vec4(mix(lit, uFog, f), uAlpha);
}`;
const SKY_VERT = `attribute vec2 aP; varying vec2 vP; void main(){ vP = aP; gl_Position = vec4(aP, 0.999, 1.0); }`;
const SKY_FRAG = `
precision mediump float; varying vec2 vP;
uniform vec3 uTop; uniform vec3 uHorizon; uniform vec2 uSunScreen; uniform float uSunGlow;
void main(){
  float t = clamp(vP.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 col = mix(uHorizon, uTop, pow(t, 1.5));
  float d = distance(vP, uSunScreen);
  col += vec3(1.0, 0.82, 0.5) * uSunGlow * (smoothstep(0.55, 0.0, d) * 0.55 + smoothstep(0.13, 0.09, d));
  gl_FragColor = vec4(col, 1.0);
}`;

function compile(gl, type, src) {
  const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
  return sh;
}
function program(gl, vert, frag) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vert));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, frag));
  gl.linkProgram(p); return p;
}
export function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2), nf = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
}
export function lookAt(eye, target) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  const zl = Math.hypot(zx, zy, zz); zx /= zl; zy /= zl; zz /= zl;
  let xx = zz, xy = 0, xz = -zx; // cross(up, z) with up=(0,1,0)
  const xl = Math.hypot(xx, xy, xz) || 1; xx /= xl; xz /= xl;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return [xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]), 1];
}
export function multiply(a, b) {
  const out = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    for (let k = 0; k < 4; k++) out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return out;
}

export class Renderer {
  constructor(canvas) {
    this.gl = canvas.getContext("webgl", { antialias: true });
    if (!this.gl) throw new Error("WebGL unavailable");
    const gl = this.gl;
    this.prog = program(gl, VERT, FRAG);
    this.skyProg = program(gl, SKY_VERT, SKY_FRAG);
    this.loc = {};
    for (const name of ["aPos", "aNor", "aCol"]) this.loc[name] = gl.getAttribLocation(this.prog, name);
    for (const name of ["uMVP", "uCam", "uSun", "uFog", "uSight", "uAlpha", "uWarm"])
      this.loc[name] = gl.getUniformLocation(this.prog, name);
    this.skyLoc = {};
    for (const name of ["uTop", "uHorizon", "uSunScreen", "uSunGlow"])
      this.skyLoc[name] = gl.getUniformLocation(this.skyProg, name);
    this.skyBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.staticBuf = null; this.staticCount = 0;
    this.dynBuf = gl.createBuffer();
    // Water: one big translucent quad at lake level.
    this.waterBuf = gl.createBuffer();
    const w = 340, y = WATER_LEVEL;
    const water = new Float32Array([
      -w, y, -w, 0, 1, 0, 0.13, 0.62, 0.8,  w, y, -w, 0, 1, 0, 0.16, 0.68, 0.85,
      w, y, w, 0, 1, 0, 0.13, 0.62, 0.8,  -w, y, -w, 0, 1, 0, 0.13, 0.62, 0.8,
      w, y, w, 0, 1, 0, 0.13, 0.62, 0.8,  -w, y, w, 0, 1, 0, 0.18, 0.72, 0.88,
    ]);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.waterBuf);
    gl.bufferData(gl.ARRAY_BUFFER, water, gl.STATIC_DRAW);
    gl.enable(gl.DEPTH_TEST);
  }
  uploadStatic(mesh) {
    const gl = this.gl, n = mesh.vertexCount;
    const data = new Float32Array(n * 9);
    for (let i = 0; i < n; i++) {
      data.set(mesh.pos.slice(i * 3, i * 3 + 3), i * 9);
      data.set(mesh.nor.slice(i * 3, i * 3 + 3), i * 9 + 3);
      data.set(mesh.col.slice(i * 3, i * 3 + 3), i * 9 + 6);
    }
    this.staticBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.staticBuf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    this.staticCount = n;
  }
  bindMesh() {
    const gl = this.gl, stride = 36;
    gl.enableVertexAttribArray(this.loc.aPos); gl.vertexAttribPointer(this.loc.aPos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(this.loc.aNor); gl.vertexAttribPointer(this.loc.aNor, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(this.loc.aCol); gl.vertexAttribPointer(this.loc.aCol, 3, gl.FLOAT, false, stride, 24);
  }
  drawDynamic(mesh) {
    const gl = this.gl, n = mesh.vertexCount;
    if (!n) return;
    const data = new Float32Array(n * 9);
    for (let i = 0; i < n; i++) {
      data.set(mesh.pos.slice(i * 3, i * 3 + 3), i * 9);
      data.set(mesh.nor.slice(i * 3, i * 3 + 3), i * 9 + 3);
      data.set(mesh.col.slice(i * 3, i * 3 + 3), i * 9 + 6);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dynBuf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    this.bindMesh();
    gl.drawArrays(gl.TRIANGLES, 0, n);
  }
  render({ camera, target, fov, skyTop, skyHorizon, fog, sight, sunDir, sunScreen, warm, dynamicMesh }) {
    const gl = this.gl, canvas = gl.canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(canvas.clientWidth * dpr), h = Math.floor(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.clearColor(fog[0], fog[1], fog[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // Sky pass (depth write off, drawn at far plane).
    gl.useProgram(this.skyProg);
    gl.depthMask(false);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuf);
    const aP = gl.getAttribLocation(this.skyProg, "aP");
    gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(this.skyLoc.uTop, skyTop);
    gl.uniform3fv(this.skyLoc.uHorizon, skyHorizon);
    gl.uniform2fv(this.skyLoc.uSunScreen, sunScreen);
    gl.uniform1f(this.skyLoc.uSunGlow, warm > 0.4 ? 1 : 0.35);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(aP);
    gl.depthMask(true);
    // World pass.
    gl.useProgram(this.prog);
    const mvp = multiply(perspective(fov, w / h, 0.3, 900), lookAt(camera, target));
    gl.uniformMatrix4fv(this.loc.uMVP, false, mvp);
    gl.uniform3fv(this.loc.uCam, camera);
    gl.uniform3fv(this.loc.uSun, sunDir);
    gl.uniform3fv(this.loc.uFog, fog);
    gl.uniform1f(this.loc.uSight, sight);
    gl.uniform1f(this.loc.uWarm, warm);
    gl.uniform1f(this.loc.uAlpha, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.staticBuf);
    this.bindMesh();
    gl.drawArrays(gl.TRIANGLES, 0, this.staticCount);
    this.drawDynamic(dynamicMesh);
    // Water pass.
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1f(this.loc.uAlpha, 0.78);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.waterBuf);
    this.bindMesh();
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.disable(gl.BLEND);
  }
}
