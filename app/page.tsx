import { flushSync } from "react-dom";
import { registerAtlasTools } from "./agent-tools";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  ChevronRight,
  Focus,
  Info,
  Layers3,
  Pause,
  RotateCcw,
  RotateCw,
  Search,
  X,
  Plus,
  EyeOff,
  Ghost,
  Link2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import {
  Combobox,
  ComboboxInput,
  ComboboxContent,
  ComboboxList,
  ComboboxItem,
  ComboboxEmpty,
} from "@/components/ui/combobox";
import AnatomyScene, { type PickModifiers } from "./scene";
import {
  DEFAULT_VISIBLE,
  SYSTEMS,
  EXPLANATIONS,
  applySystemOverrides,
  explanation,
  nearbyBones,
  partVisibility,
  withHidden,
  withPinned,
  withPinToggled,
  withSelected,
  withSystems,
  withSystemToggled,
  systemInView,
  type Atlas,
  type Attachment,
  type Concept,
  type SceneState,
  type SystemId,
  type View,
} from "./anatomy";
const SOURCE_LABELS: Record<string, string> = {
  "anatomy.ttuhscep.edu": "TTUHSC",
  "bioportal.bioontology.org": "FMA",
  "en.wikipedia.org": "Wikipedia",
  "kenhub.com": "Kenhub",
  "www.kenhub.com": "Kenhub",
};
/** Name a citation by its site for compact source links. */
function sourceLabel(url: string) {
  const host = new URL(url).hostname;
  return SOURCE_LABELS[host] ?? host;
}
const initial: SceneState = {
  explode: 0,
  visible: DEFAULT_VISIBLE,
  selected: [],
  isolate: false,
  hidden: [],
  pinned: [],
  ghost: false,
  view: "three-quarter",
  rotate: false,
  reset: 0,
};
export default function Home() {
  const detailTitle = useRef<HTMLHeadingElement>(null);
  const [atlas, setAtlas] = useState<Atlas | null>(null),
    [state, setState] = useState(initial),
    [progress, setProgress] = useState(0),
    [error, setError] = useState(""),
    [panel, setPanel] = useState<"layers" | "search" | null>(null),
    [details, setDetails] = useState(false),
    [about, setAbout] = useState(false),
    [query, setQuery] = useState(""),
    [chosen, setChosen] = useState<Concept | null>(null),
    [attachments, setAttachments] = useState<Record<string, Attachment>>({}),
    [boneQuery, setBoneQuery] = useState(""),
    [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    setProgress(0);
    setError("");
    setAtlas(null);
    setChosen(null);
    setDetails(false);
    setState({ ...initial, visible: DEFAULT_VISIBLE });
    const load = (name: string) =>
      fetch(`/models/${name}`, { signal: abort.signal }).then((r) => {
        if (!r.ok) throw new Error("The anatomy catalogue could not be loaded.");
        return r.json();
      });
    // Load the add-on data non-fatally so only a missing atlas stops the viewer.
    const optional = (name: string, fallback: unknown) =>
      load(name).catch((e) => {
        if (e.name === "AbortError") throw e;
        return fallback;
      });
    Promise.all([
      load("atlas.json"),
      optional("overrides.json", {}),
      optional("groups.json", []),
      optional("attachments.json", {}),
    ])
      .then(([data, overrides, groups, attachmentData]) => {
        // Prepend whole-muscle groups so search returns them before single heads.
        const fixed = applySystemOverrides(data as Atlas, overrides as Record<string, SystemId>);
        setAtlas({ ...fixed, concepts: [...(groups as Concept[]), ...fixed.concepts] });
        setAttachments(attachmentData as Record<string, Attachment>);
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError(e.message);
      });
    return () => abort.abort();
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "/") {
        e.preventDefault();
        setPanel("search");
        setDetails(false);
      } else if (e.key === "Escape") {
        // Let Esc close an open sheet, search or menu first; only reset the view when none is open.
        if (document.querySelector(".part-menu")) setMenu(null);
        else if (!document.querySelector('[role="dialog"], .search-panel')) showAll();
      } else if (e.key.toLowerCase() === "g" && !e.ctrlKey && !e.metaKey && !e.altKey)
        setState((s) => ({ ...s, ghost: !s.ghost }));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (!menu) return;
    // Close the long-press menu on any tap outside it.
    const close = (e: PointerEvent) => {
      if (!(e.target instanceof Element && e.target.closest(".part-menu"))) setMenu(null);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [menu]);
  const parts = useMemo(() => new Map(atlas?.parts.map((p) => [p.id, p])), [atlas]);
  const counts = useMemo(
    () =>
      Object.fromEntries(
        SYSTEMS.map((s) => [s.id, atlas?.parts.filter((p) => p.system === s.id).length ?? 0]),
      ),
    [atlas],
  );
  const activeSystems = SYSTEMS.filter((s) => counts[s.id] > 0);
  const selectedParts = state.selected.map((id) => parts.get(id)).filter((p) => !!p),
    selected = selectedParts[0],
    system = SYSTEMS.find((s) => s.id === selected?.system);
  const visibleCount = atlas?.parts.filter(partVisibility(state).isPartShown).length ?? 0;
  const selectedAttachments = [
    ...new Map(
      state.selected.flatMap((id) =>
        attachments[id] ? [[attachments[id].name, attachments[id]]] : [],
      ),
    ).values(),
  ];
  const attachedBones = [
    ...new Set(selectedAttachments.flatMap((a) => [...a.origin, ...a.insertion])),
  ];
  const unmappedMuscles = selectedParts.filter(
    (p) => p.system === "muscular" && !attachments[p.id],
  );
  const pinnedParts = state.pinned.map((id) => parts.get(id)).filter((p) => !!p);
  const boneResults = useMemo(() => {
    const term = boneQuery.toLowerCase().trim();
    if (!atlas || !term) return [];
    return atlas.parts
      .filter((p) => p.system === "skeletal" && p.name.toLowerCase().includes(term))
      .slice(0, 8);
  }, [atlas, boneQuery]);
  const results = useMemo(() => {
    if (!atlas) return [];
    const term = query.toLowerCase().trim();
    if (!term)
      return [
        "heart",
        "brain",
        "liver",
        "stomach",
        "spleen",
        "pancreas",
        "urinary bladder",
        "trachea",
      ]
        .map((name) => atlas.concepts.find((c) => c.name.toLowerCase() === name))
        .filter((x): x is Concept => !!x);
    return (
      atlas.concepts
        .filter((c) => c.name.toLowerCase().includes(term) || c.id.toLowerCase().includes(term))
        // Rank whole-muscle groups (ids joined with " + ") before single concepts.
        .sort(
          (a, b) =>
            Number(b.id.includes(" + ")) - Number(a.id.includes(" + ")) ||
            a.name.length - b.name.length,
        )
        .slice(0, 80)
    );
  }, [atlas, query]);
  const choose = (c: Concept) => {
    setPanel(null);
    // Add search picks to the isolated view instead of replacing it.
    if (state.isolate) {
      setState((s) => withPinned(s, c.elements));
      return;
    }
    setChosen(c);
    setState((s) => ({
      ...s,
      selected: c.elements,
      hidden: s.hidden.filter((id) => !c.elements.includes(id)),
      isolate: false,
      rotate: false,
    }));
    setDetails(true);
  };
  useEffect(() => {
    if (!atlas) return;
    return registerAtlasTools(atlas, (c) => flushSync(() => choose(c)));
  }, [atlas, state.isolate]);
  const choosePart = (id: string, modifiers?: PickModifiers) => {
    const p = parts.get(id);
    if (!p) return;
    setMenu(null);
    if (modifiers?.alt) return setState((s) => withHidden(s, [id]));
    if (modifiers?.add) return setState((s) => withPinToggled(s, id));
    setChosen({ id: p.conceptId, name: p.name, elements: [id] });
    setState((s) => withSelected(s, [id]));
    setDetails(true);
    setPanel(null);
  };
  const setSystems = (next: (visible: SystemId[]) => SystemId[]) =>
    setState((s) => withSystems(s, next(s.visible), atlas?.parts ?? []));
  const toggle = (id: SystemId) => setState((s) => withSystemToggled(s, id, atlas?.parts ?? []));
  const systemOn = (id: SystemId) =>
    state.isolate ? systemInView(state, id, atlas?.parts ?? []) : state.visible.includes(id);
  const isolateWith = (bones: string[]) =>
    setState((s) => ({ ...s, pinned: bones, hidden: [], isolate: true, explode: 0 }));
  const hideSelection = () => {
    setState((s) => withHidden(s, s.selected));
    setDetails(false);
  };
  function showAll() {
    setMenu(null);
    setState((s) => ({
      ...s,
      visible: DEFAULT_VISIBLE,
      hidden: [],
      pinned: [],
      isolate: false,
    }));
  }
  const reset = () => {
    setState((s) => ({ ...initial, visible: DEFAULT_VISIBLE, reset: s.reset + 1 }));
    setChosen(null);
    setDetails(false);
    setPanel(null);
  };
  const openPanel = (next: "layers" | "search") => {
    setDetails(false);
    setPanel((p) => (p === next ? null : next));
  };
  return (
    <main className="studio">
      {atlas && (
        <AnatomyScene
          atlas={atlas}
          state={{ ...state, inspectorOpen: details && selectedParts.length > 0 }}
          onSelect={choosePart}
          onLongPress={(id, x, y) => setMenu({ id, x, y })}
          onProgress={(n) => {
            setProgress(n);
            if (n === 100) setError("");
          }}
          onError={setError}
        />
      )}
      <div className="vignette" />
      <header className="identity">
        <div className="eyebrow">
          <span className="status-dot" /> INTERACTIVE ANATOMY
        </div>
        <h1>
          Human Atlas
          <Badge variant="outline" className="edition">
            3D
          </Badge>
        </h1>
        <div className="identity-meta">
          {atlas ? atlas.parts.length.toLocaleString() : "2,234"} modeled pieces <span>·</span>{" "}
          BodyParts3D
        </div>
      </header>
      <nav className="top-actions" aria-label="Explorer panels">
        <Button
          variant="ghost"
          className={panel === "search" ? "active" : ""}
          onClick={() => openPanel("search")}
          aria-label="Search anatomy"
        >
          <Search size={18} />
          <span>Find a structure</span>
          <kbd>/</kbd>
        </Button>
        <Button
          variant="ghost"
          className="icon-button"
          aria-label="About this atlas"
          onClick={() => {
            setDetails(false);
            setPanel(null);
            setAbout(true);
          }}
        >
          <Info size={18} />
        </Button>
      </nav>
      <section
        className={`layers-panel glass ${panel === "layers" ? "mobile-open" : ""}`}
        aria-label="Anatomical layers"
      >
        <div className="panel-heading">
          <span>Systems</span>
          <Button
            variant="ghost"
            className="mobile-only icon-button"
            onClick={() => setPanel(null)}
            aria-label="Close systems"
          >
            <X size={18} />
          </Button>
          <Badge variant="secondary" className="desktop-only small-number">
            {activeSystems.length}
          </Badge>
        </div>
        <div className="layer-presets">
          <Button
            variant="ghost"
            aria-pressed={activeSystems.every((x) => state.visible.includes(x.id))}
            onClick={() => setSystems(() => activeSystems.map((x) => x.id))}
          >
            All
          </Button>
          <Button
            variant="ghost"
            aria-pressed={state.visible.length === 1 && state.visible[0] === "skeletal"}
            onClick={() => setSystems(() => ["skeletal"])}
          >
            Skeleton
          </Button>
          <Button
            variant="ghost"
            aria-pressed={
              state.visible.length === 6 &&
              ["cardiac", "respiratory", "digestive", "urinary", "endocrine", "reproductive"].every(
                (id) => state.visible.includes(id as SystemId),
              )
            }
            onClick={() =>
              setSystems(() => [
                "cardiac",
                "respiratory",
                "digestive",
                "urinary",
                "endocrine",
                "reproductive",
              ])
            }
          >
            Organs
          </Button>
        </div>
        <div className="system-list">
          {activeSystems.map((s) => (
            <div className={`system-row ${systemOn(s.id) ? "enabled" : ""}`} key={s.id}>
              <Button
                variant="ghost"
                className="system-name"
                title={`Show only ${s.name.toLowerCase()}`}
                onClick={() => setSystems(() => [s.id])}
              >
                <span className="system-dot" style={{ background: s.color }} />
                {s.name}
                <span className="system-count">{counts[s.id]}</span>
              </Button>
              <Switch
                checked={systemOn(s.id)}
                onCheckedChange={() => toggle(s.id)}
                aria-label={`Show ${s.name.toLowerCase()}`}
              />
            </div>
          ))}
        </div>
        <div className="panel-foot">
          <span>{visibleCount.toLocaleString()} pieces visible</span>
          {state.hidden.length > 0 && (
            <Button variant="ghost" onClick={() => setState((s) => ({ ...s, hidden: [] }))}>
              Show hidden ({state.hidden.length})
            </Button>
          )}
          <Button variant="ghost" onClick={showAll} title="Show all (Esc)">
            Show all
          </Button>
          <Button
            variant="ghost"
            onClick={() => setState((s) => ({ ...s, visible: [], selected: [], isolate: false }))}
          >
            Hide all
          </Button>
        </div>
      </section>
      {panel === "search" && (
        <section className="search-panel glass" aria-label="Find anatomy">
          <div className="panel-heading">
            <span>Find a structure</span>
            <Button
              variant="ghost"
              className="icon-button"
              onClick={() => setPanel(null)}
              aria-label="Close search"
            >
              <X size={18} />
            </Button>
          </div>
          <Combobox<Concept>
            items={results}
            value={null}
            onValueChange={(value) => {
              if (value) choose(value);
            }}
            inputValue={query}
            onInputValueChange={setQuery}
            itemToStringLabel={(c) => c.name}
            filter={null}
            open
            onOpenChange={(open) => {
              if (!open) setPanel(null);
            }}
          >
            <ComboboxInput
              autoFocus
              placeholder="Heart, femur, cranial nerve…"
              aria-label="Search named anatomical structures"
              showTrigger={false}
            />
            <ComboboxContent className="anatomy-search-results">
              <ComboboxEmpty>No structures match your search.</ComboboxEmpty>
              <ComboboxList>
                {(c: Concept) => (
                  <ComboboxItem key={c.id} value={c}>
                    <span className="search-result-name">{c.name}</span>
                    <span className="small-number">
                      {c.elements.length} {c.elements.length === 1 ? "piece" : "pieces"}
                    </span>
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
          <p className="search-note">
            {query
              ? "Showing up to 80 matches. Refine your search to find smaller structures."
              : "Start with a major organ, or search every named structure."}
          </p>
        </section>
      )}
      <nav className="view-controls glass" aria-label="Camera controls">
        {(["three-quarter", "front", "side", "back"] as View[]).map((v, i) => (
          <Button
            variant="ghost"
            key={v}
            className={state.view === v ? "active" : ""}
            aria-pressed={state.view === v}
            disabled={state.explode > 0.8 && v !== "front"}
            onClick={() => setState((s) => ({ ...s, view: v, reset: s.reset + 1, rotate: false }))}
            title={`${v} view`}
            aria-label={`${v} view`}
          >
            <span>{["¾", "F", "S", "B"][i]}</span>
          </Button>
        ))}
        <i />
        <Button
          variant="ghost"
          disabled={state.explode >= 0.4}
          aria-label={state.rotate ? "Pause rotation" : "Rotate body"}
          title="Auto rotate"
          className={state.rotate ? "active" : ""}
          onClick={() => setState((s) => ({ ...s, rotate: !s.rotate }))}
        >
          {state.rotate ? <Pause size={17} /> : <RotateCw size={18} />}
        </Button>
        <Button variant="ghost" aria-label="Reset view and layers" title="Reset" onClick={reset}>
          <RotateCcw size={17} />
        </Button>
      </nav>
      <div className="scene-caption">
        <span className="caption-line" />
        <span>
          {state.isolate
            ? (chosen?.name ?? "SELECTED STRUCTURE")
            : state.explode > 0.95
              ? "ANATOMICAL INVENTORY"
              : state.explode > 0.05
                ? "SEPARATED STRUCTURES"
                : "ADULT HUMAN · MALE"}
        </span>
        <span className="caption-line" />
      </div>
      <div className="bottom-dock glass">
        <Button
          variant="ghost"
          className="mobile-only dock-layers"
          onClick={() => openPanel("layers")}
          aria-label="Open system layers"
        >
          <Layers3 size={20} />
          <span>Systems</span>
        </Button>
        <div className="explode-control">
          <div className="explode-label">
            <label id="explode-label">Explode anatomy</label>
            <output>
              {Math.round(state.explode * 100)}
              <span>%</span>
            </output>
          </div>
          <Slider
            aria-labelledby="explode-label"
            min={0}
            max={100}
            step={1}
            value={[state.explode * 100]}
            onValueChange={(v) =>
              setState((s) => ({
                ...s,
                explode: (Array.isArray(v) ? v[0] : v) / 100,
                view: (Array.isArray(v) ? v[0] : v) > 80 ? "front" : s.view,
                rotate: false,
              }))
            }
          />
          <div className="slider-endpoints">
            <span>Assembled</span>
            <span>Every piece</span>
          </div>
        </div>
        <Button
          variant="ghost"
          className="dock-reset"
          onClick={reset}
          aria-label="Assemble and reset"
        >
          <RotateCcw size={18} />
          <span>Reset</span>
        </Button>
      </div>
      <footer className="studio-footer">
        <span>
          {state.explode > 0.8 ? "Drag to pan" : "Drag to orbit"} <b>·</b> Pinch to zoom <b>·</b>{" "}
          Tap to inspect
        </span>
        <Button
          variant="ghost"
          onClick={() => {
            setDetails(false);
            setPanel(null);
            setAbout(true);
          }}
        >
          Source & credits <ArrowUpRight size={12} />
        </Button>
      </footer>
      {progress < 100 && !error && (
        <div className="loading glass" role="status">
          <Activity size={18} />
          <div>
            <strong>Preparing the anatomy</strong>
            <span>
              {progress}% · Loading {atlas?.parts.length.toLocaleString() ?? "2,234"} pieces
            </span>
            <div className="loading-track">
              <i style={{ width: `${progress}%` }} />
            </div>
          </div>
        </div>
      )}
      {error && (
        <div className="loading glass error" role="alert">
          <p>{error}</p>
          <Button variant="ghost" onClick={() => location.reload()}>
            Reload viewer
          </Button>
        </div>
      )}
      <Sheet
        open={details && selectedParts.length > 0}
        modal={false}
        disablePointerDismissal
        onOpenChange={setDetails}
      >
        <SheetContent
          initialFocus={detailTitle}
          className={`detail-sheet glass ${state.isolate ? "is-isolated" : ""}`}
          showCloseButton={true}
        >
          <div className="detail-header">
            <div className="detail-accent" style={{ background: system?.color }} />
            <div className="eyebrow">{system?.name ?? "ANATOMY"}</div>
            <SheetTitle ref={detailTitle} tabIndex={-1} className="structure-title">
              {chosen?.name}
            </SheetTitle>
          </div>
          <div className="detail-scroll" key={`${chosen?.id}-${state.isolate}`}>
            <SheetDescription className="structure-description">
              {chosen && selected ? explanation(chosen.name, selected.system) : ""}
            </SheetDescription>
            {chosen && !EXPLANATIONS[chosen.name.toLowerCase()] && (
              <span className="context-note">
                System overview · structure identified from source anatomy
              </span>
            )}
            <div className="structure-meta">
              <span>
                Atlas reference<strong>{chosen?.id}</strong>
              </span>
              <span>
                Selected pieces<strong>{state.selected.length.toLocaleString()}</strong>
              </span>
            </div>
            {selectedAttachments.slice(0, 6).map((a) => (
              <div className="attachment-info" key={a.name}>
                <h3>{a.name}</h3>
                <p>
                  <strong>Origin</strong> {a.originText}
                </p>
                <p>
                  <strong>Insertion</strong> {a.insertionText}
                </p>
                <div className="attachment-sources">
                  {a.sources.map((url) => (
                    <a
                      key={url}
                      className="source-link"
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {sourceLabel(url)} <ArrowUpRight size={12} />
                    </a>
                  ))}
                </div>
              </div>
            ))}
            {selectedAttachments.length > 6 && (
              <p className="context-note">
                And {selectedAttachments.length - 6} more muscles with attachments.
              </p>
            )}
            {state.isolate && (
              <div className="member-list">
                <h3>Add a bone</h3>
                <Input
                  className="bone-search"
                  value={boneQuery}
                  onChange={(e) => setBoneQuery(e.target.value)}
                  placeholder="Humerus, scapula, rib…"
                  aria-label="Add a bone to the view"
                />
                {boneResults.map((p) => (
                  <Button
                    variant="ghost"
                    key={p.id}
                    onClick={() => {
                      setState((s) => withPinned(s, [p.id]));
                      setBoneQuery("");
                    }}
                  >
                    <span>{p.name}</span>
                    <Plus size={14} />
                  </Button>
                ))}
                {boneQuery.trim() && boneResults.length === 0 && <p>No bones match.</p>}
              </div>
            )}
            {state.isolate && pinnedParts.length > 0 && (
              <div className="member-list">
                <h3>Added to view ({pinnedParts.length})</h3>
                {pinnedParts.slice(0, 50).map((p) => (
                  <Button
                    variant="ghost"
                    key={p.id}
                    onClick={() => setState((s) => withPinToggled(s, p.id))}
                    aria-label={`Remove ${p.name} from view`}
                  >
                    <span>{p.name}</span>
                    <X size={14} />
                  </Button>
                ))}
                {pinnedParts.length > 50 && <p>And {pinnedParts.length - 50} more.</p>}
              </div>
            )}
            {selectedParts.length > 1 && (
              <div className="member-list">
                <h3>Included structures</h3>
                {selectedParts.slice(0, 50).map((p) => (
                  <Button variant="ghost" key={p.id} onClick={() => choosePart(p.id)}>
                    <span>{p.name}</span>
                    <ChevronRight size={14} />
                  </Button>
                ))}
                {selectedParts.length > 50 && (
                  <p>And {selectedParts.length - 50} more modeled pieces.</p>
                )}
              </div>
            )}
            <a
              className="source-link"
              href="https://lifesciencedb.jp/bp3d/"
              target="_blank"
              rel="noreferrer"
            >
              View anatomical source <ArrowUpRight size={14} />
            </a>
          </div>
          <div className="detail-actions">
            {attachedBones.length > 0 &&
              !(state.isolate && attachedBones.every((id) => state.pinned.includes(id))) && (
                <Button className="primary-action" onClick={() => isolateWith(attachedBones)}>
                  <Link2 size={18} />
                  Show attachments
                  <ChevronRight size={16} />
                </Button>
              )}
            {unmappedMuscles.length > 0 && (
              <Button
                variant="ghost"
                className="secondary-action"
                title="Estimate from bounding boxes, not true attachments"
                onClick={() =>
                  isolateWith(nearbyBones(atlas?.parts ?? [], unmappedMuscles).map((p) => p.id))
                }
              >
                Nearby bones (estimate)
              </Button>
            )}
            <Button
              className={`primary-action ${state.isolate ? "active" : ""}`}
              onClick={() => setState((s) => ({ ...s, isolate: !s.isolate, explode: 0 }))}
            >
              <Focus size={18} />
              {state.isolate ? "Show surrounding anatomy" : "Isolate structure"}
              <ChevronRight size={16} />
            </Button>
            <div className="secondary-actions">
              <label className="ghost-toggle">
                <Ghost size={14} />
                Ghost others <kbd>G</kbd>
                <Switch
                  checked={state.ghost}
                  onCheckedChange={(ghost) => setState((s) => ({ ...s, ghost }))}
                  aria-label="Ghost other structures"
                />
              </label>
              <Button
                variant="ghost"
                className="secondary-action"
                onClick={hideSelection}
                title="Hide the selection. Alt-click hides a structure; Ctrl/Cmd-click adds it to the view."
              >
                <EyeOff size={14} />
                Hide
              </Button>
              <Button
                variant="ghost"
                className="secondary-action"
                onClick={() => {
                  setState((s) => ({ ...s, selected: [], pinned: [], isolate: false }));
                  setDetails(false);
                }}
              >
                Clear selection
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
      {menu && (
        <div
          className="part-menu glass"
          role="menu"
          aria-label={parts.get(menu.id)?.name}
          style={{
            left: Math.min(menu.x, innerWidth - 190),
            top: Math.min(menu.y, innerHeight - (state.isolate ? 230 : 185)),
          }}
        >
          <strong>{parts.get(menu.id)?.name}</strong>
          <Button
            variant="ghost"
            role="menuitem"
            onClick={() => {
              setState((s) => withHidden(s, [menu.id]));
              setMenu(null);
            }}
          >
            Hide
          </Button>
          {state.isolate && (
            <Button
              variant="ghost"
              role="menuitem"
              onClick={() => {
                setState((s) => withPinned(s, [menu.id]));
                setMenu(null);
              }}
            >
              Add to view
            </Button>
          )}
          <Button variant="ghost" role="menuitem" onClick={() => setMenu(null)}>
            Cancel
          </Button>
        </div>
      )}
      <Sheet open={about} onOpenChange={setAbout}>
        <SheetContent className="about-sheet glass">
          <div className="eyebrow">SOURCE & SCOPE</div>
          <SheetTitle className="structure-title">A body, revealed.</SheetTitle>
          <SheetDescription>
            Explore the adult male reference anatomy from BodyParts3D.
          </SheetDescription>
          <div className="about-copy">
            <p>
              <strong>Male · BodyParts3D</strong>
              <br />
              2,234 individual meshes and 3,432 named concepts from an adult male reference anatomy.
            </p>
            <p>
              This reference does not contain every human structure or variation. Named concepts can
              contain multiple pieces; each source mesh is rendered once.
            </p>
            <p>
              Colors and system groupings are designed for exploration. The geometry is simplified
              for the web, and short explanations provide general educational context. This is an
              anatomical reference, not a diagnostic or surgical tool.
            </p>
            <h3>Source</h3>
            <p>
              BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0
              International.
            </p>
            <a
              href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html"
              target="_blank"
              rel="noreferrer"
            >
              Dataset license <ArrowUpRight size={14} />
            </a>
            <a
              href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html"
              target="_blank"
              rel="noreferrer"
            >
              Original geometry & metadata <ArrowUpRight size={14} />
            </a>
            <a
              href="https://academic.oup.com/nar/article/37/suppl_1/D782/1000752"
              target="_blank"
              rel="noreferrer"
            >
              Read the source publication <ArrowUpRight size={14} />
            </a>
            <h3>Muscle attachments</h3>
            <p>
              Origins and insertions are compiled from the TTUHSC gross anatomy muscle tables and
              the Foundational Model of Anatomy (CC BY 3.0), with Wikipedia for muscle parts. Bony
              attachments map to whole bone meshes; left sides mirror the right.
            </p>
            <a href="/ATTRIBUTION.md" target="_blank" rel="noreferrer">
              Attachment sources and license <ArrowUpRight size={14} />
            </a>
          </div>
        </SheetContent>
      </Sheet>
    </main>
  );
}
