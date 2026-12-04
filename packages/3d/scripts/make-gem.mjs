// Makes models/gem.glb: the ◈ Glide gem, a cut gem in Glide teal. Built here from numbers, so nothing is downloaded.
// Run: node packages/3d/scripts/make-gem.mjs <where to save it>
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const SIDES = 8, ring = (r, y, turn = 0) => Array.from({ length: SIDES }, (_, i) => {
  const a = ((i + turn) / SIDES) * Math.PI * 2;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});
const table = ring(0.55, 0.42), girdle = ring(1, 0.08, 0.5), top = [0, 0.42, 0], culet = [0, -0.95, 0];

// Every face as triangles; each corner gets its face's direction so the facets catch the light separately.
const tris = [];
for (let i = 0; i < SIDES; i++) {
  const j = (i + 1) % SIDES;
  tris.push([top, table[j], table[i]]);                 // the flat top
  tris.push([table[i], table[j], girdle[i]]);           // the crown, going down to the widest ring
  tris.push([table[j], girdle[j], girdle[i]]);
  tris.push([girdle[i], girdle[j], culet]);             // the point underneath
}
const sub = (a, b) => a.map((v, k) => v - b[k]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const pos = [], nor = [];
for (let t of tris) {
  let n = cross(sub(t[1], t[0]), sub(t[2], t[0]));
  const mid = t.reduce((m, p) => m.map((v, k) => v + p[k] / 3), [0, 0, 0]);
  if (n[0] * mid[0] + n[1] * (mid[1] + 0.2) + n[2] * mid[2] < 0) { t = [t[0], t[2], t[1]]; n = n.map((v) => -v); } // face outward
  const len = Math.hypot(...n);
  for (const p of t) { pos.push(...p); nor.push(...n.map((v) => v / len)); }
}

const bin = Buffer.concat([Buffer.from(new Float32Array(pos).buffer), Buffer.from(new Float32Array(nor).buffer)]);
const count = pos.length / 3, xs = (k) => pos.filter((_, i) => i % 3 === k);
const gltf = {
  asset: { version: "2.0", generator: "Glide gem maker" },
  scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: "Glide gem" }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, material: 0 }] }],
  materials: [{ name: "Glide teal", pbrMetallicRoughness: { baseColorFactor: [0, 0.79, 0.655, 1], metallicFactor: 0.35, roughnessFactor: 0.12 } }],
  buffers: [{ byteLength: bin.length }],
  bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: count * 12 }, { buffer: 0, byteOffset: count * 12, byteLength: count * 12 }],
  accessors: [
    { bufferView: 0, componentType: 5126, count, type: "VEC3", min: [0, 1, 2].map((k) => Math.min(...xs(k))), max: [0, 1, 2].map((k) => Math.max(...xs(k))) },
    { bufferView: 1, componentType: 5126, count, type: "VEC3" },
  ],
};
const pad = (b, fill) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, fill)]);
const json = pad(Buffer.from(JSON.stringify(gltf)), 0x20), data = pad(bin, 0);
const head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + json.length + 8 + data.length, 8);
jh.writeUInt32LE(json.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
bh.writeUInt32LE(data.length, 0); bh.writeUInt32LE(0x004e4942, 4);
const out = process.argv[2] ?? "gem.glb";
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, Buffer.concat([head, jh, json, bh, data]));
console.log(`◈ Made ${out} (${count / 3} facets, ${Buffer.concat([head, jh, json, bh, data]).length} bytes)`);
