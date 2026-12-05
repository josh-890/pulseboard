"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Footprints, Loader2, Minus, RectangleHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ComposerSegmented } from "@/components/settings/composer/composer-segmented";
import { getTagCardAction } from "@/lib/actions/tag-example-actions";
import { createPoseSketchAction, getPoseSketchVocabularyAction, updatePoseSketchAction } from "@/lib/actions/pose-sketch-actions";
import { suggestBaseFrom } from "@/lib/composer";
import {
  figureFromLandmarks,
  JOINTS,
  templateFigure,
  type Front,
  type JointName,
  type PoseFigure as Figure,
  type Prop,
  type Pt,
} from "@/lib/pose-figure";
import type { PoseSketchRow } from "@/lib/services/pose-sketch-service";
import { PoseFigure } from "./pose-figure";
import { PoseTagPicker } from "./pose-tag-picker";
import { loadCorsImage, loadPoseDetector, poseDetectionOff } from "./pose-detect";

export type TracePhoto = { mediaItemId: string; url: string; thumbUrl: string; width: number; height: number };

/** What is traced: a photo (the lightbox), a sketch to edit (the library), or a tag's own photos (its panel) */
export type TraceTarget = { kind: "photo"; photo: TracePhoto } | { kind: "sketch"; sketch: PoseSketchRow } | { kind: "tag"; tagId: string; tagName: string };

export type PoseTracerDialogProps = { target: TraceTarget; onClose: () => void; onSaved?: (sketchId: string) => void };

type Vocab = { tags: { id: string; name: string; group: string }[]; base: { id: string; name: string }[]; parents: Record<string, string[]> };
type Handle = { kind: "joint"; k: JointName } | { kind: "prop"; i: number; end: "a" | "b" };

const LABEL: Record<JointName, string> = {
  head: "Head",
  lShoulder: "Her left shoulder",
  rShoulder: "Her right shoulder",
  lElbow: "Her left elbow",
  rElbow: "Her right elbow",
  lWrist: "Her left wrist",
  rWrist: "Her right wrist",
  lHip: "Her left hip",
  rHip: "Her right hip",
  lKnee: "Her left knee",
  rKnee: "Her right knee",
  lAnkle: "Her left ankle",
  rAnkle: "Her right ankle",
  lToe: "Her left toes",
  rToe: "Her right toes",
};

const BONES: [JointName, JointName][] = [
  ["lShoulder", "rShoulder"],
  ["lHip", "rHip"],
  ["lShoulder", "lHip"],
  ["rShoulder", "rHip"],
  ["lShoulder", "lElbow"],
  ["lElbow", "lWrist"],
  ["rShoulder", "rElbow"],
  ["rElbow", "rWrist"],
  ["lHip", "lKnee"],
  ["lKnee", "lAnkle"],
  ["rHip", "rKnee"],
  ["rKnee", "rAnkle"],
  ["lAnkle", "lToe"],
  ["rAnkle", "rToe"],
];

const sideOf = (j: JointName) => (j === "head" ? "c" : j[0]);
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const aspectOf = (p: { width: number; height: number }) => (p.width > 0 && p.height > 0 ? p.width / p.height : 1);

/**
 * The pose tracer (2026-12-05): the joints of the person on a photo, proposed on this
 * machine (MediaPipe) and corrected by dragging; which arm and leg are in front; props
 * (a Block, a Line); then saved as a sketch of the library — titled, grouped under a
 * Base posture, linked to the tags it illustrates. The photo stays its provenance only.
 */
export function PoseTracerDialog({ target, onClose, onSaved }: PoseTracerDialogProps) {
  const editing = target.kind === "sketch" ? target.sketch : null;
  const [vocab, setVocab] = useState<Vocab | null>(null);
  const [photos, setPhotos] = useState<TracePhoto[] | null>(target.kind === "photo" ? [target.photo] : null);
  const initialPhoto = editing ? editing.source : target.kind === "photo" ? target.photo : null;
  const [photo, setPhoto] = useState<TracePhoto | null>(initialPhoto);
  const [draft, setDraft] = useState<Figure | null>(() =>
    editing ? editing.figure : target.kind === "photo" && poseDetectionOff() ? templateFigure(aspectOf(target.photo)) : null,
  );
  const [status, setStatus] = useState(() =>
    editing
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
  const [tagIds, setTagIds] = useState<string[]>(editing ? editing.tags.map((t) => t.id) : target.kind === "tag" ? [target.tagId] : []);
  const [base, setBase] = useState<string | null>(editing?.baseTagId ?? null);
  const [baseTouched, setBaseTouched] = useState(!!editing);
  const [saving, setSaving] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);
  const seq = useRef(0);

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
    {
      try {
        const [detector, img] = await Promise.all([loadPoseDetector(), loadCorsImage(p.url)]);
        if (run !== seq.current) return;
        const lms = detector.detect(img).landmarks[0];
        const a = img.naturalWidth / img.naturalHeight || aspect;
        if (lms?.length === 33) {
          setDraft(figureFromLandmarks(lms, a));
          setStatus("Proposed — drag any point that is off");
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
    }
  }, []);

  /** A photo chosen (a click) */
  const choose = useCallback(
    (p: TracePhoto) => {
      setPhoto(p);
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
    [detect],
  );

  // Start: an edited sketch keeps its points; a photo gets a proposal; a tag offers its photos
  useEffect(() => {
    let live = true;
    if (target.kind === "photo" && !poseDetectionOff()) {
      void detect(target.photo);
    } else if (target.kind === "tag") {
      void getTagCardAction(target.tagId).then((card) => {
        if (!live) return;
        const list: TracePhoto[] = [
          ...(card?.examples ?? []).map((e) => ({ mediaItemId: e.mediaItemId, url: e.url, thumbUrl: e.url, width: e.width, height: e.height })),
          ...(card?.proposals ?? []).map((p) => ({ mediaItemId: p.mediaItemId, url: p.viewUrl, thumbUrl: p.thumbUrl, width: p.width, height: p.height })),
        ];
        setPhotos(list);
        if (list[0]) choose(list[0]);
      });
    }
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opened dialog
  }, []);

  const suggested = useMemo(() => (vocab ? suggestBaseFrom(vocab.base.map((b) => b.id), vocab.parents, tagIds) : null), [vocab, tagIds]);
  const effectiveBase = baseTouched ? base : (suggested ?? base);

  // ─── Editing ──────────────────────────────────────────────────────────────

  const move = useCallback((h: Handle, p: Pt) => {
    const q: Pt = [clamp01(p[0]), clamp01(p[1])];
    setDraft((d) => {
      if (!d) return d;
      if (h.kind === "joint") return { ...d, joints: { ...d.joints, [h.k]: q } };
      const props = [...(d.props ?? [])];
      if (!props[h.i]) return d;
      props[h.i] = { ...props[h.i], [h.end]: q };
      return { ...d, props };
    });
  }, []);

  const pointAt = (clientX: number, clientY: number): Pt | null => {
    const r = frameRef.current?.getBoundingClientRect();
    if (!r || r.width === 0) return null;
    return [(clientX - r.left) / r.width, (clientY - r.top) / r.height];
  };

  const posOf = (h: Handle): Pt | undefined => {
    if (!draft) return undefined;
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

  const addProp = (kind: Prop["kind"]) =>
    setDraft((d) => {
      if (!d) return d;
      const j = d.joints;
      const hipY = (j.lHip[1] + j.rHip[1]) / 2;
      const hipX = (j.lHip[0] + j.rHip[0]) / 2;
      const footY = Math.max(j.lAnkle[1], j.rAnkle[1], j.lToe?.[1] ?? 0, j.rToe?.[1] ?? 0);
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

  const hasFeet = !!draft?.joints.lToe || !!draft?.joints.rToe;
  const toggleFeet = () =>
    setDraft((d) => {
      if (!d) return d;
      const j = { ...d.joints };
      if (hasFeet) {
        delete j.lToe;
        delete j.rToe;
      } else {
        const toe = (a: Pt, k: Pt): Pt => [clamp01(a[0] + (a[0] - k[0]) * 0.15 + 0.03), clamp01(a[1] + 0.02)];
        j.lToe = toe(j.lAnkle, j.lKnee);
        j.rToe = toe(j.rAnkle, j.rKnee);
      }
      return { ...d, joints: j };
    });

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    const input = { figure: draft, name, baseTagId: effectiveBase, tagIds };
    const r = editing
      ? { ...(await updatePoseSketchAction(editing.id, input)), id: editing.id }
      : await createPoseSketchAction({ ...input, sourceMediaItemId: photo?.mediaItemId ?? null });
    setSaving(false);
    if (!r.success || !r.id) return void toast.error(r.error ?? "Could not save the sketch");
    toast.success(tagIds.length ? "Sketch saved and linked" : "Sketch saved — under Unsorted until it has a group");
    onSaved?.(r.id);
    onClose();
  };

  const frontOptions: { value: Front; label: string; hint: string }[] = [
    { value: "left", label: "Her left", hint: "Her left limb is nearer the camera" },
    { value: "none", label: "Both", hint: "Neither is behind" },
    { value: "right", label: "Her right", hint: "Her right limb is nearer the camera" },
  ];
  const aspect = photo && photo.width > 0 && photo.height > 0 ? photo.width / photo.height : (draft?.aspect ?? 1);
  const title = editing ? `Edit sketch${editing.name ? ` — ${editing.name}` : ""}` : target.kind === "tag" ? `Trace a sketch — ${target.tagName}` : "Trace pose";

  const handleButton = (h: Handle, p: Pt, label: string, cls: string, key: string) => (
    <button
      key={key}
      type="button"
      aria-label={label}
      title={label}
      data-joint={h.kind === "joint" ? h.k : undefined}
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
        "absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 cursor-grab border-2 border-white shadow-md transition-transform duration-100 focus-visible:scale-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing",
        cls,
        drag && JSON.stringify(drag) === JSON.stringify(h) && "scale-150",
      )}
      style={{ left: `${p[0] * 100}%`, top: `${p[1] * 100}%` }}
    />
  );

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[95vh] overflow-y-auto sm:max-w-5xl" onKeyDown={(e) => e.stopPropagation()} data-testid="pose-tracer">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Drag each point onto the joint. <span className="text-sky-600 dark:text-sky-400">Blue</span> is her left,{" "}
            <span className="text-amber-600 dark:text-amber-400">amber</span> her right. Tab moves through the points, arrows nudge (Shift: further).
          </DialogDescription>
        </DialogHeader>

        {photos !== null && photos.length === 0 && !editing ? (
          <p className="text-sm text-muted-foreground" data-testid="pose-tracer-no-photos">
            No photo to trace on — this value has no examples and no photos carry it yet. Open any photo and use Trace pose there.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-[1fr_15rem]">
            <div className="space-y-2">
              {photos && photos.length > 1 && (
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
                  // The photo's shape before it loads, as tall as 60vh at most — the points sit on this box
                  style={{ aspectRatio: `${aspect}`, maxWidth: `calc(60vh * ${aspect})` }}
                  onPointerMove={(e) => {
                    if (!drag) return;
                    const p = pointAt(e.clientX, e.clientY);
                    if (p) move(drag, p);
                  }}
                  onPointerUp={() => setDrag(null)}
                  onPointerCancel={() => setDrag(null)}
                >
                  {photo && (
                    // eslint-disable-next-line @next/next/no-img-element -- MinIO URL
                    <img src={photo.url} alt="Photo traced on" className="absolute inset-0 h-full w-full object-fill" draggable={false} />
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
                        {BONES.map(([a, b]) => {
                          const p = draft.joints[a];
                          const q = draft.joints[b];
                          if (!p || !q) return null;
                          const side = sideOf(a) === sideOf(b) ? sideOf(a) : "c";
                          return (
                            <line
                              key={`${a}-${b}`}
                              x1={p[0] * 100}
                              y1={p[1] * 100}
                              x2={q[0] * 100}
                              y2={q[1] * 100}
                              vectorEffect="non-scaling-stroke"
                              strokeWidth={2.5}
                              className={side === "l" ? "stroke-sky-400" : side === "r" ? "stroke-amber-400" : "stroke-white"}
                              strokeOpacity={0.9}
                            />
                          );
                        })}
                      </svg>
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
                      {JOINTS.map((k) => {
                        const p = draft.joints[k];
                        if (!p) return null;
                        const side = sideOf(k);
                        return handleButton(
                          { kind: "joint", k },
                          p,
                          LABEL[k],
                          cn("rounded-full", side === "l" ? "bg-sky-500" : side === "r" ? "bg-amber-500" : "bg-white ring-1 ring-black/40"),
                          k,
                        );
                      })}
                    </>
                  )}
                </div>
              </div>
              <p className="text-xs text-muted-foreground" role="status" data-testid="pose-tracer-status">
                {status}
              </p>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-1.5">
                <span className="flex aspect-square items-center justify-center rounded-md border border-border/60 bg-white p-1 text-neutral-900">
                  {draft && <PoseFigure figure={draft} className="h-full w-full" />}
                </span>
                <span className="flex aspect-square items-center justify-center rounded-md border border-border/60 bg-neutral-900 p-1 text-neutral-100">
                  {draft && <PoseFigure figure={draft} className="h-full w-full" />}
                </span>
              </div>
              <ComposerSegmented
                label="Arm in front"
                value={draft?.front.arms ?? "none"}
                options={frontOptions}
                disabled={!draft}
                testId="pose-tracer-front-arms"
                onChange={(v) => setDraft((d) => (d ? { ...d, front: { ...d.front, arms: v } } : d))}
              />
              <ComposerSegmented
                label="Leg in front"
                value={draft?.front.legs ?? "none"}
                options={frontOptions}
                disabled={!draft}
                testId="pose-tracer-front-legs"
                onChange={(v) => setDraft((d) => (d ? { ...d, front: { ...d.front, legs: v } } : d))}
              />
              <div className="flex flex-wrap gap-1.5">
                <Button type="button" size="sm" variant="outline" onClick={toggleFeet} disabled={!draft} data-testid="pose-tracer-feet" aria-pressed={hasFeet}>
                  <Footprints size={14} aria-hidden="true" />
                  {hasFeet ? "No feet" : "Feet"}
                </Button>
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
