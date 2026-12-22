"use client";

import { BookOpen } from "lucide-react";
import { useOpenPhoto } from "@/components/atlas/calibration-photo-viewer";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ANCHOR_STAGES, ANCHORS, OPENING_DESCRIPTION, SIGNS, type LevelExample, type OpeningKey } from "@/lib/scale-anchors";
import type { ScaleAttributeView } from "@/lib/scale-calibration";
import { cn } from "@/lib/utils";

export type CalibrationAnchorGuideProps = {
  attribute: ScaleAttributeView;
  /** the stage set on this photo */
  current: number;
  profileId: string;
  examples: LevelExample[];
  thumbOf: (profileId: string) => string | null;
};

// The anchor guide (2026-12-22): every anatomy anchor of VP / VA against the stages 1–3 in one table — the anchor's
// anatomy, the full sign per stage and the user's example photos (double-click opens one full screen). The column of the
// stage set on this photo is marked, the cell this photo exemplifies ringed. Only shows.
export function CalibrationAnchorGuide({ attribute, current, profileId, examples, thumbOf }: CalibrationAnchorGuideProps) {
  const openPhoto = useOpenPhoto();
  const key = attribute.key as OpeningKey;
  const levelName = (o: number) => attribute.levels.find((l) => l.ordinal === o)?.name ?? `${o}`;
  const mine = examples.find((e) => e.profileId === profileId && e.attributeKey === key);
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" aria-label={`${key} anchors — every stage and anatomy`} title="Anchors — every stage and anatomy" data-testid={`calibration-anchor-guide-open-${key}`}
          className="text-muted-foreground hover:text-foreground hover:bg-muted shrink-0 rounded-md p-1 transition-colors focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">
          <BookOpen className="h-4 w-4" />
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] max-w-[min(64rem,calc(100vw-2rem))] overflow-y-auto sm:max-w-[min(64rem,calc(100vw-2rem))]" data-testid={`calibration-anchor-guide-${key}`}>
        <DialogTitle className="text-base"><span className="font-mono">{key}</span> {attribute.name} — anchors</DialogTitle>
        <DialogDescription>{OPENING_DESCRIPTION[key]}.</DialogDescription>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] border-separate border-spacing-1 text-left text-xs">
            <thead>
              <tr>
                <th scope="col" className="w-28 align-bottom font-medium sm:w-44">Anatomy</th>
                {ANCHOR_STAGES.map((s) => (
                  <th key={s} scope="col" aria-current={s === current ? "true" : undefined}
                    className={cn("rounded-md px-2 py-1 align-bottom font-medium", s === current && "bg-rose-500/15 ring-1 ring-rose-400/40")}>
                    <span className="font-mono">{key} {s}</span> <span className="text-muted-foreground font-normal">{levelName(s)}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ANCHORS[key].map((a) => (
                <tr key={a.key} data-testid="calibration-anchor-guide-row" data-anchor={a.key}>
                  <th scope="row" className="rounded-md bg-muted/40 px-2 py-1.5 align-top font-normal">
                    <span className="block text-sm font-medium">{a.name}</span>
                    <span className="text-muted-foreground">{a.hint}</span>
                  </th>
                  {ANCHOR_STAGES.map((s) => {
                    const here = examples.filter((e) => e.attributeKey === key && e.ordinal === s && e.anchor === a.key);
                    const isMine = mine?.ordinal === s && mine.anchor === a.key;
                    return (
                      <td key={s} data-testid="calibration-anchor-guide-cell" data-stage={s} data-mine={isMine ? "true" : undefined}
                        className={cn("space-y-1.5 rounded-md border px-2 py-1.5 align-top", s === current ? "border-rose-400/40 bg-rose-500/5" : "border-border", isMine && "ring-2 ring-rose-400")}>
                        <p>{SIGNS[key][s]?.[a.key]}</p>
                        {here.length > 0 ? (
                          <div className="flex gap-1.5">
                            {here.map((e) => {
                              const t = thumbOf(e.profileId);
                              return (
                                <span key={e.id} onDoubleClick={() => openPhoto(e.profileId)} title="Double-click to view full screen"
                                  className={cn("bg-muted/50 block h-16 w-16 shrink-0 cursor-zoom-in overflow-hidden rounded", e.profileId === profileId && "ring-2 ring-rose-400")}>
                                  {/* eslint-disable-next-line @next/next/no-img-element -- local media thumbnails */}
                                  {t && <img src={t} alt="" className="h-full w-full object-cover" loading="lazy" />}
                                </span>
                              );
                            })}
                          </div>
                        ) : <p className="text-muted-foreground italic">no example yet</p>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
}
