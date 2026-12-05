"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Footprints, Loader2, PersonStanding, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PoseFigure } from "@/components/composer/pose-figure";
import { getTagCardAction } from "@/lib/actions/tag-example-actions";
import { clearComposerPoseFigureAction, setComposerPoseFigureAction } from "@/lib/actions/composer-manage-actions";
import { figureFromLandmarks, JOINTS, templateFigure, type Front, type JointName, type Landmark, type PoseFigure as Figure, type Pt } from "@/lib/pose-figure";
import { ComposerSegmented } from "./composer-segmented";

export type ComposerPoseTracerProps = {
  tagId: string;
  tagName: string;
  figure: Figure | null;
  onChanged: () => void;
};

type Photo = { mediaItemId: string; url: string; thumbUrl: string; width: number; height: number };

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

/** Guide lines between the joints while tracing */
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

// ─── Detection (MediaPipe Pose, local, loaded on first use) ─────────────────

type Detector = { detect: (img: HTMLImageElement) => { landmarks: Landmark[][] } };
let detectorPromise: Promise<Detector> | null = null;

function loadDetector(): Promise<Detector> {
  detectorPromise ??= (async () => {
    const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
    // Self-hosted: public/mediapipe (wasm copied from node_modules by scripts/copy-mediapipe.mjs)
    const fileset = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
    return PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: "/mediapipe/pose_landmarker_full.task", delegate: "CPU" },
      runningMode: "IMAGE",
      numPoses: 1,
    });
  })().catch((err) => {
    detectorPromise = null;
    throw err;
  });
  return detectorPromise;
}

/** e2e: page.addInitScript(() => { window.__poseDetectOff = true }) — the template instead */
const detectionOff = () => typeof window !== "undefined" && (window as Window & { __poseDetectOff?: boolean }).__poseDetectOff === true;

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("The photo could not be loaded"));
    img.src = url;
  });
}

/**
 * A value's pose figure (2026-12-05): pick one of its photos, the joints are
 * proposed (MediaPipe, on this machine), drag them where they belong, say which
 * arm and leg are in front — the standard figure is drawn from that.
 */
export function ComposerPoseTracer({ tagId, tagName, figure, onChanged }: ComposerPoseTracerProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const clear = async () => {
    setBusy(true);
    const r = await clearComposerPoseFigureAction(tagId);
    setBusy(false);
    if (!r.success) return void toast.error(r.error ?? "Could not remove the figure");
    onChanged();
  };

  return (
    <div className="space-y-1" data-testid="composer-pose">
      <span className="block text-xs font-medium text-muted-foreground">Pose figure — traced on one of its photos, drawn as the standard figure</span>
      <div className="flex items-center gap-2">
        {figure && (
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-md border border-border/60 bg-muted/40 p-1 text-foreground">
            <PoseFigure figure={figure} className="h-full w-full" />
          </span>
        )}
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)} disabled={busy} data-testid="composer-pose-open">
          <PersonStanding size={14} aria-hidden="true" />
          {figure ? "Trace again" : "Trace a figure"}
        </Button>
        {figure && (
          <Button type="button" size="sm" variant="ghost" onClick={() => void clear()} disabled={busy} data-testid="composer-pose-clear" aria-label={`Remove the pose figure of ${tagName}`}>
            {busy ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Trash2 size={14} aria-hidden="true" />}
            Remove
          </Button>
        )}
      </div>
      {open && <TracerDialog tagId={tagId} tagName={tagName} figure={figure} onClose={() => setOpen(false)} onSaved={onChanged} />}
    </div>
  );
}

type TracerDialogProps = { tagId: string; tagName: string; figure: Figure | null; onClose: () => void; onSaved: () => void };

function TracerDialog({ tagId, tagName, figure, onClose, onSaved }: TracerDialogProps) {
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [draft, setDraft] = useState<Figure | null>(null);
  const [status, setStatus] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [drag, setDrag] = useState<JointName | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const seq = useRef(0);

  // A chosen photo: the stored joints when it was traced on, else propose
  const choose = useCallback(
    (p: Photo | null) => {
      setPhoto(p);
      if (!p) return;
      const run = ++seq.current;
      const aspect = p.width > 0 && p.height > 0 ? p.width / p.height : 1;
      if (figure && figure.mediaItemId === p.mediaItemId) {
        setDraft(figure);
        setStatus("The saved figure — drag the points to change it");
        return;
      }
      if (detectionOff()) {
        setDraft(templateFigure(aspect, p.mediaItemId));
        setStatus("Place the points by hand");
        return;
      }
      setDraft(null);
      setStatus("Finding the joints…");
      void (async () => {
        try {
          const [detector, img] = await Promise.all([loadDetector(), loadImage(p.url)]);
          if (run !== seq.current) return;
          const lms = detector.detect(img).landmarks[0];
          const a = img.naturalWidth / img.naturalHeight || aspect;
          if (lms?.length === 33) {
            setDraft(figureFromLandmarks(lms, a, p.mediaItemId));
            setStatus("Proposed — drag any point that is off");
          } else {
            setDraft(templateFigure(a, p.mediaItemId));
            setStatus("No person found — place the points by hand");
          }
        } catch (err) {
          console.error("[pose-tracer] detection failed", err);
          if (run !== seq.current) return;
          setDraft(templateFigure(aspect, p.mediaItemId));
          setStatus("The joints could not be proposed — place the points by hand");
        }
      })();
    },
    [figure],
  );

  // The value's examples first, then photos carrying the tag
  useEffect(() => {
    let live = true;
    void getTagCardAction(tagId).then((card) => {
      if (!live) return;
      const list: Photo[] = [
        ...(card?.examples ?? []).map((e) => ({ mediaItemId: e.mediaItemId, url: e.url, thumbUrl: e.url, width: e.width, height: e.height })),
        ...(card?.proposals ?? []).map((p) => ({ mediaItemId: p.mediaItemId, url: p.viewUrl, thumbUrl: p.thumbUrl, width: p.width, height: p.height })),
      ];
      setPhotos(list);
      choose(list.find((p) => p.mediaItemId === figure?.mediaItemId) ?? list[0] ?? null);
    });
    return () => {
      live = false;
    };
  }, [tagId, figure?.mediaItemId, choose]);

  const setJoint = useCallback((k: JointName, p: Pt) => {
    setDraft((d) => (d ? { ...d, joints: { ...d.joints, [k]: [clamp01(p[0]), clamp01(p[1])] } } : d));
  }, []);

  const pointAt = (clientX: number, clientY: number): Pt | null => {
    const r = frameRef.current?.getBoundingClientRect();
    if (!r || r.width === 0) return null;
    return [(clientX - r.left) / r.width, (clientY - r.top) / r.height];
  };

  const nudge = (k: JointName, e: React.KeyboardEvent) => {
    const p = draft?.joints[k];
    if (!p) return;
    const step = e.shiftKey ? 0.02 : 0.004;
    const d: Record<string, Pt> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (d[e.key]) {
      e.preventDefault();
      setJoint(k, [p[0] + d[e.key][0], p[1] + d[e.key][1]]);
    }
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
    const r = await setComposerPoseFigureAction(tagId, draft);
    setSaving(false);
    if (!r.success) return void toast.error(r.error ?? "Could not save the figure");
    toast.success(`Pose figure for ${tagName} saved`);
    onSaved();
    onClose();
  };

  const frontOptions: { value: Front; label: string; hint: string }[] = [
    { value: "left", label: "Her left", hint: "Her left limb is nearer the camera" },
    { value: "none", label: "Both", hint: "Neither is behind" },
    { value: "right", label: "Her right", hint: "Her right limb is nearer the camera" },
  ];

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[95vh] max-w-5xl overflow-y-auto" onKeyDown={(e) => e.stopPropagation()} data-testid="composer-pose-dialog">
        <DialogHeader>
          <DialogTitle>Pose figure — {tagName}</DialogTitle>
          <DialogDescription>
            Drag each point onto the joint. <span className="text-sky-600 dark:text-sky-400">Blue</span> is her left,{" "}
            <span className="text-amber-600 dark:text-amber-400">amber</span> her right. Tab moves through the points, arrows nudge (Shift: further).
          </DialogDescription>
        </DialogHeader>

        {photos === null ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 size={14} className="animate-spin" aria-hidden="true" /> Loading its photos…
          </p>
        ) : photos.length === 0 ? (
          <p className="text-sm text-muted-foreground" data-testid="composer-pose-no-photos">
            This value has no examples and no photos carry it yet — add an example in its card first.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-[1fr_12rem]">
            <div className="space-y-2">
              {photos.length > 1 && (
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
              {photo && (
                <div className="flex justify-center rounded-lg bg-muted/40 p-2">
                  <div
                    ref={frameRef}
                    className="relative w-full touch-none select-none"
                    // The photo's shape before it loads, as tall as 62vh at most — the points sit on this box
                    style={{ aspectRatio: `${photo.width || 1} / ${photo.height || 1}`, maxWidth: `calc(62vh * ${(photo.width || 1) / (photo.height || 1)})` }}
                    onPointerMove={(e) => {
                      if (!drag) return;
                      const p = pointAt(e.clientX, e.clientY);
                      if (p) setJoint(drag, p);
                    }}
                    onPointerUp={() => setDrag(null)}
                    onPointerCancel={() => setDrag(null)}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- MinIO URL */}
                    <img src={photo.url} alt={`Photo of ${tagName}`} className="absolute inset-0 h-full w-full object-fill" draggable={false} />
                    {draft && (
                      <>
                        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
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
                        {JOINTS.map((k) => {
                          const p = draft.joints[k];
                          if (!p) return null;
                          const side = sideOf(k);
                          return (
                            <button
                              key={k}
                              type="button"
                              aria-label={LABEL[k]}
                              title={LABEL[k]}
                              data-joint={k}
                              onPointerDown={(e) => {
                                e.preventDefault();
                                e.currentTarget.focus();
                                setDrag(k);
                              }}
                              onKeyDown={(e) => nudge(k, e)}
                              className={cn(
                                "absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full border-2 border-white shadow-md transition-transform duration-100 focus-visible:scale-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing",
                                side === "l" ? "bg-sky-500" : side === "r" ? "bg-amber-500" : "bg-white ring-1 ring-black/40",
                                drag === k && "scale-150",
                              )}
                              style={{ left: `${p[0] * 100}%`, top: `${p[1] * 100}%` }}
                            />
                          );
                        })}
                      </>
                    )}
                  </div>
                </div>
              )}
              <p className="text-xs text-muted-foreground" role="status" data-testid="composer-pose-status">
                {status}
              </p>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <span className="block text-xs font-medium text-muted-foreground">The figure on the tile</span>
                <div className="grid grid-cols-2 gap-1.5">
                  <span className="flex aspect-square items-center justify-center rounded-md border border-border/60 bg-white p-1 text-neutral-900">
                    {draft && <PoseFigure figure={draft} className="h-full w-full" />}
                  </span>
                  <span className="flex aspect-square items-center justify-center rounded-md border border-border/60 bg-neutral-900 p-1 text-neutral-100">
                    {draft && <PoseFigure figure={draft} className="h-full w-full" />}
                  </span>
                </div>
              </div>
              <ComposerSegmented
                label="Arm in front"
                value={draft?.front.arms ?? "none"}
                options={frontOptions}
                disabled={!draft}
                testId="composer-pose-front-arms"
                onChange={(v) => setDraft((d) => (d ? { ...d, front: { ...d.front, arms: v } } : d))}
              />
              <ComposerSegmented
                label="Leg in front"
                value={draft?.front.legs ?? "none"}
                options={frontOptions}
                disabled={!draft}
                testId="composer-pose-front-legs"
                onChange={(v) => setDraft((d) => (d ? { ...d, front: { ...d.front, legs: v } } : d))}
              />
              <Button type="button" size="sm" variant="outline" onClick={toggleFeet} disabled={!draft} data-testid="composer-pose-feet" aria-pressed={hasFeet}>
                <Footprints size={14} aria-hidden="true" />
                {hasFeet ? "Without feet" : "With feet"}
              </Button>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void save()} disabled={!draft || saving} data-testid="composer-pose-save">
            {saving && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
            Save figure
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
