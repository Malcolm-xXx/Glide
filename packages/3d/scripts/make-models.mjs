// Makes the sample 3D models Sandbox uses, from numbers, so nothing is downloaded:
//   gem.glb     the ◈ Glide gem, a cut stone in Glide teal
//   planet.glb  a smooth blue planet
//   moon.glb    a small, bumpy gray moon
// Run: node packages/3d/scripts/make-models.mjs <folder to save them in>
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const sub = (a, b) => a.map((v, k) => v - b[k]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

/** Triangles → a .glb file. smooth: each corner points away from the middle (round); otherwise each face is flat. */
function glb(name, tris, color, { metal = 0, rough = 0.5, smooth = false } = {}) {
  const pos = [], nor = [];
  for (let t of tris) {
    let n = cross(sub(t[1], t[0]), sub(t[2], t[0]));
    const mid = t.reduce((m, p) => m.map((v, k) => v + p[k] / 3), [0, 0, 0]);
    if (n[0] * mid[0] + n[1] * (mid[1] + 0.2) + n[2] * mid[2] < 0) { t = [t[0], t[2], t[1]]; n = n.map((v) => -v); } // face outward
    for (const p of t) { pos.push(...p); nor.push(...(smooth ? unit(p) : unit(n))); }
  }
  const bin = Buffer.concat([Buffer.from(new Float32Array(pos).buffer), Buffer.from(new Float32Array(nor).buffer)]);
  const count = pos.length / 3, axis = (k) => pos.filter((_, i) => i % 3 === k);
  const gltf = {
    asset: { version: "2.0", generator: "Glide model maker" },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, material: 0 }] }],
    materials: [{ name, pbrMetallicRoughness: { baseColorFactor: [...color, 1], metallicFactor: metal, roughnessFactor: rough } }],
    buffers: [{ byteLength: bin.length }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: count * 12 }, { buffer: 0, byteOffset: count * 12, byteLength: count * 12 }],
    accessors: [
      { bufferView: 0, componentType: 5126, count, type: "VEC3", min: [0, 1, 2].map((k) => Math.min(...axis(k))), max: [0, 1, 2].map((k) => Math.max(...axis(k))) },
      { bufferView: 1, componentType: 5126, count, type: "VEC3" },
    ],
  };
  const pad = (b, fill) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, fill)]);
  const json = pad(Buffer.from(JSON.stringify(gltf)), 0x20), data = pad(bin, 0);
  const head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + json.length + 8 + data.length, 8);
  jh.writeUInt32LE(json.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  bh.writeUInt32LE(data.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, jh, json, bh, data]);
}

function gem() {
  const SIDES = 8, ring = (r, y, turn = 0) => Array.from({ length: SIDES }, (_, i) => {
    const a = ((i + turn) / SIDES) * Math.PI * 2;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  });
  const table = ring(0.55, 0.42), girdle = ring(1, 0.08, 0.5), top = [0, 0.42, 0], culet = [0, -0.95, 0];
  const tris = [];
  for (let i = 0; i < SIDES; i++) {
    const j = (i + 1) % SIDES;
    tris.push([top, table[j], table[i]], [table[i], table[j], girdle[i]], [table[j], girdle[j], girdle[i]], [girdle[i], girdle[j], culet]);
  }
  return tris;
}

/** A ball. bump changes the radius a little from place to place, for a rocky look. */
function ball(lat, lon, bump = () => 0) {
  const p = (i, j) => {
    const t = (i / lat) * Math.PI, f = (j / lon) * Math.PI * 2, r = 1 + bump(i % lat, j % lon);
    return [Math.sin(t) * Math.cos(f) * r, Math.cos(t) * r, Math.sin(t) * Math.sin(f) * r];
  };
  const tris = [];
  for (let i = 0; i < lat; i++) for (let j = 0; j < lon; j++) {
    const a = p(i, j), b = p(i + 1, j), c = p(i + 1, j + 1), d = p(i, j + 1);
    if (i > 0) tris.push([a, b, d]);
    if (i < lat - 1) tris.push([b, c, d]);
  }
  return tris;
}

const out = process.argv[2] ?? ".";
mkdirSync(out, { recursive: true });
const rocky = (i, j) => (i === 0 ? 0 : 0.07 * Math.sin(i * 2.3 + j * 1.7) * Math.cos(j * 0.9 - i * 1.3));
for (const [file, buf] of [
  ["gem.glb", glb("Glide gem", gem(), [0, 0.79, 0.655], { metal: 0.35, rough: 0.12 })],
  ["planet.glb", glb("Planet", ball(24, 48), [0.1, 0.38, 0.95], { rough: 0.6, smooth: true })],
  ["moon.glb", glb("Moon", ball(12, 24, rocky), [0.78, 0.78, 0.85], { rough: 0.95 })],
]) {
  writeFileSync(join(out, file), buf);
  console.log(`◈ Made ${join(out, file)} (${(buf.length / 1024).toFixed(1)} kb)`);
}
