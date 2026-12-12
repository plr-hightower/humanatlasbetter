export type SystemId =
  | "skeletal"
  | "muscular"
  | "arterial"
  | "venous"
  | "nervous"
  | "digestive"
  | "respiratory"
  | "urinary"
  | "reproductive"
  | "lymphatic"
  | "endocrine"
  | "integumentary"
  | "connective"
  | "sensory"
  | "cardiac";
export const SYSTEMS: { id: SystemId; name: string; color: string; description: string }[] = [
  {
    id: "skeletal",
    name: "Skeleton",
    color: "#e2d9ba",
    description:
      "Bones form the supporting framework of the body, protect organs, and provide attachment points for muscles. Their internal tissue also stores minerals and produces blood cells.",
  },
  {
    id: "muscular",
    name: "Muscles",
    color: "#a85b50",
    description:
      "Skeletal muscles generate movement by pulling on their attachments. Together with tendons, they move joints, stabilize posture, and produce heat.",
  },
  {
    id: "cardiac",
    name: "Heart",
    color: "#b96760",
    description:
      "The heart is a muscular pump with four chambers. Its valves direct blood forward through the pulmonary and systemic circuits.",
  },
  {
    id: "sensory",
    name: "Sensory organs",
    color: "#b0c8ce",
    description:
      "These structures contribute to special senses, including sight, hearing, and balance. Their specialized tissues detect stimuli and work with the nervous system to convey information.",
  },
  {
    id: "arterial",
    name: "Arteries",
    color: "#c05245",
    description:
      "The heart drives blood through the circulation. Arteries carry blood away from the heart to supply tissues or, in the pulmonary circuit, to the lungs.",
  },
  {
    id: "venous",
    name: "Veins",
    color: "#527c9f",
    description:
      "Veins return blood toward the heart. Superficial and deep networks collect blood from the tissues; the pulmonary veins bring oxygenated blood back from the lungs.",
  },
  {
    id: "nervous",
    name: "Nervous system",
    color: "#d8b565",
    description:
      "The brain, spinal cord, and peripheral nerves carry and process signals. They support sensation, movement, coordination, and automatic regulation of body functions.",
  },
  {
    id: "respiratory",
    name: "Respiratory",
    color: "#b98991",
    description:
      "The airways conduct air to the lungs, where oxygen and carbon dioxide move between air and blood. Breathing depends on pressure changes produced by respiratory muscles.",
  },
  {
    id: "digestive",
    name: "Digestive",
    color: "#b8916b",
    description:
      "The digestive tract breaks down food, absorbs nutrients and water, and moves waste onward. Accessory organs contribute bile and digestive enzymes.",
  },
  {
    id: "urinary",
    name: "Urinary",
    color: "#b47961",
    description:
      "The kidneys filter blood and regulate fluid, electrolyte, and acid–base balance. Urine travels through the ureters to the bladder and exits through the urethra.",
  },
  {
    id: "lymphatic",
    name: "Lymphatic",
    color: "#879f7c",
    description:
      "Lymphatic vessels return excess tissue fluid to the circulation. Lymph nodes and other lymphoid organs support immune surveillance and responses.",
  },
  {
    id: "endocrine",
    name: "Endocrine",
    color: "#c5a09a",
    description:
      "Endocrine organs release hormones into the blood to coordinate processes such as metabolism, growth, stress responses, and reproduction.",
  },
  {
    id: "reproductive",
    name: "Reproductive",
    color: "#bda098",
    description:
      "The male reproductive structures represented here contribute to sperm production, maturation, transport, and the production of sex hormones.",
  },
  {
    id: "integumentary",
    name: "Body surface",
    color: "#ba9b7d",
    description:
      "The body surface provides an outer anatomical reference. The integumentary system forms a protective barrier and contributes to sensation and temperature regulation.",
  },
  {
    id: "connective",
    name: "Connective tissue",
    color: "#aec3bb",
    description:
      "Cartilage, ligaments, and other connective tissues support, connect, and separate structures. Their roles include stabilizing joints and distributing mechanical loads.",
  },
];
export interface Part {
  id: string;
  name: string;
  conceptId: string;
  system: SystemId;
  chunk: number;
  positions: number;
  normals: number;
  indices: number;
  vertexCount: number;
  indexCount: number;
  bounds: [number[], number[]];
}
export interface Concept {
  id: string;
  name: string;
  elements: string[];
}
export interface Atlas {
  version: string;
  sex?: "male";
  source?: string;
  scope?: string;
  parts: Part[];
  concepts: Concept[];
  chunks: { url: string; bytes: number; gzip?: string; gzipBytes?: number }[];
  triangles: number;
}
export type View = "three-quarter" | "front" | "back" | "side";
export interface SceneState {
  inspectorOpen?: boolean;
  explode: number;
  visible: SystemId[];
  selected: string[];
  isolate: boolean;
  hidden: string[];
  pinned: string[];
  ghost: boolean;
  view: View;
  rotate: boolean;
  reset: number;
}
export interface Attachment {
  name: string;
  fma: string | null;
  origin: string[];
  insertion: string[];
  originText: string;
  insertionText: string;
  sources: string[];
}
export const GHOST_LEVEL = 0.12;
/** Build the shared visibility rule for page counts, rendering and layout. */
export function partVisibility(state: SceneState) {
  const visible = new Set(state.visible),
    selected = new Set(state.selected),
    pinned = new Set(state.pinned),
    hidden = new Set(state.hidden);
  const isPartShown = (p: Part) =>
    state.isolate
      ? selected.has(p.id) || pinned.has(p.id)
      : (visible.has(p.system) || selected.has(p.id)) && !hidden.has(p.id);
  // Skip ghosting the body surface so it does not veil the whole scene.
  const level = (p: Part) =>
    isPartShown(p) ? 1 : state.ghost && p.system !== "integumentary" ? GHOST_LEVEL : 0;
  return { isPartShown, level };
}
/** Check whether every part of a system is in the isolated view. */
export function systemInView(state: SceneState, id: SystemId, parts: Part[]) {
  const pinned = new Set(state.pinned);
  return parts.every((p) => p.system !== id || pinned.has(p.id));
}
/** Set visible systems; while isolated, pin listed systems and unpin all others. */
export function withSystems(state: SceneState, next: SystemId[], parts: Part[]): SceneState {
  if (!state.isolate) return { ...state, visible: next };
  const keep = new Set(next),
    pinned = new Set(state.pinned);
  for (const p of parts) {
    if (keep.has(p.system)) pinned.add(p.id);
    else pinned.delete(p.id);
  }
  return { ...state, visible: next, pinned: [...pinned] };
}
/** Toggle one system; while isolated, pin or unpin only that system's parts. */
export function withSystemToggled(state: SceneState, id: SystemId, parts: Part[]): SceneState {
  const on = state.isolate ? !systemInView(state, id, parts) : !state.visible.includes(id);
  const visible = on ? [...new Set([...state.visible, id])] : state.visible.filter((x) => x !== id);
  if (!state.isolate) return { ...state, visible };
  const ids = parts.filter((p) => p.system === id).map((p) => p.id),
    drop = new Set(ids);
  const pinned = on
    ? [...new Set([...state.pinned, ...ids])]
    : state.pinned.filter((x) => !drop.has(x));
  return { ...state, visible, pinned };
}
/** Hide parts outside isolation and drop them from the isolated view. */
export function withHidden(state: SceneState, ids: string[]): SceneState {
  const drop = new Set(ids),
    selected = state.selected.filter((id) => !drop.has(id));
  // End isolation when its focus structure is hidden so the view never strands without controls.
  const ended = state.isolate && selected.length === 0;
  return {
    ...state,
    hidden: [...new Set([...state.hidden, ...ids])],
    selected,
    pinned: ended ? [] : state.pinned.filter((id) => !drop.has(id)),
    isolate: state.isolate && !ended,
  };
}
/** Toggle a part in the pinned set and unhide it when pinned. */
export function withPinToggled(state: SceneState, id: string): SceneState {
  if (state.pinned.includes(id)) return { ...state, pinned: state.pinned.filter((x) => x !== id) };
  return { ...state, pinned: [...state.pinned, id], hidden: state.hidden.filter((x) => x !== id) };
}
/** Pin parts while keeping the current selection. */
export function withPinned(state: SceneState, ids: string[]): SceneState {
  const add = new Set(ids);
  return {
    ...state,
    pinned: [...new Set([...state.pinned, ...ids])],
    hidden: state.hidden.filter((x) => !add.has(x)),
  };
}
/** Select parts; while isolated, move the previous selection into pinned to keep the view. */
export function withSelected(state: SceneState, ids: string[]): SceneState {
  if (!state.isolate) return { ...state, selected: ids, rotate: false };
  const keep = new Set(ids);
  const pinned = [...new Set([...state.pinned, ...state.selected])].filter((x) => !keep.has(x));
  return { ...state, selected: ids, pinned, rotate: false };
}
/** Pick skeletal parts whose bounds overlap the given parts' bounds within a margin in meters. */
export function nearbyBones(parts: Part[], targets: Part[], margin = 0.01) {
  return parts.filter(
    (bone) =>
      bone.system === "skeletal" &&
      targets.some((t) =>
        [0, 1, 2].every(
          (axis) =>
            bone.bounds[0][axis] <= t.bounds[1][axis] + margin &&
            bone.bounds[1][axis] >= t.bounds[0][axis] - margin,
        ),
      ),
  );
}
/** Reassign misfiled parts to their correct system at load time. */
export function applySystemOverrides(atlas: Atlas, overrides: Record<string, SystemId>): Atlas {
  return {
    ...atlas,
    parts: atlas.parts.map((p) => ({ ...p, system: overrides[p.id] ?? p.system })),
  };
}
export const DEFAULT_VISIBLE: SystemId[] = [
  "cardiac",
  "sensory",
  "skeletal",
  "muscular",
  "arterial",
  "venous",
  "nervous",
  "respiratory",
  "digestive",
  "urinary",
  "lymphatic",
  "endocrine",
  "reproductive",
  "connective",
];
export const EXPLANATIONS: Record<string, string> = {
  heart:
    "A muscular pump in the chest. Its right side sends blood to the lungs; its left side sends blood through the systemic circulation.",
  liver:
    "A large organ beneath the right side of the diaphragm. It processes absorbed nutrients, produces bile, and synthesizes many proteins carried in the blood.",
  brain:
    "The central organ of the nervous system. Its interconnected regions support perception, movement, memory, language, and the regulation of bodily functions.",
  stomach:
    "A muscular chamber between the esophagus and small intestine. It stores and mixes food with acid and enzymes before releasing it into the duodenum.",
  spleen:
    "A lymphoid organ in the upper left abdomen. It filters blood, removes aging blood cells, and participates in immune responses.",
  pancreas:
    "An abdominal organ with digestive and endocrine roles. It supplies enzymes to the small intestine and releases hormones including insulin and glucagon.",
  "urinary bladder":
    "A muscular reservoir in the pelvis that stores urine arriving from the kidneys through the ureters.",
  trachea:
    "The main airway connecting the larynx to the bronchi. Its cartilage supports keep the airway open during breathing.",
  diaphragm:
    "A broad muscle separating the chest and abdomen. When it contracts, it increases chest volume and helps draw air into the lungs.",
};
export function explanation(name: string, system: SystemId) {
  return (
    EXPLANATIONS[name.toLowerCase()] ?? SYSTEMS.find((s) => s.id === system)?.description ?? ""
  );
}
