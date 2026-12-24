"use client";

import { BookOpen } from "lucide-react";
import { useOpenPhoto } from "@/components/atlas/calibration-photo-viewer";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ANCHOR_ORDER, ANCHOR_STAGES, anchorLabel, ANCHORS, OPENING_DESCRIPTION, QUICK_TEST, READING_RULES, SIGNS, type LevelExample, type OpeningKey } from "@/lib/scale-anchors";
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
// anatomy (definition by how the opening behaves, typical forms, test — 2026-12-23), the order of the questions and the
// reading rules, the full sign per stage and the user's example photos (double-click opens one full screen). The column of the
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
        {ANCHORS[key].some((a) => a.mechanism) && (
          <section className="min-w-0 space-y-2 text-sm" data-testid="calibration-anchor-guide-glance">
            <h3 className="text-xs font-medium tracking-wide uppercase text-muted-foreground">At a glance — the anchor is how the opening behaves</h3>
            <div className="min-w-0 overflow-x-auto">
              <table className="w-full min-w-[36rem] border-separate border-spacing-x-2 border-spacing-y-1 text-left text-xs">
                <thead>
                  <tr className="text-muted-foreground"><th scope="col" className="font-medium">Anchor</th><th scope="col" className="font-medium">Name</th><th scope="col" className="font-medium">Mechanism</th><th scope="col" className="font-medium">Stage 3</th></tr>
                </thead>
                <tbody>
                  {ANCHORS[key].map((a) => (
                    <tr key={a.key} data-testid="calibration-anchor-guide-glance-row" data-glance={a.key}>
                      <td className="font-mono align-top">{a.key}</td>
                      <td className="align-top"><span className="font-medium">{a.label ?? a.name}</span>{a.label && <span className="text-muted-foreground"> ({a.name})</span>}</td>
                      <td className="align-top">{a.mechanism}</td>
                      <td className="align-top">{a.stage3}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {QUICK_TEST[key].length > 0 && (
              <ol className="list-decimal space-y-0.5 pl-5 text-xs">
                {QUICK_TEST[key].map((q) => (
                  <li key={q.question}>{q.question}{" "}
                    {q.answers.map((x, i) => {
                      const a = ANCHORS[key].find((an) => an.key === x.anchor);
                      return <span key={x.anchor}>{i > 0 && " · "}<span className="text-muted-foreground">{x.answer} →</span> <span className="font-medium">{a?.label ?? a?.name}</span></span>;
                    })}
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}
        {ANCHOR_ORDER[key].length > 0 && (
          <section className="space-y-1 text-sm" data-testid="calibration-anchor-guide-order">
            <h3 className="text-xs font-medium tracking-wide uppercase text-muted-foreground">Choosing the anchor — ask in this order</h3>
            <ol className="list-decimal space-y-0.5 pl-5">{ANCHOR_ORDER[key].map((q) => <li key={q}>{q}</li>)}</ol>
          </section>
        )}
        <div className="min-w-0 overflow-x-auto">
          <table className="w-full min-w-[44rem] border-separate border-spacing-1 text-left text-xs">
            <thead>
              <tr>
                <th scope="col" className="w-40 align-bottom font-medium sm:w-60">Anatomy</th>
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
                    <span className="block text-sm font-medium"><span className="text-muted-foreground font-mono text-xs">{a.key}</span> {anchorLabel(a)}</span>
                    {a.mechanism && <span className="mt-0.5 block italic">{a.mechanism}</span>}
                    <span className="mt-0.5 block">{a.definition ?? a.hint}</span>
                    {a.forms && (
                      <span className="mt-1 block space-y-0.5" data-testid="calibration-anchor-guide-forms">
                        <span className="text-muted-foreground block">Typical forms:</span>
                        {a.forms.map((f) => <span key={f.term} className="block"><span className="font-medium">{f.term}</span> <span className="text-muted-foreground">({f.form})</span></span>)}
                      </span>
                    )}
                    {a.test && <span className="mt-1 block"><span className="text-muted-foreground">Test:</span> {a.test}</span>}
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
                                <span key={e.id} onDoubleClick={() => openPhoto(e.profileId, { ids: examples.filter((x) => x.attributeKey === key && x.ordinal === s).map((x) => x.profileId), label: `examples of ${key} ${s}` })} title="Double-click to view full screen"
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
        {READING_RULES[key].length > 0 && (
          <section className="space-y-1 text-xs" data-testid="calibration-anchor-guide-rules">
            <h3 className="font-medium tracking-wide uppercase text-muted-foreground">Reading rules</h3>
            <ul className="space-y-0.5">{READING_RULES[key].map((r) => <li key={r.name}><span className="font-medium">{r.name}:</span> {r.rule}</li>)}</ul>
          </section>
        )}
      </DialogContent>
    </Dialog>
  );
}
