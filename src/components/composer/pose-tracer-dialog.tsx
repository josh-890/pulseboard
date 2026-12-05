"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlipHorizontal2, Loader2, Minus, RectangleHorizontal, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { getTagCardAction } from "@/lib/actions/tag-example-actions";
import { createPoseSketchAction, getPoseSketchVocabularyAction, updatePoseSketchAction } from "@/lib/actions/pose-sketch-actions";
import { suggestBaseFrom } from "@/lib/composer";
import {
  BODY_JOINTS,
  bodyAxisLine,
  clipSegment,
  effectiveHeadR,
  isHidden,
  DETAIL_POINTS,
  DETAILS,
  figureFromLandmarks,
  LEVELS,
  levelOf,
  mirrorLimbs,
  POSE_TEMPLATES,
  poseTemplate,
  symmetrizeTorso,
  templateFor,
  symGroupOf,
  templateFigure,
  toggleDetail,
  type Detail,
  type JointName,
  type Level,
  type PoseTemplate,
  type PoseView,
  type PoseFigure as Figure,
  type Prop,
  type Pt,
  type Segment,
  type Side,
} from "@/lib/pose-figure";
import type { PoseSketchRow } from "@/lib/services/pose-sketch-service";
import { composeVariant, diffVariant, followAnchors, overriddenParts, PART_LABEL, PARTS, resetPart, type Part } from "@/lib/pose-variant";
import { PoseFigure } from "./pose-figure";
import { PoseTagPicker } from "./pose-tag-picker";
import { LEVEL_MARK, PoseDepthTable } from "./pose-depth-table";
import { loadCorsImage, loadPoseDetector, poseDetectionOff } from "./pose-detect";

export type TracePhoto = { mediaItemId: string; url: string; thumbUrl: string; width: number; height: number };

/**
 * What is traced: a photo (the lightbox), a sketch to edit (the library), a tag's own photos (its
 * panel), a base sketch's empty slot (Base posture × view, from its starting pose), or a variant
 * derived from a base sketch for a value (its photos only an underlay).
 */
export type TraceTarget =
  | { kind: "photo"; photo: TracePhoto }
  | { kind: "sketch"; sketch: PoseSketchRow; emphasis?: string[] }
  | { kind: "tag"; tagId: string; tagName: string }
  | { kind: "base"; baseTagId: string; baseName: string; view: PoseView }
  | { kind: "variant"; parent: PoseSketchRow; tagId: string; tagName: string; emphasis?: string[] };

export type PoseTracerDialogProps = { target: TraceTarget; onClose: () => void; onSaved?: (sketchId: string) => void };

type Vocab = { tags: { id: string; name: string; group: string }[]; base: { id: string; name: string }[]; parents: Record<string, string[]> };
type Handle = { kind: "joint"; k: JointName } | { kind: "headR" } | { kind: "prop"; i: number; end: "a" | "b" } | { kind: "axis"; end: "a" | "b" };

const LABEL: Record<JointName, string> = {
  head: "Head (centre)",
  lShoulder: "Her left shoulder",
  rShoulder: "Her right shoulder",
  lElbow: "Her left elbow",
  rElbow: "Her right elbow",
  lWrist: "Her left wrist",
  rWrist: "Her right wrist",
  spine: "Mid-back — drag to bend the torso",
  lHip: "Her left hip",
  rHip: "Her right hip",
  lKnee: "Her left knee",
  rKnee: "Her right knee",
  lAnkle: "Her left ankle",
  rAnkle: "Her right ankle",
  lHand: "Her left fingertips",
  rHand: "Her right fingertips",
  lToe: "Her left toes",
  rToe: "Her right toes",
  pussy: "Pussy",
  anus: "Anus",
};

const DETAIL_LABEL: Record<Detail, string> = { hands: "Hands", feet: "Feet", pussy: "Pussy", anus: "Anus" };
const TEMPLATE_LABEL: Record<PoseTemplate, string> = {
  "standing-front": "Standing, front",
  "standing-side": "Standing, side",
  "sitting-front": "Sitting, front",
  "sitting-side": "Sitting, side",
  "kneeling-front": "Kneeling, front",
  "kneeling-side": "Kneeling, side",
  "squatting-front": "Squatting, front",
  "squatting-side": "Squatting, side",
  "crouching-front": "Crouching, front",
  "crouching-side": "Crouching, side",
  "lying-front": "Lying, from above",
  "all-fours-front": "All fours, front",
  "upside-down-front": "Upside down, front",
  "upside-down-side": "Upside down, side",
  "lying-side": "Lying, side",
  "all-fours-side": "All fours, side",
};

/** Guide lines; limb segments are clickable (their depth) */
const TORSO_BONES: [JointName, JointName][] = [
  ["lShoulder", "rShoulder"],
  ["lHip", "rHip"],
  ["lShoulder", "spine"],
  ["rShoulder", "spine"],
  ["spine", "lHip"],
  ["spine", "rHip"],
];
const SEGMENT_BONES: [Segment, JointName, JointName][] = (["l", "r"] as const).flatMap((s): [Segment, JointName, JointName][] => [
  [`${s}UpperArm`, `${s}Shoulder`, `${s}Elbow`],
  [`${s}Forearm`, `${s}Elbow`, `${s}Wrist`],
  [`${s}Hand`, `${s}Wrist`, `${s}Hand`],
  [`${s}Thigh`, `${s}Hip`, `${s}Knee`],
  [`${s}Shin`, `${s}Knee`, `${s}Ankle`],
  [`${s}Foot`, `${s}Ankle`, `${s}Toe`],
]);

const sideOf = (j: JointName): "l" | "r" | "c" => (j === "head" || j === "spine" || j === "pussy" || j === "anus" ? "c" : (j[0] as Side));
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const aspectOf = (p: { width: number; height: number }) => (p.width > 0 && p.height > 0 ? p.width / p.height : 1);
/** A click on a segment: ++ → + → − → −− → ++ */
const nextLevel = (l: Level): Level => LEVELS[(LEVELS.indexOf(l) + 1) % LEVELS.length];

/**
 * The pose tracer (2026-12-05): the person's joints on a photo, proposed on this machine
 * (MediaPipe) and corrected by dragging; the head's size (the figure's scale), the mid-back
 * (a bent torso), depth per segment, details, symmetry, props — then saved as a sketch of
 * the library, titled, grouped under a Base posture, linked to the tags it illustrates.
 */
export function PoseTracerDialog({ target, onClose, onSaved }: PoseTracerDialogProps) {
  const editing = target.kind === "sketch" ? target.sketch : null;
  /** A variant (new or edited): its base sketch's figure — the parts not overridden come from it */
  const parentFig: Figure | null = target.kind === "variant" ? target.parent.figure : editing?.kind === "variant" ? editing.parentFigure : null;
  /** Base sketches and variants draw on a plain sheet: a photo is only an underlay, never re-detected */
  const sheet = target.kind === "base" || target.kind === "variant" || (editing ? editing.kind !== "free" : false);
  const emphasis = target.kind === "variant" || target.kind === "sketch" ? (target.emphasis ?? []) : [];
  const [vocab, setVocab] = useState<Vocab | null>(null);
  const [photos, setPhotos] = useState<TracePhoto[] | null>(target.kind === "photo" ? [target.photo] : null);
  const [photo, setPhoto] = useState<TracePhoto | null>(editing ? editing.source : target.kind === "photo" ? target.photo : null);
  const [draft, setDraft] = useState<Figure | null>(() =>
    editing
      ? editing.figure
      : target.kind === "variant"
        ? target.parent.figure
        : target.kind === "base"
          ? poseTemplate(templateFor(target.baseName, target.view), 1)
          : target.kind === "photo" && poseDetectionOff()
            ? templateFigure(aspectOf(target.photo))
            : null,
  );
  /** A variant's parts kept overridden even when they match the base again — until reset */
  const [keep, setKeep] = useState<Part[]>(() => (editing?.variant ? overriddenParts(editing.variant) : []));
  const [status, setStatus] = useState(() =>
    target.kind === "variant"
      ? `Derived from the ${target.parent.view ?? ""} base sketch — move only what ${target.tagName} changes`
      : target.kind === "base"
        ? `The ${target.view} base sketch for ${target.baseName} — bend the starting pose into the neutral posture`
        : editing?.kind === "variant"
          ? "A variant — what you move becomes its own; the rest follows its base sketch"
          : editing
            ? editing.source
              ? "The saved sketch — drag the points to change it"
              : "The photo is gone — the points stay editable"
            : target.kind === "photo"
              ? poseDetectionOff()
                ? "Place the points by hand"
                : "Finding the joints…"
              : "",
  );
  const [drag, setDrag] = useState<Handle | null>(null);
  const [selectedProp, setSelectedProp] = useState<number | null>(null);
  const [name, setName] = useState(editing?.name ?? "");
  const [tagIds, setTagIds] = useState<string[]>(editing ? editing.tags.map((t) => t.id) : target.kind === "tag" || target.kind === "variant" ? [target.tagId] : []);
  const [base, setBase] = useState<string | null>(editing?.baseTagId ?? null);
  const [baseTouched, setBaseTouched] = useState(!!editing);
  const [saving, setSaving] = useState(false);
  /** Construct instead of trace: the photo out of the way */
  const [photoHidden, setPhotoHidden] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);
  const seq = useRef(0);
  /** The side moved last per limb group — it leads when symmetry is switched on */
  const leader = useRef<{ arms: Side; legs: Side; torso: Side }>({ arms: "l", legs: "l", torso: "l" });

  useEffect(() => {
    let live = true;
    void getPoseSketchVocabularyAction().then((v) => live && setVocab(v));
    return () => {
      live = false;
    };
  }, []);

  /** Propose the joints on a photo — state is only set after the awaits */
  const detect = useCallback(async (p: TracePhoto) => {
    const run = ++seq.current;
    const aspect = aspectOf(p);
    try {
      const [detector, img] = await Promise.all([loadPoseDetector(), loadCorsImage(p.url)]);
      if (run !== seq.current) return;
      const lms = detector.detect(img).landmarks[0];
      const a = img.naturalWidth / img.naturalHeight || aspect;
      if (lms?.length === 33) {
        setDraft(figureFromLandmarks(lms, a));
        setStatus("Proposed — drag any point that is off; set the head's size with its ring");
      } else {
        setDraft(templateFigure(a));
        setStatus("No person found — place the points by hand");
      }
    } catch (err) {
      console.error("[pose-tracer] detection failed", err);
      if (run !== seq.current) return;
      setDraft(templateFigure(aspect));
      setStatus("The joints could not be proposed — place the points by hand");
    }
  }, []);

  /** A photo chosen (a click) */
  const choose = useCallback(
    (p: TracePhoto) => {
      setPhoto(p);
      // On a sheet the photo is an underlay only — the figure stays
      if (sheet) return;
      if (poseDetectionOff()) {
        seq.current++;
        setDraft(templateFigure(aspectOf(p)));
        setStatus("Place the points by hand");
        return;
      }
      setDraft(null);
      setStatus("Finding the joints…");
      void detect(p);
    },
    [detect, sheet],
  );

  // Start: an edited sketch keeps its points; a photo gets a proposal; a tag offers its photos
  useEffect(() => {
    let live = true;
    if (target.kind === "photo" && !poseDetectionOff()) {
      void detect(target.photo);
    } else if (target.kind === "tag" || target.kind === "variant") {
      // A variant offers the value's photos as an optional underlay, none chosen
      const underlay = target.kind === "variant";
      void getTagCardAction(target.tagId).then((card) => {
        if (!live) return;
        const list: TracePhoto[] = [
          ...(card?.examples ?? []).map((e) => ({ mediaItemId: e.mediaItemId, url: e.url, thumbUrl: e.url, width: e.width, height: e.height })),
          ...(card?.proposals ?? []).map((p) => ({ mediaItemId: p.mediaItemId, url: p.viewUrl, thumbUrl: p.thumbUrl, width: p.width, height: p.height })),
        ];
        setPhotos(list);
        if (list[0] && !underlay) choose(list[0]);
      });
    }
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opened dialog
  }, []);

  const baseName = (id: string | null | undefined) => vocab?.base.find((b) => b.id === id)?.name ?? "";
  const suggested = useMemo(() => (vocab ? suggestBaseFrom(vocab.base.map((b) => b.id), vocab.parents, tagIds) : null), [vocab, tagIds]);
  const effectiveBase = baseTouched ? base : (suggested ?? base);

  // ─── Variants ─────────────────────────────────────────────────────────────

  /** The variant as it would be stored now, and its own parts */
  const variantNow = useMemo(() => (parentFig && draft ? diffVariant(parentFig, draft, keep) : null), [parentFig, draft, keep]);
  const ownParts = useMemo(() => (variantNow ? overriddenParts(variantNow) : []), [variantNow]);

  /** Every change on a variant: a moved shoulder or hip carries the inherited limbs hanging from it */
  const applyEdit = useCallback(
    (fn: (d: Figure) => Figure) =>
      setDraft((d) => {
        if (!d) return d;
        const next = fn(d);
        if (!parentFig || next === d) return next;
        return followAnchors(d, next, overriddenParts(diffVariant(parentFig, d, keep)));
      }),
    [parentFig, keep],
  );

  /** Back to the base sketch for one part */
  const resetToBase = (part: Part) => {
    if (!parentFig || !draft) return;
    const v = resetPart(diffVariant(parentFig, draft, keep), part);
    setKeep((k) => k.filter((p) => p !== part));
    setDraft(composeVariant(parentFig, v));
  };

  // ─── Editing ──────────────────────────────────────────────────────────────

  /** Keep mirrored limbs mirrored after a change */
  const withSym = useCallback((d: Figure): Figure => {
    let f = d;
    // Either switch makes the torso symmetric first — the limbs hang from its mirrored anchors
    if (f.sym?.arms || f.sym?.legs) f = symmetrizeTorso(f, leader.current.torso);
    if (f.sym?.arms) f = mirrorLimbs(f, "arms", leader.current.arms);
    if (f.sym?.legs) f = mirrorLimbs(f, "legs", leader.current.legs);
    return f;
  }, []);

  const move = useCallback(
    (h: Handle, p: Pt) => {
      applyEdit((d) => {
        if (h.kind === "headR") {
          const c = d.joints.head;
          return { ...d, headR: Math.min(1, Math.max(0.004, Math.hypot((p[0] - c[0]) * d.aspect, p[1] - c[1]))) };
        }
        const q: Pt = [clamp01(p[0]), clamp01(p[1])];
        if (h.kind === "axis") {
          const axis = d.axis ?? bodyAxisLine(d);
          return withSym({ ...d, axis: { ...axis, [h.end]: q } });
        }
        if (h.kind === "prop") {
          const props = [...(d.props ?? [])];
          if (!props[h.i]) return d;
          props[h.i] = { ...props[h.i], [h.end]: q };
          return { ...d, props };
        }
        const g = symGroupOf(h.k);
        // A limb joint (not its anchor) makes its side the leader of the mirror
        if (g && !h.k.endsWith("Shoulder") && !h.k.endsWith("Hip")) leader.current[g.group] = g.side;
        // A shoulder or hip leads the symmetric torso
        if (g && (h.k.endsWith("Shoulder") || h.k.endsWith("Hip"))) leader.current.torso = g.side;
        return withSym({ ...d, joints: { ...d.joints, [h.k]: q } });
      });
    },
    [withSym, applyEdit],
  );

  const pointAt = (clientX: number, clientY: number): Pt | null => {
    const r = frameRef.current?.getBoundingClientRect();
    if (!r || r.width === 0) return null;
    return [(clientX - r.left) / r.width, (clientY - r.top) / r.height];
  };

  const headRHandle = (d: Figure): Pt => [d.joints.head[0] + effectiveHeadR(d) / d.aspect, d.joints.head[1]];

  /** Scale by hand: the ring starts at the size the limbs gave, so nothing jumps */
  const toggleManualScale = () => setDraft((d) => (d ? { ...d, scaleManual: !d.scaleManual, headR: effectiveHeadR(d) } : d));

  const posOf = (h: Handle): Pt | undefined => {
    if (!draft) return undefined;
    if (h.kind === "headR") return headRHandle(draft);
    if (h.kind === "axis") return (draft.axis ?? bodyAxisLine(draft))[h.end];
    return h.kind === "joint" ? draft.joints[h.k] : draft.props?.[h.i]?.[h.end];
  };

  const onHandleKey = (h: Handle, e: React.KeyboardEvent) => {
    if (h.kind === "prop" && (e.key === "Delete" || e.key === "Backspace")) {
      e.preventDefault();
      removeProp(h.i);
      return;
    }
    const p = posOf(h);
    if (!p) return;
    const step = e.shiftKey ? 0.02 : 0.004;
    const d: Record<string, Pt> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (d[e.key]) {
      e.preventDefault();
      move(h, [p[0] + d[e.key][0], p[1] + d[e.key][1]]);
    }
  };

  const setLevels = (segments: Segment[], level: Level) =>
    setDraft((d) => {
      if (!d) return d;
      const depth = { ...d.depth };
      for (const s of segments) depth[s] = level;
      // A depth set on one side leads its mirror
      const first = segments.find((s) => s !== "head");
      if (first) {
        const group = /Arm|Forearm|Hand/.test(first) ? "arms" : "legs";
        leader.current[group] = first[0] as Side;
      }
      return withSym({ ...d, depth });
    });

  const toggleSym = (group: "arms" | "legs") =>
    setDraft((d) => {
      if (!d) return d;
      const on = !d.sym?.[group];
      // The symmetry line starts along the body's axis and stays put until moved
      const next: Figure = { ...d, axis: d.axis ?? bodyAxisLine(d), sym: { arms: d.sym?.arms ?? false, legs: d.sym?.legs ?? false, [group]: on } };
      return on ? withSym(next) : next;
    });

  const setHidden = (segments: Segment[], hide: boolean) =>
    setDraft((d) => {
      if (!d) return d;
      const h = new Set(d.hidden ?? []);
      for (const s of segments) {
        if (hide) h.add(s);
        else h.delete(s);
      }
      const first = segments.find((s) => s !== "head");
      if (first) leader.current[/Arm|Forearm|Hand/.test(first) ? "arms" : "legs"] = first[0] as Side;
      return withSym({ ...d, hidden: [...h] });
    });

  const startFrom = (name: PoseTemplate) => {
    if (!draft || window.confirm("Replace the points with this starting pose?")) {
      seq.current++;
      setDraft(poseTemplate(name, aspect));
      setStatus("A starting pose — bend it into shape");
    }
  };

  const uprightAxis = () => setDraft((d) => (d ? withSym({ ...d, axis: bodyAxisLine(d, true) }) : d));

  const addProp = (kind: Prop["kind"]) =>
    setDraft((d) => {
      if (!d) return d;
      const j = d.joints;
      const hipY = (j.lHip[1] + j.rHip[1]) / 2;
      const hipX = (j.lHip[0] + j.rHip[0]) / 2;
      const footY = Math.max(j.lAnkle[1], j.rAnkle[1], d.details.feet ? Math.max(j.lToe?.[1] ?? 0, j.rToe?.[1] ?? 0) : 0);
      const prop: Prop =
        kind === "block"
          ? { kind, a: [clamp01(hipX - 0.12), clamp01(hipY + 0.02)], b: [clamp01(hipX + 0.12), clamp01(Math.min(hipY + 0.14, footY))] }
          : { kind, a: [clamp01(hipX - 0.3), clamp01(footY + 0.015)], b: [clamp01(hipX + 0.3), clamp01(footY + 0.015)] };
      const props = [...(d.props ?? []), prop];
      setSelectedProp(props.length - 1);
      return { ...d, props };
    });

  const removeProp = (i: number) => {
    setDraft((d) => (d ? { ...d, props: (d.props ?? []).filter((_, k) => k !== i) } : d));
    setSelectedProp(null);
  };

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    // A variant stores only its own parts; base sketches and variants keep their group
    const figure = parentFig ? diffVariant(parentFig, draft, keep) : draft;
    const sourceMediaItemId = photo?.mediaItemId ?? null;
    let r: { success: boolean; error?: string; id?: string };
    if (editing) r = { ...(await updatePoseSketchAction(editing.id, sheet ? { figure, name, tagIds } : { figure, name, baseTagId: effectiveBase, tagIds })), id: editing.id };
    else if (target.kind === "variant") r = await createPoseSketchAction({ kind: "variant", parentId: target.parent.id, figure, name, tagIds, sourceMediaItemId });
    else if (target.kind === "base") r = await createPoseSketchAction({ kind: "base", baseTagId: target.baseTagId, view: target.view, figure, name, tagIds, sourceMediaItemId });
    else r = await createPoseSketchAction({ figure, name, baseTagId: effectiveBase, tagIds, sourceMediaItemId });
    setSaving(false);
    if (!r.success || !r.id) return void toast.error(r.error ?? "Could not save the sketch");
    toast.success(
      target.kind === "variant"
        ? `Variant saved — ${target.tagName} under ${baseName(target.parent.baseTagId) || "its posture"}`
        : target.kind === "base"
          ? `Base sketch saved — ${target.baseName}, ${target.view}`
          : tagIds.length || sheet
            ? "Sketch saved and linked"
            : "Sketch saved — under Unsorted until it has a group",
    );
    onSaved?.(r.id);
    onClose();
  };

  // A sheet keeps the figure's own shape; a traced sketch takes its photo's
  const aspect = sheet ? (draft?.aspect ?? 1) : photo && photo.width > 0 && photo.height > 0 ? photo.width / photo.height : (draft?.aspect ?? 1);
  const title = editing
    ? `Edit ${editing.kind === "variant" ? "variant" : editing.kind === "base" ? "base sketch" : "sketch"}${editing.name ? ` — ${editing.name}` : ""}`
    : target.kind === "tag"
      ? `Trace a sketch — ${target.tagName}`
      : target.kind === "variant"
        ? `Derive a variant — ${target.tagName}`
        : target.kind === "base"
          ? `Base sketch — ${target.baseName}, ${target.view}`
          : "Trace pose";
  const slotLine =
    editing && editing.kind !== "free"
      ? `${baseName(editing.baseTagId)} · ${editing.view ?? ""}`
      : target.kind === "variant"
        ? `${baseName(target.parent.baseTagId)} · ${target.parent.view ?? ""}`
        : target.kind === "base"
          ? `${target.baseName} · ${target.view}`
          : null;

  /** The points shown: body, mid-back, and the switched-on details' points */
  const shownJoints: JointName[] = draft
    ? [...BODY_JOINTS, "spine", ...DETAILS.filter((dt) => draft.details[dt]).flatMap((dt) => DETAIL_POINTS[dt])]
    : [];
  const segmentShown = (seg: Segment) => !draft || (seg.endsWith("Hand") ? draft.details.hands : seg.endsWith("Foot") ? draft.details.feet : true);

  const handleButton = (h: Handle, p: Pt, label: string, cls: string, key: string) => (
    <button
      key={key}
      type="button"
      aria-label={label}
      title={label}
      data-joint={h.kind === "joint" ? h.k : h.kind === "headR" ? "headR" : h.kind === "axis" ? `axis-${h.end}` : undefined}
      data-prop-handle={h.kind === "prop" ? `${h.i}${h.end}` : undefined}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.focus();
        if (h.kind === "prop") setSelectedProp(h.i);
        setDrag(h);
      }}
      onFocus={() => h.kind === "prop" && setSelectedProp(h.i)}
      onKeyDown={(e) => onHandleKey(h, e)}
      className={cn(
        "absolute z-10 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 cursor-grab border-2 border-white shadow-md transition-transform duration-100 focus-visible:scale-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing",
        cls,
        drag && JSON.stringify(drag) === JSON.stringify(h) && "scale-150",
      )}
      style={{ left: `${p[0] * 100}%`, top: `${p[1] * 100}%` }}
    />
  );

  const jointClass = (k: JointName) => {
    if (k === "spine") return "rotate-45 rounded-[2px] bg-white ring-1 ring-black/40";
    if (k === "pussy" || k === "anus") return "rounded-full bg-rose-500";
    const side = sideOf(k);
    return cn("rounded-full", side === "l" ? "bg-sky-500" : side === "r" ? "bg-amber-500" : "bg-white ring-1 ring-black/40");
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[95vh] overflow-y-auto sm:max-w-6xl" onKeyDown={(e) => e.stopPropagation()} data-testid="pose-tracer">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Drag each point onto the joint — <span className="text-sky-600 dark:text-sky-400">blue</span> her left,{" "}
            <span className="text-amber-600 dark:text-amber-400">amber</span> her right; the diamond bends the back; the ring shows the head&apos;s size
            (taken from the limbs). Click a limb line to change its depth. Tab moves through the points, arrows nudge (Shift: further).
          </DialogDescription>
        </DialogHeader>

        {photos !== null && photos.length === 0 && !editing && !sheet ? (
          <p className="text-sm text-muted-foreground" data-testid="pose-tracer-no-photos">
            No photo to trace on — this value has no examples and no photos carry it yet. Open any photo and use Trace pose there.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-[1fr_17rem]">
            <div className="space-y-2">
              {photos && (photos.length > 1 || (sheet && photos.length > 0)) && (
                <div className="flex gap-1.5 overflow-x-auto pb-1" role="listbox" aria-label="Photo to trace on">
                  {photos.map((p) => (
                    <button
                      key={p.mediaItemId}
                      type="button"
                      role="option"
                      aria-selected={p.mediaItemId === photo?.mediaItemId}
                      onClick={() => choose(p)}
                      className={cn(
                        "h-14 w-14 shrink-0 overflow-hidden rounded-md border-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        p.mediaItemId === photo?.mediaItemId ? "border-primary" : "border-transparent opacity-70 hover:opacity-100",
                      )}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- MinIO URL */}
                      <img src={p.thumbUrl} alt="" className="h-full w-full object-cover" draggable={false} />
                    </button>
                  ))}
                </div>
              )}
              <div className="flex justify-center rounded-lg bg-muted/40 p-2">
                <div
                  ref={frameRef}
                  className="relative w-full touch-none select-none bg-muted"
                  // The photo's shape before it loads, as tall as 62vh at most — the points sit on this box
                  style={{ aspectRatio: `${aspect}`, maxWidth: `calc(62vh * ${aspect})` }}
                  onPointerMove={(e) => {
                    if (!drag) return;
                    const p = pointAt(e.clientX, e.clientY);
                    if (p) move(drag, p);
                  }}
                  onPointerUp={() => setDrag(null)}
                  onPointerCancel={() => setDrag(null)}
                >
                  {photo && !photoHidden && (
                    // eslint-disable-next-line @next/next/no-img-element -- MinIO URL
                    <img
                      src={photo.url}
                      alt={sheet ? "Photo underneath, for reference" : "Photo traced on"}
                      className={cn("absolute inset-0 h-full w-full", sheet ? "object-contain opacity-60" : "object-fill")}
                      draggable={false}
                    />
                  )}
                  {draft && (
                    <>
                      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
                        {(draft.props ?? []).map((pr, i) =>
                          pr.kind === "block" ? (
                            <rect
                              key={`p${i}`}
                              x={Math.min(pr.a[0], pr.b[0]) * 100}
                              y={Math.min(pr.a[1], pr.b[1]) * 100}
                              width={Math.abs(pr.b[0] - pr.a[0]) * 100}
                              height={Math.abs(pr.b[1] - pr.a[1]) * 100}
                              vectorEffect="non-scaling-stroke"
                              strokeWidth={2}
                              strokeDasharray={selectedProp === i ? "6 3" : undefined}
                              className="fill-white/25 stroke-white"
                            />
                          ) : (
                            <line
                              key={`p${i}`}
                              x1={pr.a[0] * 100}
                              y1={pr.a[1] * 100}
                              x2={pr.b[0] * 100}
                              y2={pr.b[1] * 100}
                              vectorEffect="non-scaling-stroke"
                              strokeWidth={3}
                              strokeDasharray={selectedProp === i ? "6 3" : undefined}
                              className="stroke-white"
                            />
                          ),
                        )}
                        <ellipse
                          cx={draft.joints.head[0] * 100}
                          cy={draft.joints.head[1] * 100}
                          rx={(effectiveHeadR(draft) / draft.aspect) * 100}
                          ry={effectiveHeadR(draft) * 100}
                          vectorEffect="non-scaling-stroke"
                          strokeWidth={2}
                          strokeDasharray={draft.scaleManual ? undefined : "3 3"}
                          className="fill-none stroke-white"
                          strokeOpacity={0.9}
                        />
                        {(draft.sym?.arms || draft.sym?.legs) &&
                          (() => {
                            const ax = draft.axis ?? bodyAxisLine(draft);
                            const dx = ax.b[0] - ax.a[0], dy = ax.b[1] - ax.a[1];
                            const far = clipSegment([ax.a[0] - dx * 50, ax.a[1] - dy * 50], [ax.a[0] + dx * 50, ax.a[1] + dy * 50], { x0: 0, y0: 0, x1: 1, y1: 1 });
                            return far ? (
                              <line
                                x1={far[0][0] * 100}
                                y1={far[0][1] * 100}
                                x2={far[1][0] * 100}
                                y2={far[1][1] * 100}
                                vectorEffect="non-scaling-stroke"
                                strokeWidth={1.5}
                                strokeDasharray="8 5"
                                className="stroke-fuchsia-400"
                                data-axis-line=""
                              />
                            ) : null;
                          })()}
                        {TORSO_BONES.map(([a, b]) => (
                          <line
                            key={`${a}-${b}`}
                            x1={draft.joints[a]![0] * 100}
                            y1={draft.joints[a]![1] * 100}
                            x2={draft.joints[b]![0] * 100}
                            y2={draft.joints[b]![1] * 100}
                            vectorEffect="non-scaling-stroke"
                            strokeWidth={2}
                            className="stroke-white"
                            strokeOpacity={0.8}
                          />
                        ))}
                        {SEGMENT_BONES.filter(([seg]) => segmentShown(seg)).map(([seg, a, b]) => {
                          const p = draft.joints[a];
                          const q = draft.joints[b];
                          if (!p || !q) return null;
                          const lv = levelOf(draft, seg);
                          const hidden = isHidden(draft, seg);
                          const color = hidden ? "stroke-neutral-400" : seg[0] === "l" ? "stroke-sky-400" : "stroke-amber-400";
                          return (
                            <g key={seg}>
                              <line
                                x1={p[0] * 100}
                                y1={p[1] * 100}
                                x2={q[0] * 100}
                                y2={q[1] * 100}
                                vectorEffect="non-scaling-stroke"
                                strokeWidth={hidden ? 1.5 : lv === 2 ? 4 : 2.5}
                                strokeDasharray={hidden ? "1 3" : lv < 0 ? (lv === -2 ? "2 4" : "6 4") : undefined}
                                className={color}
                                strokeOpacity={0.95}
                              />
                              {/* A wide invisible stroke to click: cycles the segment's depth */}
                              <line
                                x1={p[0] * 100}
                                y1={p[1] * 100}
                                x2={q[0] * 100}
                                y2={q[1] * 100}
                                vectorEffect="non-scaling-stroke"
                                strokeWidth={14}
                                stroke="transparent"
                                className="cursor-pointer"
                                style={{ pointerEvents: "stroke" }}
                                data-segment={seg}
                                onClick={() => setLevels([seg], nextLevel(lv))}
                              >
                                <title>{`${seg} — depth ${LEVEL_MARK[lv]} (click to change)`}</title>
                              </line>
                            </g>
                          );
                        })}
                      </svg>
                      {/* Depth marks on segments not at the usual "+" */}
                      {SEGMENT_BONES.filter(([seg]) => segmentShown(seg) && !isHidden(draft, seg) && levelOf(draft, seg) !== 1).map(([seg, a, b]) => {
                        const p = draft.joints[a];
                        const q = draft.joints[b];
                        if (!p || !q) return null;
                        return (
                          <span
                            key={`m-${seg}`}
                            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded bg-black/70 px-1 text-[10px] font-bold leading-4 text-white"
                            style={{ left: `${((p[0] + q[0]) / 2) * 100}%`, top: `${((p[1] + q[1]) / 2) * 100}%` }}
                            data-depth-mark={seg}
                          >
                            {LEVEL_MARK[levelOf(draft, seg)]}
                          </span>
                        );
                      })}
                      {(draft.props ?? []).flatMap((pr, i) =>
                        (["a", "b"] as const).map((end) =>
                          handleButton(
                            { kind: "prop", i, end },
                            pr[end],
                            `${pr.kind === "block" ? "Block" : "Line"} ${i + 1}, ${end === "a" ? "first" : "second"} ${pr.kind === "block" ? "corner" : "end"} — Delete removes it`,
                            "rounded-sm bg-neutral-500",
                            `p${i}${end}`,
                          ),
                        ),
                      )}
                      {draft.scaleManual && handleButton({ kind: "headR" }, headRHandle(draft), "Head size — drag the ring's edge", "rounded-full bg-white ring-2 ring-sky-300", "headR")}
                      {(draft.sym?.arms || draft.sym?.legs) &&
                        (["a", "b"] as const).map((end) =>
                          handleButton({ kind: "axis", end }, (draft.axis ?? bodyAxisLine(draft))[end], `Symmetry line, ${end === "a" ? "top" : "bottom"} end`, "rounded-sm bg-fuchsia-500", `axis-${end}`),
                        )}
                      {shownJoints.map((k) => {
                        const p = draft.joints[k];
                        return p ? handleButton({ kind: "joint", k }, p, LABEL[k], jointClass(k), k) : null;
                      })}
                    </>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <p className="mr-auto text-xs text-muted-foreground" role="status" data-testid="pose-tracer-status">
                  {status}
                </p>
                <label className="flex items-center gap-1.5 text-xs">
                  <input type="checkbox" checked={photoHidden} onChange={(e) => setPhotoHidden(e.target.checked)} data-testid="pose-tracer-hide-photo" />
                  Hide photo
                </label>
                {photo && sheet && (
                  <button type="button" onClick={() => setPhoto(null)} className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
                    No photo
                  </button>
                )}
                {!parentFig && (
                <label className="flex items-center gap-1.5 text-xs">
                  Start from
                  <select
                    value=""
                    onChange={(e) => e.target.value && startFrom(e.target.value as PoseTemplate)}
                    data-testid="pose-tracer-template"
                    className="rounded-md border border-border/60 bg-background/60 px-1.5 py-0.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">a starting pose…</option>
                    {POSE_TEMPLATES.map((t) => (
                      <option key={t} value={t}>
                        {TEMPLATE_LABEL[t]}
                      </option>
                    ))}
                  </select>
                </label>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-1.5">
                <span className="flex aspect-square items-center justify-center rounded-md border border-border/60 bg-white p-1 text-neutral-900">
                  {draft && <PoseFigure figure={draft} emphasis={emphasis} className="h-full w-full" />}
                </span>
                <span className="flex aspect-square items-center justify-center rounded-md border border-border/60 bg-neutral-900 p-1 text-neutral-100">
                  {draft && <PoseFigure figure={draft} emphasis={emphasis} className="h-full w-full" />}
                </span>
              </div>

              {parentFig && (
                <div className="space-y-1" data-testid="pose-variant-parts">
                  <span className="block text-xs font-medium text-muted-foreground">Parts — own ones are this variant&apos;s; the rest follows the base sketch</span>
                  <ul className="flex flex-wrap gap-1">
                    {PARTS.map((part) => {
                      const own = ownParts.includes(part);
                      return (
                        <li key={part} data-testid={`pose-variant-part-${part}`} data-state={own ? "own" : "inherited"}>
                          {own ? (
                            <button
                              type="button"
                              onClick={() => resetToBase(part)}
                              title={`${PART_LABEL[part]} is this variant's own — click to take it from the base sketch again`}
                              className="inline-flex items-center gap-1 rounded-full border border-primary bg-primary/10 px-2 py-0.5 text-xs text-primary transition-colors duration-150 hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              {PART_LABEL[part]}
                              <RotateCcw size={11} aria-hidden="true" />
                              <span className="sr-only">reset to the base sketch</span>
                            </button>
                          ) : (
                            <span className="inline-block rounded-full border border-dashed border-border/60 px-2 py-0.5 text-xs text-muted-foreground" title="From the base sketch">
                              {PART_LABEL[part]}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              <label className="flex items-start gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={!!draft?.normLengths}
                  disabled={!draft}
                  onChange={() => setDraft((d) => (d ? { ...d, normLengths: !d.normLengths } : d))}
                  data-testid="pose-tracer-norm-lengths"
                  className="mt-0.5"
                />
                <span>
                  <span className="font-medium">Norm lengths</span>
                  <span className="block text-muted-foreground">
                    Every segment at its standard length, only its direction traced — nothing foreshortened. Poses into depth read best drawn from the side.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2 text-xs">
                <input type="checkbox" checked={!!draft?.scaleManual} disabled={!draft} onChange={toggleManualScale} data-testid="pose-tracer-scale-manual" className="mt-0.5" />
                <span>
                  <span className="font-medium">Scale by hand</span>
                  <span className="block text-muted-foreground">
                    Off: the build comes from the limb lengths — the same for every sketch. On: the head ring sets it (when every limb is foreshortened).
                  </span>
                </span>
              </label>

              <div className="space-y-1">
                <span className="block text-xs font-medium text-muted-foreground">Details</span>
                <div className="flex flex-wrap gap-1" data-testid="pose-tracer-details">
                  {DETAILS.map((dt) => (
                    <button
                      key={dt}
                      type="button"
                      disabled={!draft}
                      aria-pressed={!!draft?.details[dt]}
                      onClick={() => setDraft((d) => (d ? withSym(toggleDetail(d, dt)) : d))}
                      data-detail={dt}
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                        draft?.details[dt] ? "border-primary bg-primary/10 text-primary" : "border-border/60 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {DETAIL_LABEL[dt]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <span className="block text-xs font-medium text-muted-foreground">Symmetry — the side you move leads; drag the dashed line or make it vertical</span>
                <div className="flex flex-wrap gap-1" data-testid="pose-tracer-sym">
                  {(["arms", "legs"] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      disabled={!draft}
                      aria-pressed={!!draft?.sym?.[g]}
                      onClick={() => toggleSym(g)}
                      data-sym={g}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                        draft?.sym?.[g] ? "border-primary bg-primary/10 text-primary" : "border-border/60 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <FlipHorizontal2 size={12} aria-hidden="true" />
                      {g === "arms" ? "Arms symmetric" : "Legs symmetric"}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={uprightAxis}
                    disabled={!(draft?.sym?.arms || draft?.sym?.legs)}
                    title={draft?.sym?.arms || draft?.sym?.legs ? "Make the symmetry line vertical — the figure stands upright" : "Switch arms or legs symmetric on first"}
                    data-testid="pose-tracer-axis-vertical"
                    className="rounded-full border border-border/60 px-2 py-0.5 text-xs text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:text-muted-foreground"
                  >
                    Vertical
                  </button>
                </div>
              </div>

              {draft && <PoseDepthTable figure={draft} onSet={setLevels} onHide={setHidden} />}

              <div className="flex flex-wrap gap-1.5">
                <Button type="button" size="sm" variant="outline" onClick={() => addProp("block")} disabled={!draft || (draft.props?.length ?? 0) >= 8} data-testid="pose-tracer-add-block">
                  <RectangleHorizontal size={14} aria-hidden="true" />
                  Block
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => addProp("line")} disabled={!draft || (draft.props?.length ?? 0) >= 8} data-testid="pose-tracer-add-line">
                  <Minus size={14} aria-hidden="true" />
                  Line
                </Button>
                {selectedProp !== null && draft?.props?.[selectedProp] && (
                  <Button type="button" size="sm" variant="ghost" onClick={() => removeProp(selectedProp)} data-testid="pose-tracer-remove-prop">
                    <Trash2 size={14} aria-hidden="true" />
                    Remove {draft.props[selectedProp].kind}
                  </Button>
                )}
              </div>

              <div className="space-y-2 border-t border-border/50 pt-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-muted-foreground">Working title (optional)</span>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={200}
                    data-testid="pose-tracer-name"
                    className="w-full rounded-md border border-border/60 bg-background/60 px-2 py-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </label>
                {slotLine ? (
                  <p className="text-xs text-muted-foreground" data-testid="pose-tracer-slot">
                    Group: <span className="font-medium text-foreground">{slotLine}</span>
                  </p>
                ) : (
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-muted-foreground">
                    Group (Base posture){!baseTouched && suggested ? " — proposed from its tags" : ""}
                  </span>
                  <select
                    value={effectiveBase ?? ""}
                    onChange={(e) => {
                      setBase(e.target.value || null);
                      setBaseTouched(true);
                    }}
                    data-testid="pose-tracer-base"
                    className="w-full rounded-md border border-border/60 bg-background/60 px-2 py-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">Unsorted</option>
                    {(vocab?.base ?? []).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
                )}
                <div className="space-y-1">
                  <span className="block text-xs font-medium text-muted-foreground">Illustrates (optional)</span>
                  <PoseTagPicker tags={vocab?.tags ?? []} value={tagIds} onChange={setTagIds} />
                </div>
              </div>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void save()} disabled={!draft || saving} data-testid="pose-tracer-save">
            {saving && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
            Save sketch
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
