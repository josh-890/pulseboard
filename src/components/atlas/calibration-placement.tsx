"use client";

import { useAssessPhoto, useOpenPhoto } from "@/components/atlas/calibration-photo-viewer";
import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { Trash2, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { CalibrationCategoryTable } from "@/components/atlas/calibration-category-table";
import { CalibrationCompare, type CompareEdit, type CompareOpen } from "@/components/atlas/calibration-compare";
import type { ComparePhoto } from "@/components/atlas/calibration-compare-photo";
import { CalibrationBucket, matchesFilter, type BucketFilter, type BucketItem } from "@/components/atlas/calibration-bucket";
import { CalibrationManage, type ManageItem } from "@/components/atlas/calibration-manage";
import { CalibrationLadder, type LadderThumb } from "@/components/atlas/calibration-ladder";
import { CalibrationCoverage, type CoverageSelection } from "@/components/atlas/calibration-coverage";
import { CalibrationCategoryStrip, type ExampleValue, type StripCategory } from "@/components/atlas/calibration-category-strip";
import { CalibrationDetailsPicker } from "@/components/atlas/calibration-details-picker";
import { CalibrationLevelExamples } from "@/components/atlas/calibration-level-examples";
import { CalibrationRuler, type RulerMarker } from "@/components/atlas/calibration-ruler";
import { CalibrationSuggestion } from "@/components/atlas/calibration-suggestion";
import { ScaleAttributeHelp } from "@/components/atlas/scale-attribute-help";
import { CalibrationAnchorGuide } from "@/components/atlas/calibration-anchor-guide";
import { CalibrationAxisSort, type SortPhoto } from "@/components/atlas/calibration-axis-sort";
import { createCategoryAction, deleteCategoryAction, deleteRatingAction, mergeCategoryAction, importCalibrationCollectionAction, recordRatingAction, recordRatingsAction, removeCalibrationPhotosAction, restoreCalibrationPhotosAction, setLevelExampleAction, setLevelTargetAction, setPlacedExampleAction, setPlacedLevelsAction, setPlacedWomanAction, updateCategoryAction } from "@/lib/actions/scale-calibration-actions";
import { useStoredValue } from "@/lib/hooks/use-stored-value";
import { DETAILS, DETAILS_KEY } from "@/lib/scale-coverage";
import { anchorLabel, ANCHORS, isOpening, type LevelExample } from "@/lib/scale-anchors";
import { BOUNDARY_HELP } from "@/lib/scale-explanations";
import { nextRound4, round4Plan, type ScaleRatingView } from "@/lib/scale-calibration";
import { categoryFit, fitPoints, ladderRows, placementState, removalChecks, round4State } from "@/lib/scale-categories";
import { suggest, type SuggestionFit } from "@/lib/scale-suggestion";
import { addressToCheck, beyondRange, openingByTheWay, STRAIN_PORT, strainAllowed, withLevel, withoutLevel } from "@/lib/scale-strain";
import { userLevels } from "@/lib/scale-rules";
import type { CalibrationData, CalibrationProfile, RemovedPhoto } from "@/lib/services/scale-calibration-service";
import { cn } from "@/lib/utils";

export type CalibrationPlacementProps = {
  data: CalibrationData;
  ratings: ScaleRatingView[];
  onRatings: Dispatch<SetStateAction<ScaleRatingView[]>>;
  examples: Record<string, ExampleValue>;
  onExamples: Dispatch<SetStateAction<Record<string, ExampleValue>>>;
};

/** the display axes, always shown; other attributes only when set or opened */
const ALWAYS = ["E", "Z", "VP", "UP", "VA", "UA", "M", "U", "F", "R", "O"];
const HISTORY_KEY = "pulseboard.calibration.history";
const SUGGESTION_KEY = "pulseboard.calibration.suggestion";
const MODE_KEY = "pulseboard.calibration.mode";

// Round 4 (v2, 2026-12-21): a real photo (or a vignette) at a time, placed on the ruler with the boundaries as
// landmarks. Its levels are set on the page and saved at once — the user's own description of the photo, the fit reads
// it with the value. Enter takes the value, Backspace takes the last one of this visit back. The bucket strip shows every
// photo with its state and lets any be chosen (a grid cell narrows it); the placed values stay as markers on the ruler,
// hovering one shows its photos. Placing a placed photo again replaces its value for the fit, the old one stays as
// history. During a repeat the photo's own marker is hidden.
// Since 2026-12-21 the value belongs to the category: placing a photo of a category places the category (the photo
// becomes its reference photo), every photo of it takes that value moved by its Details; a photo without a category is
// its own single category. A repeat is blind (no category shown) and values nothing. The ladder below lists every
// category and single photo by value with all its photos.
export function CalibrationPlacement({ data, ratings, onRatings, examples, onExamples: setExamples }: CalibrationPlacementProps) {
  const openPhoto = useOpenPhoto();
  const salt = data.version?.id ?? "";
  const [levels, setLevels] = useState<Record<string, Record<string, number>>>(() => Object.fromEntries(data.profiles.filter((p) => p.kind === "PLACED").map((p) => [p.id, p.levels])));
  // the axes a rule set per photo (2026-12-28) — shown apart, the user's own levels are the rest
  const [rules, setRules] = useState<Record<string, string[]>>(() => Object.fromEntries(data.profiles.filter((p) => p.kind === "PLACED").map((p) => [p.id, p.ruleKeys])));
  // the levels' target counts in the sort by axis, as changed on this page
  const [targets, setTargets] = useState<Record<string, number | null>>({});
  // Card (one photo, all axes, value) or Sort by axis (2026-12-28)
  const [modeStored, setModeStored] = useStoredValue<"card" | "sort">(MODE_KEY, "card");
  const mode = modeStored === "sort" ? "sort" : "card";
  const [set, setSet] = useState<{ key: string; value: number | null }>({ key: "", value: null });
  const [mine, setMine] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [women, setWomen] = useState<Record<string, string | null>>(() => Object.fromEntries(data.profiles.filter((p) => p.kind === "PLACED").map((p) => [p.id, p.contributionId])));
  const [categories, setCategories] = useState(data.categories);
  const [category, setCategory] = useState<string | null>(null);
  const router = useRouter();
  const [compare, setCompare] = useState<CompareOpen | null>(null);
  // the photos marked as examples of a VP / VA stage per anatomy anchor (2026-12-22)
  const [levelExamples, setLevelExamples] = useState<LevelExample[]>(data.levelExamples);
  const [notice, setNotice] = useState<string | null>(null);
  // removing photos (2026-12-23): the last removal of untouched photos can be taken back; a worked photo on the card asks first
  const [removedUndo, setRemovedUndo] = useState<RemovedPhoto[] | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  // the workbench's undo (2026-12-23): the last changes of levels, Details, names and values, newest last
  const [edits, setEdits] = useState<{ label: string; undo: () => Promise<void> }[]>([]);
  const pushEdit = (label: string, undo: () => Promise<void>) => setEdits((xs) => [...xs.slice(-29), { label, undo }]);
  // History (2026-12-22): the photos' own earlier placements — off by default while the values mean little yet
  const [historyStored, setHistoryStored] = useStoredValue<"0" | "1">(HISTORY_KEY, "0");
  const history = historyStored === "1";
  const toggleHistory = (on: boolean) => setHistoryStored(on ? "1" : "0");
  // the coverage counts the Details beside the levels (never saved as a level)
  const placedLevels = useMemo(() => data.profiles.filter((p) => p.kind === "PLACED" && p.mediaItemId).map((p) => {
    const d = examples[p.id]?.details;
    return d == null ? levels[p.id] ?? {} : { ...levels[p.id], [DETAILS_KEY]: d };
  }), [data.profiles, levels, examples]);
  /** the boundaries a category may exemplify: live boundary id → its label in this version */
  const boundaries = useMemo(() => data.profiles.flatMap((p) => (p.kind === "BOUNDARY" && p.boundaryId ? [{ id: p.boundaryId, label: p.label }] : [])), [data.profiles]);
  const shownAt = useRef(0);
  const byId = useMemo(() => new Map(data.profiles.map((p) => [p.id, p])), [data.profiles]);
  const unitPhotos = useMemo(() => data.profiles.filter((p) => p.kind === "PLACED").map((p) => ({ profileId: p.id, categoryId: examples[p.id]?.categoryId ?? null, details: examples[p.id]?.details ?? null })), [data.profiles, examples]);
  const state = useMemo(() => placementState(unitPhotos, ratings), [unitPhotos, ratings]);

  // the suggested value (2026-12-27): the model is fitted on the server (~1–2 s, GET /api/scale-calibration/suggestion) whenever the placed values change,
  // the card evaluates it for its levels at once; a switch hides it (to judge blind first)
  const [suggestionStored, setSuggestionStored] = useStoredValue<"0" | "1">(SUGGESTION_KEY, "1");
  const suggestionOn = suggestionStored !== "0";
  const [suggestionFit, setSuggestionFit] = useState<SuggestionFit | null>(null);
  const [suggestionLoading, setSuggestionLoading] = useState(false);
  const [suggestionError, setSuggestionError] = useState<string | null>(null);
  const fitKey = useMemo(() => fitPoints(state).map((x) => `${x.profileId}=${x.value}`).sort().join(","), [state]);
  useEffect(() => {
    if (!suggestionOn) return;
    let live = true;
    const t = setTimeout(() => {
      setSuggestionLoading(true);
      // a route, not a server action: actions run one after another and the fit would hold up the card's writes
      void fetch("/api/scale-calibration/suggestion", { cache: "no-store" })
        .then(async (res) => ({ ok: res.ok, body: (await res.json()) as { fit?: SuggestionFit | null; error?: string } }))
        .then(({ ok, body }) => {
          if (!live) return;
          setSuggestionLoading(false);
          if (!ok) { setSuggestionError(body.error ?? "could not compute the suggestion"); return; }
          setSuggestionError(body.fit ? null : "no model yet (nothing judged)");
          setSuggestionFit(body.fit ?? null);
        })
        .catch(() => { if (live) { setSuggestionLoading(false); setSuggestionError("could not compute the suggestion"); } });
    }, 400);
    return () => { live = false; clearTimeout(t); };
  }, [fitKey, suggestionOn]);
  const r4 = useMemo(() => round4State(state, ratings), [state, ratings]);
  const plan = useMemo(() => round4Plan(data.profiles, ratings, salt, r4), [data.profiles, ratings, salt, r4]);
  const [pick, setPick] = useState<string | null>(null);
  const [manageOpen, setManageOpen] = useState(false);
  // the viewer's Assess (2026-12-24): the photo shown becomes the photo on the card — Compare and Manage close
  const assess = useCallback((id: string) => { setCompare(null); setManageOpen(false); setPick(id); window.scrollTo({ top: 0, behavior: "smooth" }); }, []);
  useAssessPhoto(assess);
  const [filter, setFilter] = useState<BucketFilter>("all");
  const [sel, setSel] = useState<CoverageSelection | null>(null);
  const step = useMemo(() => (pick ? { profileId: pick, repeatOfId: null } : nextRound4(plan, ratings, r4.placed)), [pick, plan, ratings, r4]);
  const profile: CalibrationProfile | undefined = step ? byId.get(step.profileId) : undefined;
  const lv = profile ? levels[profile.id] ?? {} : {};
  const done = r4.placed.size;
  const short = useCallback((l: Record<string, number>) => data.attributes.filter((a) => (l[a.key] ?? 0) > 0).map((a) => `${a.key}${l[a.key]}`).join(" "), [data.attributes]);
  const thumbOf = (id: string) => byId.get(id)?.photos[0]?.url ?? null;
  const bucket: BucketItem[] = plan.filter((x) => !x.repeatOfId).map((x) => {
    const l = levels[x.profileId] ?? {};
    const v = state.photos.get(x.profileId)?.value ?? null;
    return { profileId: x.profileId, thumb: thumbOf(x.profileId), status: v != null ? "placed" : Object.values(l).some((o) => o > 0) ? "levels" : "new", value: v, short: short(l), categoryId: examples[x.profileId]?.categoryId ?? null };
  });
  const bucketShown = sel ? bucket.filter((b) => sel.test(levels[b.profileId] ?? {})) : bucket;
  // the placed categories and single photos with their photos, grouped where they lie within 0.1 of each other; a
  // repeat hides its own unit
  const stepUnit = step ? state.photos.get(step.profileId)?.unitKey : undefined;
  const markers: RulerMarker[] = [];
  for (const u of [...state.units.values()].filter((x) => x.value != null && !(step?.repeatOfId && x.key === stepUnit)).sort((a, b) => a.value! - b.value!)) {
    const items = u.members.map((id) => ({ profileId: id, thumb: thumbOf(id), short: short(levels[id] ?? {}), value: state.photos.get(id)?.value ?? u.value! }));
    const last = markers[markers.length - 1];
    if (last && u.value! - last.value <= 0.1) last.items.push(...items);
    else markers.push({ value: u.value!, items });
  }
  const landmarks = data.landmarks.map((l) => {
    const b = data.profiles.find((p) => (p.kind === "BOUNDARY" || p.kind === "ANCHOR") && p.label === l.label);
    return { ...l, help: BOUNDARY_HELP[l.label], short: b ? short(b.levels) : undefined };
  });
  const here = step && !step.repeatOfId ? state.photos.get(step.profileId) ?? null : null;
  const unit = here ? state.units.get(here.unitKey) ?? null : null;
  const unitName = unit?.categoryId ? categories.find((c) => c.id === unit.categoryId)?.name ?? "?" : null;
  const placedCount = data.profiles.filter((p) => p.kind === "PLACED").length;
  // the value belongs to the step it was set on — a new step starts empty
  const stepKey = step ? `${step.profileId}:${step.repeatOfId ?? ""}` : "";
  const value = set.key === stepKey ? set.value : null;
  const setValue = (v: number) => setSet({ key: stepKey, value: v });

  useEffect(() => { shownAt.current = Date.now(); }, [stepKey]);

  const commit = useCallback(async () => {
    if (!step || value == null || busy) return;
    setBusy(true);
    setError(null);
    const r = await recordRatingAction({ profileId: step.profileId, value, ms: Date.now() - shownAt.current, repeatOfId: step.repeatOfId });
    setBusy(false);
    if (!r.success) { setError(r.error); return; }
    onRatings([...ratings, { id: r.id, profileId: step.profileId, value, repeatOfId: step.repeatOfId, categoryId: r.categoryId }]);
    setMine((m) => [...m, r.id]);
    setPick(null);
  }, [step, value, busy, ratings, onRatings]);

  const undo = useCallback(async () => {
    const last = mine[mine.length - 1];
    if (!last || busy) return;
    setBusy(true);
    const r = await deleteRatingAction(last);
    setBusy(false);
    if (!r.success) { setError(r.error); return; }
    setMine((m) => m.slice(0, -1));
    onRatings(ratings.filter((x) => x.id !== last));
  }, [mine, busy, ratings, onRatings]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (compare || mode === "sort") return;
      if (e.key === "Backspace") { e.preventDefault(); void undo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, compare, mode]);

  // a photo's name in the undo line: its category, else its label
  const labelOf = (id: string) => {
    const c = examples[id]?.categoryId;
    return (c && categories.find((x) => x.id === c)?.name) || byId.get(id)?.label || "photo";
  };
  // `next` = the user's own levels; the server adds what the rules set and returns both (2026-12-28)
  const writeLevels = async (id: string, next: Record<string, number>) => {
    setLevels((m) => ({ ...m, [id]: next }));
    setRules((m) => ({ ...m, [id]: [] }));
    setNotice(null);
    const r = await setPlacedLevelsAction(id, next);
    if (!r.success) { setError(r.error); return false; }
    setLevels((m) => ({ ...m, [id]: r.levels }));
    setRules((m) => ({ ...m, [id]: r.rule }));
    // an example of a stage the photo no longer has is dropped
    if (r.dropped.length) {
      const gone = levelExamples.filter((e) => r.dropped.includes(e.id));
      setLevelExamples((xs) => xs.filter((e) => !r.dropped.includes(e.id)));
      setNotice(`No longer an example: ${gone.map((e) => `${e.attributeKey} ${e.ordinal} · ${e.anchor}`).join(", ")} — the stage changed.`);
    }
    return true;
  };
  // a level of any photo — the card's and the workbench's; undo puts every level of the photo back (a dropped anchor
  // example stays dropped)
  // null takes the level away ("not set"); setting a level a rule set makes it the user's own
  const correctFor = async (id: string, key: string, ordinal: number | null) => {
    const all = levels[id] ?? {};
    const ruled = rules[id] ?? [];
    const before = userLevels(all, ruled);
    if (before[key] === (ordinal ?? undefined)) return;
    const next = ordinal == null ? withoutLevel(before, key) : withLevel(before, key, ordinal);
    const name = (o: number | undefined) => (o === undefined ? "–" : String(o));
    if (await writeLevels(id, next)) pushEdit(`${key} ${name(all[key])}${ruled.includes(key) ? " (rule)" : ""}→${name(ordinal ?? undefined)} · ${labelOf(id)}`, async () => { await writeLevels(id, before); });
  };
  // several axes in one write and one undo (2027-01-02: n.a. on Z — the opening, then its strain)
  const correctManyFor = async (id: string, patch: [string, number][]) => {
    const all = levels[id] ?? {};
    const ruled = rules[id] ?? [];
    const before = userLevels(all, ruled);
    const next = patch.reduce((acc, [k, o]) => withLevel(acc, k, o), before);
    const text = patch.map(([k, o]) => `${k} ${all[k] === undefined ? "–" : all[k]}→${o}`).join(", ");
    if (await writeLevels(id, next)) pushEdit(`${text} · ${labelOf(id)}`, async () => { await writeLevels(id, before); });
  };
  const correct = async (key: string, ordinal: number | null) => { if (profile) await correctFor(profile.id, key, ordinal); };
  const setTarget = async (levelId: string, target: number | null) => {
    setError(null);
    const r = await setLevelTargetAction(levelId, target);
    if (!r.success) { setError(r.error); return; }
    setTargets((m) => ({ ...m, [levelId]: target }));
  };
  const markExample = async (key: string, anchor: string | null) => {
    if (!profile) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    const r = await setLevelExampleAction(profile.id, key, anchor);
    setBusy(false);
    if (!r.success) { setError(r.error); return; }
    setLevelExamples((xs) => [...xs.filter((e) => !(e.profileId === profile.id && e.attributeKey === key)), ...(r.example ? [r.example] : [])]);
  };

  const setExample = async (patch: Partial<ExampleValue>) => { if (profile) await setExampleFor(profile.id, patch); };
  const setExampleFor = async (id: string, patch: Partial<ExampleValue>) => {
    setExamples((m) => ({ ...m, [id]: { ...(m[id] ?? { categoryId: null, note: null, details: null }), ...patch } }));
    const r = await setPlacedExampleAction(id, patch);
    if (!r.success) { setError(r.error); return false; }
    // joining an unplaced category brought this photo's own value along as the category's
    const adopted = r.adopted;
    if (adopted) onRatings((xs) => [...xs, adopted]);
    return adopted ?? true;
  };
  // a photo's category changed (card tile, ×, Compare's "Move to …") — always undoable (2026-12-27): undo takes back a
  // value the move brought into an unplaced category, then puts the photo back where it was
  const setCategoryFor = async (id: string, categoryId: string | null) => {
    const before = examples[id]?.categoryId ?? null;
    if (before === categoryId) return;
    const nameOf = (c: string | null) => (c ? categories.find((x) => x.id === c)?.name ?? "?" : "none");
    const label = byId.get(id)?.label ?? "photo";
    const r = await setExampleFor(id, { categoryId });
    if (!r) return;
    pushEdit(`Category “${nameOf(before)}” → “${nameOf(categoryId)}” · ${label}`, async () => {
      if (r !== true) {
        const d = await deleteRatingAction(r.id);
        if (!d.success) { setError(d.error); return; }
        onRatings((xs) => xs.filter((x) => x.id !== r.id));
      }
      await setExampleFor(id, { categoryId: before });
    });
  };
  const detailsFor = async (id: string, details: number | null) => {
    const before = examples[id]?.details ?? null;
    if (before === details) return;
    await setExampleFor(id, { details });
    const name = (d: number | null) => (d == null ? "–" : DETAILS[d]);
    pushEdit(`Details ${name(before)}→${name(details)} · ${labelOf(id)}`, async () => { await setExampleFor(id, { details: before }); });
  };
  // the compare view's writes: placements through the photos given (all or none), a photo moved to another category;
  // undo deletes the new placements, so the values before come back
  const place = async (inputs: { profileId: string; value: number }[]) => {
    if (!inputs.length || busy) return false;
    setBusy(true);
    setError(null);
    const r = await recordRatingsAction(inputs);
    setBusy(false);
    if (!r.success) { setError(r.error); return false; }
    const added = r.ratings;
    onRatings((xs) => [...xs, ...added]);
    pushEdit(inputs.length > 1 ? "Swapped the values" : `“${labelOf(inputs[0]!.profileId)}” at ${inputs[0]!.value.toFixed(1)}`, async () => {
      for (const x of added) {
        const d = await deleteRatingAction(x.id);
        if (!d.success) { setError(d.error); return; }
      }
      onRatings((xs) => xs.filter((x) => !added.some((a) => a.id === x.id)));
    });
    return true;
  };
  const undoEdit = async () => {
    const e = edits[edits.length - 1];
    if (!e || busy) return;
    setEdits((xs) => xs.slice(0, -1));
    setBusy(true);
    setError(null);
    await e.undo();
    setBusy(false);
  };
  // the card's own undo (2026-12-27): Ctrl+Z / the button under the categories take back the last edit (category, Details,
  // levels) while Compare is closed — Compare keeps its own line for the same list
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (compare || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z" || e.shiftKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      e.preventDefault();
      void undoEdit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const move = async (id: string, categoryId: string | null) => {
    setError(null);
    await setCategoryFor(id, categoryId);
  };
  const createCategory = async (name: string, boundaryId: string | null) => {
    const r = await createCategoryAction(name, boundaryId);
    if (!r.success) { setError(r.error); return null; }
    setCategories((cs) => [...cs, r.category].sort((a, b) => a.name.localeCompare(b.name)));
    return r.category.id;
  };
  const renameCategory = async (id: string, name: string) => {
    const before = categories.find((c) => c.id === id)?.name;
    if (!before || before === name) return;
    if (await changeCategory(id, { name })) pushEdit(`Renamed “${before}” → “${name}”`, async () => { await changeCategory(id, { name: before }); });
  };
  // naming a single photo founds a category with it (it brings its value along, as on joining an unplaced category)
  const nameSingle = async (profileId: string, name: string) => {
    const id = await createCategory(name, null);
    if (!id) return null;
    await setExampleFor(profileId, { categoryId: id });
    setNotice(`New category “${name}” with this photo.`);
    return id;
  };
  const compareEdit: CompareEdit = {
    onLevel: (id, k, o) => void correctFor(id, k, o),
    onDetails: (id, d) => void detailsFor(id, d),
    onRename: (id, n) => void renameCategory(id, n),
    onName: nameSingle,
    lastEdit: edits[edits.length - 1]?.label ?? null,
    onUndo: () => void undoEdit(),
    notice,
  };
  const linkCategory = async (id: string, boundaryId: string | null) => { await changeCategory(id, { boundaryId }); };
  // managing the categories (2026-12-22): rename, describe, link; delete an empty one; merge one into another
  const changeCategory = async (id: string, patch: { name?: string; boundaryId?: string | null; description?: string | null }) => {
    setError(null);
    const r = await updateCategoryAction(id, patch);
    if (!r.success) { setError(r.error); return false; }
    const clean = { ...patch, ...(patch.name !== undefined ? { name: patch.name.trim().replace(/\s+/g, " ") } : {}), ...(patch.description !== undefined ? { description: patch.description?.trim() || null } : {}) };
    setCategories((cs) => cs.map((c) => (c.id === id ? { ...c, ...clean } : c)).sort((a, b) => a.name.localeCompare(b.name)));
    return true;
  };
  const removeCategory = async (id: string) => {
    setError(null);
    setBusy(true);
    const r = await deleteCategoryAction(id);
    setBusy(false);
    if (!r.success) { setError(r.error); return; }
    setCategories((cs) => cs.filter((c) => c.id !== id));
    if (category === id) setCategory(null);
  };
  const mergeCategories = async (from: string, to: string) => {
    setError(null);
    setBusy(true);
    const r = await mergeCategoryAction(from, to);
    setBusy(false);
    if (!r.success) { setError(r.error); return; }
    const source = categories.find((c) => c.id === from);
    setCategories((cs) => cs.filter((c) => c.id !== from).map((c) => (c.id === to && !c.boundaryId && source?.boundaryId ? { ...c, boundaryId: source.boundaryId } : c)));
    setExamples((m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v.categoryId === from ? { ...v, categoryId: to } : v])));
    // the source's placements stay as the photos' own (the deleted category's id is cleared, as in the database)
    onRatings([...ratings.map((x) => (x.categoryId === from ? { ...x, categoryId: null } : x)), ...(r.adopted ? [r.adopted] : [])]);
    if (category === from) setCategory(to);
  };
  const ladder = ladderRows(state, unitPhotos.map((p) => ({ ...p, levels: levels[p.profileId] ?? {}, short: short(levels[p.profileId] ?? {}) })));
  const comparePhotos = new Map<string, ComparePhoto>(unitPhotos.map((p) => {
    const pr = byId.get(p.profileId);
    return [p.profileId, { id: p.profileId, viewUrl: pr?.photos[0]?.viewUrl ?? null, thumb: thumbOf(p.profileId), label: pr?.vignette ?? pr?.label ?? "?", levels: levels[p.profileId] ?? {}, details: p.details }];
  }));
  const ladderThumbs = new Map<string, LadderThumb>(unitPhotos.map((p) => [p.profileId, { thumb: thumbOf(p.profileId), short: short(levels[p.profileId] ?? {}), label: byId.get(p.profileId)?.vignette ?? byId.get(p.profileId)?.label ?? "?", details: p.details }]));

  const shown = data.attributes.filter((a) => ALWAYS.includes(a.key) || more || (lv[a.key] ?? 0) > 0);
  // the card's category strip (2026-12-23): every category with its reference photo, value and how this photo fits it
  const attrKeys = data.attributes.map((a) => a.key);
  const nominalKeys = new Set(data.attributes.filter((a) => a.nominal).map((a) => a.key));
  const stripCategories: StripCategory[] = profile ? categories.map((c) => {
    const u = state.units.get(c.id);
    const ref = u?.referenceId ?? u?.members[0] ?? null;
    const others = (u?.members ?? []).filter((id) => id !== profile.id);
    return {
      id: c.id, name: c.name, boundaryId: c.boundaryId, description: c.description ?? null, thumb: ref ? thumbOf(ref) : null, referenceId: ref,
      value: u?.value ?? null, count: u?.members.length ?? 0, fit: categoryFit(lv, others.map((id) => levels[id] ?? {}), attrKeys, nominalKeys),
    };
  }) : [];

  // the suggestion for the card's photo: the model's band, and the three placed categories nearest by their axes
  const suggestion = suggestionOn && suggestionFit && profile?.kind === "PLACED" ? suggest(suggestionFit, lv) : null;
  const neighbours = suggestionOn && profile?.kind === "PLACED" ? stripCategories
    .filter((c) => c.value != null && c.fit && c.id !== examples[profile.id]?.categoryId)
    .sort((a, b) => a.fit!.distance - b.fit!.distance || Math.abs(a.value! - (suggestion?.value ?? a.value!)) - Math.abs(b.value! - (suggestion?.value ?? b.value!)) || a.name.localeCompare(b.name))
    .slice(0, 3).map((c) => ({ id: c.id, name: c.name, value: c.value!, differs: c.fit!.differs })) : [];

  // removing photos from the calibration (2026-12-23): what each would cost — untouched · worked · protected
  const removal = new Map(removalChecks(
    unitPhotos.map((p) => ({ ...p, levels: levels[p.profileId] ?? {}, note: examples[p.profileId]?.note ?? null })), ratings, levelExamples,
    unitPhotos.filter((p) => byId.get(p.profileId)?.mediaItemId).map((p) => p.profileId),
    { category: (id) => categories.find((c) => c.id === id)?.name ?? "?", anchor: (k, a) => { const d = isOpening(k) ? ANCHORS[k].find((x) => x.key === a) : undefined; return d ? anchorLabel(d) : a; } },
  ).map((c) => [c.profileId, c]));
  const manageItems: ManageItem[] = bucket.flatMap((b) => {
    const pr = byId.get(b.profileId);
    const check = removal.get(b.profileId);
    if (!pr?.mediaItemId || !check) return [];
    const w = women[b.profileId];
    return [{ ...b, woman: w ? pr.women.find((x) => x.id === w)?.label ?? null : null, sessionId: pr.sessionId, sessionName: pr.sessionName, check }];
  });
  // the sort by axis (2026-12-28): every placed photo with its levels, rule axes and Details; the levels' targets as changed here
  // (2026-12-31) with the large view, the woman meant (or the only one, else "several women") and the set for the reserve
  const sortPhotos: SortPhoto[] = data.profiles.filter((p) => p.kind === "PLACED" && p.mediaItemId).map((p) => {
    const w = women[p.id];
    const woman = (w ? p.women.find((x) => x.id === w)?.label : null) ?? (p.women.length === 1 ? p.women[0]!.label : p.women.length ? "several women" : "?");
    return { id: p.id, thumb: thumbOf(p.id), viewUrl: p.photos[0]?.viewUrl ?? null, zoomUrl: p.photos[0]?.zoomUrl ?? null, levels: levels[p.id] ?? {}, rule: rules[p.id] ?? [], details: examples[p.id]?.details ?? null, woman, sessionId: p.sessionId, sessionName: p.sessionName };
  });
  const sortAttributes = data.attributes.map((a) => ({ ...a, levels: a.levels.map((l) => (l.id in targets ? { ...l, target: targets[l.id] } : l)) }));
  const openOnCard = (id: string) => { setModeStored("card"); setPick(id); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const removePhotos = async (ids: string[], confirmWorked: boolean): Promise<string | null> => {
    setError(null);
    const r = await removeCalibrationPhotosAction(ids, confirmWorked);
    if (!r.success) return r.error;
    const gone = new Set(ids);
    onRatings(ratings.filter((x) => !gone.has(x.profileId)));
    setLevelExamples((es) => es.filter((e) => !gone.has(e.profileId)));
    setMine((m) => m.filter((id) => ratings.some((x) => x.id === id && !gone.has(x.profileId))));
    if (step && gone.has(step.profileId)) {
      const rest = bucketShown.filter((b) => !gone.has(b.profileId));
      const at = bucketShown.findIndex((b) => b.profileId === step.profileId);
      setPick(rest[Math.min(Math.max(at, 0), rest.length - 1)]?.profileId ?? null);
    }
    const untouched = r.checks.every((c) => c.kind === "untouched");
    setRemovedUndo(untouched ? r.removed : null);
    setNotice(`Removed ${ids.length} photo${ids.length === 1 ? "" : "s"} from the calibration and “${data.collection.name}”.${untouched ? "" : " Worked photos cannot be taken back."}`);
    setConfirmRemove(null);
    router.refresh();
    return null;
  };
  const restoreRemoved = async () => {
    if (!removedUndo) return;
    setBusy(true);
    const r = await restoreCalibrationPhotosAction(removedUndo);
    setBusy(false);
    if (!r.success) { setError(r.error); return; }
    setRemovedUndo(null);
    setNotice(`Took ${r.restored} photo${r.restored === 1 ? "" : "s"} back.`);
    router.refresh();
  };
  const removeCurrent = async () => {
    if (!profile) return;
    const c = removal.get(profile.id);
    if (!c) return;
    if (c.kind === "protected") { setError(`Not removed: ${c.reason}`); return; }
    if (c.kind === "worked" && confirmRemove !== profile.id) { setConfirmRemove(profile.id); return; }
    setBusy(true);
    const err = await removePhotos([profile.id], c.kind === "worked");
    setBusy(false);
    if (err) setError(err);
  };

  const take = async () => {
    setBusy(true);
    setError(null);
    const r = await importCalibrationCollectionAction();
    setBusy(false);
    if (!r.success) { setError(r.error); return; }
    router.refresh();
  };

  const chooseWoman = async (id: string | null) => {
    if (!profile) return;
    setWomen((m) => ({ ...m, [profile.id]: id }));
    const r = await setPlacedWomanAction(profile.id, id);
    if (!r.success) setError(r.error);
  };

  return (
    <div className="space-y-4">
      <div className="inline-flex rounded-lg border border-white/15 p-0.5 text-xs" role="group" aria-label="Way of working">
        {([["card", "Card"], ["sort", "Sort by axis"]] as const).map(([m, label]) => (
          <button key={m} type="button" aria-pressed={mode === m} onClick={() => setModeStored(m)} data-testid={`calibration-mode-${m}`}
            className={cn("rounded-md px-3 py-1 transition-colors focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none", mode === m ? "bg-rose-500/80 text-white" : "hover:bg-white/10")}>{label}</button>
        ))}
      </div>
      {mode === "card" && <CalibrationCoverage placed={placedLevels} onSelect={(x) => { setSel(x); if (x && filter !== "all") setFilter("all"); }} selectedKey={sel?.key ?? null} />}
      <div className="flex flex-wrap items-center gap-3 text-sm" data-testid="calibration-collection">
        {data.collection.exists ? (
          data.collection.pending > 0 ? (
            <button type="button" onClick={() => void take()} disabled={busy} data-testid="calibration-collection-take"
              className="rounded-lg bg-rose-500/80 px-3 py-1.5 text-white transition-colors hover:bg-rose-500 disabled:opacity-50">
              Take {data.collection.pending} new photo{data.collection.pending === 1 ? "" : "s"} from “{data.collection.name}”
            </button>
          ) : <span className="text-muted-foreground">All photos of “{data.collection.name}” are taken.</span>
        ) : (
          <span className="text-muted-foreground">Collect the photos in a collection named “{data.collection.name}” (Collections) — they appear here to take.</span>
        )}
      </div>
      {mode === "sort" ? (
        <>
          {error && <p role="alert" className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
          {notice && <p role="status" className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-200">{notice}</p>}
          <CalibrationAxisSort open onClose={() => setModeStored("card")} attributes={sortAttributes} photos={sortPhotos} busy={busy} error={error}
            onSet={(id, k, o) => correctFor(id, k, o)} onSetMany={(id, patch) => correctManyFor(id, patch)} onDetails={(id, d) => detailsFor(id, d)} onTarget={setTarget} onOpenCard={openOnCard}
            lastEdit={edits.length ? edits[edits.length - 1]!.label : null} onUndo={() => void undoEdit()} />
        </>
      ) : <>
      {bucket.length > 0 && (
        <CalibrationBucket
          items={bucketShown}
          activeId={step && !step.repeatOfId ? step.profileId : null}
          filter={filter}
          onFilter={setFilter}
          onPick={(id) => setPick(id)}
          cell={sel ? { label: sel.label, onClear: () => setSel(null) } : null}
          categories={categories}
          category={category}
          onCategory={setCategory}
          actions={manageItems.length > 0 ? <CalibrationManage items={manageItems} collectionName={data.collection.name} onRemove={removePhotos} open={manageOpen} onOpenChange={setManageOpen} /> : null}
        />
      )}
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm">
          Where does this photo lie on the scale? Check its levels, then set its value — <span className="text-muted-foreground">click the ruler or ←/→, Enter takes it.</span>
        </p>
        <button
          type="button"
          onClick={() => void undo()}
          disabled={!mine.length || busy}
          className="text-muted-foreground hover:text-foreground inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
          data-testid="calibration-placement-undo"
        >
          <Undo2 size={13} aria-hidden="true" /> Undo <span className="font-mono opacity-60">⌫</span>
        </button>
      </div>

      {error && <p role="alert" className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
      {notice && (
        <p role="status" className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-200" data-testid="calibration-notice">
          {notice}
          {removedUndo && <> <button type="button" onClick={() => void restoreRemoved()} disabled={busy} data-testid="calibration-remove-undo" className="font-medium underline underline-offset-2 hover:no-underline disabled:opacity-50">Undo</button></>}
        </p>
      )}

      {step && profile ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]" aria-busy={busy}>
          <article data-testid="calibration-placement-card" className="bg-card/70 flex min-w-0 flex-col items-center justify-center gap-2 rounded-2xl border border-white/20 p-3 shadow-md backdrop-blur-sm">
            {profile.photos[0] ? (
              // eslint-disable-next-line @next/next/no-img-element -- local media, already sized variants
              <img src={profile.photos[0].viewUrl} alt="The photo to place" title="Double-click to view full screen" onDoubleClick={() => openPhoto(profile.id, { ids: bucketShown.filter((b) => matchesFilter(b.status, filter) && (!category || (category === "none" ? !b.categoryId : b.categoryId === category))).map((b) => b.profileId) })} data-testid="calibration-placement-photo" className="max-h-[60vh] w-auto max-w-full cursor-zoom-in rounded-lg object-contain" />
            ) : (
              <p className="max-w-prose px-4 py-10 text-center text-base">{profile.vignette ?? profile.label}</p>
            )}
            {step.repeatOfId && <p className="text-muted-foreground text-xs">A repeat — place it fresh, as if for the first time.</p>}
            {here && unit && (unitName ? (
              <p className="text-muted-foreground text-center text-xs" data-testid="calibration-unit">
                You place the category <span className="text-foreground">“{unitName}”</span> · {unit.members.length} photo{unit.members.length === 1 ? "" : "s"}
                {unit.value != null
                  ? <> · at <span className="text-foreground tabular-nums">{unit.value.toFixed(1)}</span>, {here.isReference ? "placed by this photo" : "placed by another photo"}{here.value != null && here.value !== unit.value && <> · this photo <span className="tabular-nums">{here.value.toFixed(1)}</span> (Details)</>}</>
                  : unit.stale ? <> · <span className="text-amber-300">to place again</span> (was <span className="tabular-nums">{unit.stale.value.toFixed(1)}</span>, by a photo that has left)</> : " · not placed yet"}
                {history && here.own != null && !here.isReference && <> · this photo alone <span className="tabular-nums">{here.own.toFixed(1)}</span></>}
                {" "}— a new value places the category by this photo.
                {" "}<button type="button" onClick={() => setCompare({ mode: "inside", unitKey: unit.key, candidate: here.isReference ? null : step.profileId })} data-testid="calibration-unit-compare"
                  className="text-foreground underline-offset-2 hover:underline">{unit.members.length > 1 ? "Compare with its photos" : "Open in Compare"}</button>
              </p>
            ) : here.value != null && (
              <p className="text-muted-foreground text-xs" data-testid="calibration-placed-at">Placed at <span className="tabular-nums">{here.value.toFixed(1)}</span> — a new value replaces it, the old one stays as history.
                {" "}<button type="button" onClick={() => setCompare({ mode: "inside", unitKey: unit.key, candidate: null })} data-testid="calibration-unit-compare"
                  className="text-foreground underline-offset-2 hover:underline">Open in Compare</button></p>
            ))}
            {profile.kind === "PLACED" && profile.mediaItemId && !step.repeatOfId && removal.get(profile.id) && (() => {
              const c = removal.get(profile.id)!;
              return confirmRemove === profile.id ? (
                <div role="alertdialog" aria-label="Remove this photo?" className="w-full max-w-md space-y-1.5 rounded-lg border border-amber-400/30 bg-amber-500/5 p-2 text-xs" data-testid="calibration-card-remove-confirm">
                  <p>Removing this photo loses — for good:</p>
                  <ul className="list-disc pl-4">{c.losses.map((l) => <li key={l}>{l}</li>)}</ul>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => void removeCurrent()} disabled={busy} data-testid="calibration-card-remove-for-good" className="rounded-md bg-red-500/85 px-2.5 py-1 text-white transition-colors hover:bg-red-500 disabled:opacity-50">Remove for good</button>
                    <button type="button" onClick={() => setConfirmRemove(null)} className="rounded-md border border-white/15 px-2.5 py-1 transition-colors hover:bg-white/10">Cancel</button>
                  </div>
                </div>
              ) : (
                <button type="button" onClick={() => void removeCurrent()} disabled={busy || c.kind === "protected"} data-testid="calibration-card-remove"
                  title={c.kind === "protected" ? `Protected: ${c.reason}` : c.kind === "worked" ? "Asks first — levels, values or examples would go" : "Remove this photo from the calibration and the collection"}
                  className="text-muted-foreground inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs transition-colors hover:bg-red-500/10 hover:text-red-300 focus-visible:ring-2 focus-visible:ring-red-300 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40">
                  <Trash2 className="h-3 w-3" aria-hidden="true" /> Remove from calibration
                </button>
              );
            })()}
          </article>
          <aside className="space-y-2" aria-label="Levels of this photo">
            {profile.women.length > 1 && (
              <label className="flex items-center justify-between gap-2 text-sm">
                <span className="text-muted-foreground">The woman meant</span>
                <select value={women[profile.id] ?? ""} onChange={(e) => void chooseWoman(e.target.value || null)} data-testid="calibration-woman"
                  className="bg-card max-w-[11rem] rounded-md border border-white/20 px-1.5 py-1 text-xs focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">
                  <option value="">— choose —</option>
                  {profile.women.map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}
                </select>
              </label>
            )}
            {shown.map((a) => (
              <div key={a.key} className={cn("space-y-1", beyondRange(a.key, lv) && "opacity-50")} data-beyond-range={beyondRange(a.key, lv) ? "true" : undefined}>
                <div className="flex items-center justify-between gap-2 text-sm">
                  <ScaleAttributeHelp attribute={a} current={lv[a.key] ?? 0} examples={levelExamples} thumbOf={thumbOf}>
                    <span className="text-muted-foreground"><span className="font-mono text-xs">{a.key}</span> {a.name}</span>
                  </ScaleAttributeHelp>
                  <span className="flex min-w-0 items-center gap-1">
                  {isOpening(a.key) && <CalibrationAnchorGuide attribute={a} current={lv[a.key] ?? 0} profileId={profile.id} examples={levelExamples} thumbOf={thumbOf} />}
                  {(rules[profile.id] ?? []).includes(a.key) && (
                    <span className="rounded bg-sky-500/90 px-1 text-[9px] leading-tight font-medium text-white" title="Set by a rule — choose a level to set it yourself" data-testid={`calibration-rule-${a.key}`}>rule</span>
                  )}
                  <select
                    value={lv[a.key] ?? ""}
                    title={strainAllowed(a.key, lv) ? undefined : `Only when ${STRAIN_PORT[a.key]} is in view`}
                    onChange={(e) => void correct(a.key, e.target.value === "" ? null : Number(e.target.value))}
                    aria-label={`${a.key} ${a.name}`}
                    data-testid={`calibration-level-${a.key}`}
                    className={cn("bg-card max-w-[11rem] rounded-md border px-1.5 py-1 text-xs focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40",
                      (rules[profile.id] ?? []).includes(a.key) ? "border-dashed border-sky-400 text-sky-700 dark:text-sky-200" : lv[a.key] === undefined ? "border-amber-400/50 text-muted-foreground" : "border-white/20")}
                  >
                    <option value="">– not set –</option>
                    {a.levels.map((l) => <option key={l.id} value={l.ordinal} disabled={l.ordinal > 0 && !strainAllowed(a.key, lv)}>{l.name}</option>)}
                  </select>
                  </span>
                </div>
                {openingByTheWay(a.key, lv) && (
                  <p className="text-[11px] leading-tight text-amber-700 dark:text-amber-300" data-testid={`calibration-by-the-way-${a.key}`}>
                    Z ≤ 2 — seen only by the way? Then {a.key} 0, unless something happens there.
                  </p>
                )}
                {beyondRange(a.key, lv) && (
                  <p className="text-[11px] leading-tight text-muted-foreground" data-testid={`calibration-beyond-range-${a.key}`}>
                    {beyondRange(a.key, lv)}{lv[a.key] !== undefined && " The level set stays stored."}
                  </p>
                )}
                {a.key === "Z" && addressToCheck(lv) && (
                  <p className="text-[11px] leading-tight text-amber-700 dark:text-amber-300" data-testid="calibration-address-check">{addressToCheck(lv)}</p>
                )}
                {isOpening(a.key) && profile.kind === "PLACED" && !step.repeatOfId && (
                  <CalibrationLevelExamples attributeKey={a.key} ordinal={lv[a.key] ?? 0} profileId={profile.id} examples={levelExamples} thumbOf={thumbOf} busy={busy}
                    onMark={(anchor) => void markExample(a.key, anchor)} />
                )}
              </div>
            ))}
            <button type="button" onClick={() => setMore((m) => !m)} className="text-muted-foreground hover:text-foreground text-xs underline-offset-2 hover:underline">
              {more ? "Fewer levels" : "All levels"}
            </button>
            {profile.kind === "PLACED" && !step.repeatOfId && (
              <div className="border-t border-white/10 pt-2">
                <CalibrationDetailsPicker value={examples[profile.id]?.details ?? null} onChange={(d) => void detailsFor(profile.id, d)} />
              </div>
            )}
          </aside>
          {profile.kind === "PLACED" && !step.repeatOfId && (
            <div className="lg:col-span-2">
              <CalibrationCategoryStrip
                key={profile.id}
                value={examples[profile.id] ?? { categoryId: null, note: null, details: null }}
                categories={stripCategories}
                boundaries={boundaries}
                onChange={(patch) => { const { categoryId, ...rest } = patch; if (categoryId !== undefined) void setCategoryFor(profile.id, categoryId); if (Object.keys(rest).length) void setExample(rest); }}
                onCreate={createCategory}
              />
              {edits.length > 0 && (
                <p className="text-muted-foreground mt-1.5 flex items-center justify-end gap-2 text-xs" data-testid="calibration-card-undo-line">
                  <span className="truncate">last: {edits[edits.length - 1]!.label}</span>
                  <button type="button" onClick={() => void undoEdit()} disabled={busy} data-testid="calibration-card-undo" title="Undo (Ctrl+Z)"
                    className="hover:text-foreground inline-flex shrink-0 items-center gap-1 rounded-md border border-white/15 px-2 py-0.5 transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none disabled:opacity-40">
                    <Undo2 size={12} aria-hidden="true" /> Undo
                  </button>
                </p>
              )}
            </div>
          )}
          <div className="lg:col-span-2">
            <CalibrationRuler landmarks={landmarks} value={value} disabled={busy} onChange={setValue} onCommit={() => void commit()} markers={markers} onPick={(id) => setPick(id)}
              suggestion={suggestion} neighbours={neighbours} />
            {suggestionOn && profile.kind === "PLACED" && (
              <CalibrationSuggestion className="mt-2" suggestion={suggestion} loading={suggestionLoading} unavailable={suggestionError} neighbours={neighbours} attributes={data.attributes}
                meta={suggestionFit ? { rms: suggestionFit.rms, points: suggestionFit.points, judgments: suggestionFit.judgments } : null} />
            )}
            <div className="mt-2 flex items-center justify-end gap-3">
              <label className="text-muted-foreground mr-auto flex items-center gap-1.5 text-xs" title="The model's suggested value and the nearest categories (teal) — off to judge blind first">
                <input type="checkbox" checked={suggestionOn} onChange={(e) => setSuggestionStored(e.target.checked ? "1" : "0")} className="accent-teal-500" data-testid="calibration-suggestion-toggle" />
                Suggestion
              </label>
              <span className="text-sm tabular-nums" data-testid="calibration-placement-value">{value == null ? "—" : value.toFixed(1)}</span>
              <button
                type="button"
                onClick={() => void commit()}
                disabled={value == null || busy}
                className="rounded-lg bg-rose-500/80 px-3 py-1.5 text-sm text-white transition-colors hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-40"
                data-testid="calibration-placement-take"
              >
                Take {value == null ? "" : value.toFixed(1)}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <p data-testid="calibration-round-done" className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-6 text-center text-sm">
          {placedCount ? `Round 4 is complete — ${done} placed.` : "No photos to place in this version yet."}
        </p>
      )}
      </>}
      <section className="space-y-2 border-t border-white/10 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-medium">Ladder — categories and photos by value</h3>
          <label className="text-muted-foreground flex items-center gap-1.5 text-xs" title="The photos' own earlier placements: amber ring, evidence range, 'this photo alone' on the card">
            <input type="checkbox" checked={history} onChange={(e) => toggleHistory(e.target.checked)} className="accent-rose-500" data-testid="calibration-history" />
            History
          </label>
        </div>
        <CalibrationLadder rows={ladder} state={state} photos={ladderThumbs} categories={categories} landmarks={data.landmarks} boundaries={boundaries}
          activeId={step && !step.repeatOfId ? step.profileId : null}
          onPick={(id) => { setPick(id); window.scrollTo({ top: 0, behavior: "smooth" }); }} onLink={(id, b) => void linkCategory(id, b)}
          history={history} onCompare={(key) => setCompare({ mode: "inside", unitKey: key, candidate: null })} onLineup={() => setCompare({ mode: "between", start: null })} />
      </section>
      <details className="group border-t border-border pt-4" data-testid="calibration-categories-section">
        <summary className="cursor-pointer text-sm font-medium select-none">Categories <span className="text-muted-foreground font-normal">({categories.length}) — create, rename, describe, merge, delete</span></summary>
        <div className="mt-2">
          <CalibrationCategoryTable categories={categories} state={state} boundaries={boundaries} thumbOf={thumbOf} busy={busy}
            onCreate={createCategory} onUpdate={changeCategory} onDelete={removeCategory} onMerge={mergeCategories}
            onCompare={(key) => setCompare({ mode: "inside", unitKey: key, candidate: null })} />
        </div>
      </details>
      <CalibrationCompare open={compare} onOpen={setCompare} state={state} photos={comparePhotos} attributes={data.attributes} categories={categories} history={history}
        busy={busy} error={compare ? error : null} onPlace={place} onMove={move} edit={compareEdit}
        suggestion={suggestionOn ? { fit: suggestionFit, loading: suggestionLoading } : undefined}
        onOpenPhoto={(id) => { setCompare(null); setPick(id); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
    </div>
  );
}
