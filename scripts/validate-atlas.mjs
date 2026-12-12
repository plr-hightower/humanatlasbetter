import fs from "node:fs";
import assert from "node:assert/strict";
const filename = process.argv[2] ?? "atlas.json";
const base = new URL("../public/models/", import.meta.url),
  atlas = JSON.parse(fs.readFileSync(new URL(filename, base)));
assert.equal(atlas.parts.length, 2234);
assert.equal(atlas.concepts.length, 3432);
const ids = new Set(atlas.parts.map((p) => p.id));
assert.equal(ids.size, 2234);
const files = atlas.chunks.map((c) => {
  const b = fs.readFileSync(new URL(c.url.split("/").pop(), base));
  assert.equal(b.length, c.bytes);
  return b;
});
let tris = 0;
for (const p of atlas.parts) {
  assert.ok(p.name.trim() && p.name !== "-" && !p.name.includes("Bounds("));
  assert.ok(p.conceptId !== "-");
  assert.ok(p.system);
  const b = files[p.chunk];
  assert.ok(p.indices + p.indexCount * 4 <= b.length);
  const pos = new Float32Array(b.buffer, b.byteOffset + p.positions, p.vertexCount * 3),
    indices = new Uint32Array(b.buffer, b.byteOffset + p.indices, p.indexCount);
  assert.ok(indices.length >= 3);
  for (const i of indices) assert.ok(i < p.vertexCount, `${p.id}: invalid vertex`);
  for (const value of pos) assert.ok(Number.isFinite(value));
  tris += p.indexCount / 3;
}
for (const c of atlas.concepts) {
  assert.ok(c.elements.length);
  for (const id of c.elements) assert.ok(ids.has(id), `${c.id}: missing ${id}`);
}
assert.equal(tris, atlas.triangles);
console.log(
  `Verified ${ids.size} individually indexed meshes, ${atlas.concepts.length} complete concept mappings, ${tris.toLocaleString()} triangles, and every binary buffer.`,
);
const overrides = JSON.parse(fs.readFileSync(new URL("overrides.json", base))),
  attachments = JSON.parse(fs.readFileSync(new URL("attachments.json", base))),
  groups = JSON.parse(fs.readFileSync(new URL("groups.json", base)));
const systemOf = new Map(atlas.parts.map((p) => [p.id, overrides[p.id] ?? p.system]));
for (const id of Object.keys(overrides)) assert.ok(ids.has(id), `Unknown override ${id}`);
for (const [id, entry] of Object.entries(attachments)) {
  assert.equal(systemOf.get(id), "muscular", `Attachment key ${id} is not a muscle`);
  for (const bone of [...entry.origin, ...entry.insertion])
    assert.equal(systemOf.get(bone), "skeletal", `${id} attaches to non-skeletal ${bone}`);
  assert.ok(entry.originText && entry.insertionText, `${id} lacks attachment text`);
  assert.ok(
    entry.sources.length && entry.sources.every((url) => new URL(url)),
    `${id} lacks sources`,
  );
}
const uncovered = atlas.parts.filter(
  (p) => systemOf.get(p.id) === "muscular" && !/papillary/i.test(p.name) && !attachments[p.id],
);
assert.deepEqual(
  uncovered.map((p) => p.id),
  [],
  "Muscles without attachments",
);
for (const group of groups)
  for (const id of group.elements) assert.ok(ids.has(id), `${group.name} has unknown ${id}`);
console.log(
  `Verified ${Object.keys(attachments).length} sourced muscle attachments, ${groups.length} muscle groups and ${Object.keys(overrides).length} system overrides.`,
);
