// Build public attachments and muscle groups from the hand-curated sources in data/.
import fs from "node:fs";
const read = (path) => JSON.parse(fs.readFileSync(new URL(path, import.meta.url)));
const write = (path, value) =>
  fs.writeFileSync(new URL(path, import.meta.url), JSON.stringify(value, null, 1) + "\n");
const atlas = read("../public/models/atlas.json"),
  byId = new Map(atlas.parts.map((p) => [p.id, p]));
// Link each FMA term to its BioPortal page instead of the full OWL download.
const fmaPage = (fma) =>
  `https://bioportal.bioontology.org/ontologies/FMA?p=classes&conceptid=${encodeURIComponent(
    `http://purl.org/sig/ont/fma/${fma.toLowerCase()}`,
  )}`;
const sentence = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const center = (p) => [0, 1, 2].map((axis) => (p.bounds[0][axis] + p.bounds[1][axis]) / 2);
const swapSide = (name) =>
  name.replace(/\b(right|left)\b/gi, (word) => {
    const next = /right/i.test(word) ? "left" : "right";
    return word[0] === word[0].toUpperCase() ? next[0].toUpperCase() + next.slice(1) : next;
  });
/** List other-side twins of a part by name, closest mirrored position first. */
const twinsOf = (id) => {
  const part = byId.get(id),
    name = swapSide(part.name);
  if (name === part.name) return [part];
  const [x, y, z] = center(part);
  const distance = (p) => Math.hypot(...center(p).map((v, axis) => v - [-x, y, z][axis]));
  return atlas.parts.filter((p) => p.name === name).sort((a, b) => distance(a) - distance(b));
};
/** Map a part to its closest other-side twin, failing when none exists. */
const mirror = (id) => {
  const twin = twinsOf(id)[0];
  if (!twin) throw new Error(`No mirror for ${id} ${byId.get(id).name}`);
  return twin.id;
};
const mirrorEntry = (entry, twinId) => ({
  ...entry,
  name: byId.get(twinId).name,
  fma: byId.get(twinId).conceptId,
  originText: swapSide(entry.originText),
  insertionText: swapSide(entry.insertionText),
  origin: entry.origin.map(mirror),
  insertion: entry.insertion.map(mirror),
});
const ttuhsc = Object.assign(
  {},
  ...["upper-limb", "lower-limb", "trunk", "head-neck"].map((region) =>
    read(`../data/attachments/ttuhsc-${region}.json`),
  ),
);
const fma = read("../data/attachments/fma.json");
const merged = {};
for (const [id, entry] of Object.entries(ttuhsc)) {
  const extra = fma[id];
  if (!extra) {
    merged[id] = entry;
    continue;
  }
  // Union FMA bones into the TTUHSC entry; the TTUHSC text already describes them.
  for (const side of ["origin", "insertion"]) {
    const added = extra[side].filter((bone) => !entry[side].includes(bone));
    if (added.length) console.log(`FMA adds ${side} ${added.join(",")} to ${id} ${entry.name}`);
  }
  merged[id] = {
    ...entry,
    origin: [...new Set([...entry.origin, ...extra.origin])],
    insertion: [...new Set([...entry.insertion, ...extra.insertion])],
    sources: [...entry.sources, fmaPage(extra.fma)],
  };
}
const attachments = { ...merged };
for (const [id, entry] of Object.entries(merged)) {
  const twin = twinsOf(id)[0];
  if (!twin || twin.id === id || attachments[twin.id]) continue;
  attachments[twin.id] = mirrorEntry(entry, twin.id);
}
// Fill one-sided duplicates (e.g. a whole left digastric) by merging every sourced twin.
for (const part of atlas.parts) {
  if (attachments[part.id] || !/\b(right|left)\b/i.test(part.name)) continue;
  const sourced = twinsOf(part.id).filter((twin) => merged[twin.id]);
  if (!sourced.length) continue;
  const entries = sourced.map((twin) => mirrorEntry(merged[twin.id], part.id));
  const join = (key) => [...new Set(entries.map((e) => e[key]))].join("; ");
  const union = (key) => [...new Set(entries.flatMap((e) => e[key]))];
  attachments[part.id] = {
    ...entries[0],
    origin: union("origin"),
    insertion: union("insertion"),
    originText: join("originText"),
    insertionText: join("insertionText"),
    sources: union("sources"),
  };
}
const sorted = Object.fromEntries(
  Object.entries(attachments)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, entry]) => [
      id,
      {
        ...entry,
        originText: sentence(entry.originText),
        insertionText: sentence(entry.insertionText),
      },
    ]),
);
write("../public/models/attachments.json", sorted);
const groups = read("../data/groups.json").flatMap((group) => {
  // Reference groups by their member FMA concepts so the detail sheet shows real ids.
  const concept = (name, elements) => ({
    id: elements.map((id) => byId.get(id).conceptId).join(" + "),
    name,
    elements,
  });
  return [
    concept(group.name, group.elements),
    concept(swapSide(group.name), group.elements.map(mirror)),
  ];
});
write("../public/models/groups.json", groups);
console.log(`Wrote ${Object.keys(sorted).length} attachments and ${groups.length} groups.`);
