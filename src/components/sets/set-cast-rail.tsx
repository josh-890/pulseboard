"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { CastBond, CastBondKind } from "@/lib/services/relationship-service";
import { cn, focalStyle, getInitialsFromName } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const HOVER_SIZE = 64;
const AVATAR_SIZE = 64;
const SUPPORT_AVATAR_SIZE = 44;

type HeadshotData = { url: string; focalX: number | null; focalY: number | null };

export type CastMember = {
  personId: string;
  name: string;
  creditedAs: string | null;
  age: string;
  headshot: HeadshotData | null;
  era: { label: string | null; isBaseline: boolean; count: number } | null;
  /** Only appearing (support, 2026-10-24): after the models, under "Appearing", smaller */
  support?: boolean;
};

/**
 * Horizontal, scroll-snap rail of cast "poster" chips for the set hero: a
 * circular avatar on top with the common name / "as <alias>" / age centered
 * beneath, full name/credited-as on the hover tooltip (64px headshot). When the
 * chips overflow the width the rail scrolls; edge fades cue that there's more.
 * Support follows the models behind an "Appearing" label, in smaller chips.
 */
/** How each family bond shows between two chips (2026-12-03) — a sign, its colour, its words */
const BOND_LOOK: Record<CastBondKind, { sign: string; tone: string; words: (women: boolean) => string; womenMask?: string }> = {
  twin: { sign: "⚢", tone: "text-pink-500/80 dark:text-pink-300/80", words: () => "Twins" },
  sibling: { sign: "♀♀", tone: "text-violet-500/80 dark:text-violet-300/80 tracking-[-0.25em]", words: (w) => (w ? "Sisters" : "Siblings") },
  // Mother and daughter (2026-12-03): two profiles, the user's silhouette as a mask taking the colour; others ↕
  parent: { sign: "↕", tone: "text-amber-600/80 dark:text-amber-300/80", words: (w) => (w ? "Mother & daughter" : "Parent & child"), womenMask: "mother-daughter" },
  relative: { sign: "∿", tone: "text-sky-600/80 dark:text-sky-300/80", words: () => "Relatives" },
};

/**
 * Family side by side (2026-12-03): the second of a pair moves right after the
 * first — closest bonds first (twins, sisters, parent, relatives) — where both
 * are models or both only appearing, and the pair is not side by side yet
 */
export function withBondsTogether(cast: CastMember[], bonds: CastBond[]): CastMember[] {
  const out = [...cast];
  for (const { a, b } of bonds) {
    const i = out.findIndex((m) => m.personId === a);
    const j = out.findIndex((m) => m.personId === b);
    if (i < 0 || j < 0 || !!out[i]!.support !== !!out[j]!.support || Math.abs(i - j) === 1) continue;
    const [moved] = out.splice(Math.max(i, j), 1);
    out.splice(Math.min(i, j) + 1, 0, moved!);
  }
  return out;
}

export function SetCastRail({ cast: given, bonds = [] }: { cast: CastMember[]; bonds?: CastBond[] }) {
  const cast = withBondsTogether(given, bonds);
  const bondOf = (x?: CastMember, y?: CastMember) =>
    x && y ? bonds.find((d) => (d.a === x.personId && d.b === y.personId) || (d.a === y.personId && d.b === x.personId)) : undefined;
  const scrollRef = useRef<HTMLDivElement>(null);
  const [fade, setFade] = useState({ left: false, right: false });

  const updateFades = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setFade({
      left: scrollLeft > 1,
      right: scrollLeft + clientWidth < scrollWidth - 1,
    });
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => updateFades());
    observer.observe(el);
    updateFades();
    return () => observer.disconnect();
  }, [updateFades, cast.length]);

  if (cast.length === 0) return null;

  return (
    <TooltipProvider delayDuration={200}>
      <div className="relative">
        <div
          ref={scrollRef}
          onScroll={updateFades}
          className="flex gap-2 overflow-x-auto pb-1 snap-x"
        >
        {cast.map((m, i) => {
          const initials = getInitialsFromName(m.name);
          const size = m.support ? SUPPORT_AVATAR_SIZE : AVATAR_SIZE;
          const firstSupport = m.support && !cast[i - 1]?.support;
          return (
            <Fragment key={m.personId}>
            {(() => {
              const bond = bondOf(cast[i - 1], m);
              if (!bond) return null;
              const look = BOND_LOOK[bond.kind];
              const words = look.words(bond.women);
              return (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span
                      role="img"
                      aria-label={`${words}: ${cast[i - 1]!.name} and ${m.name}`}
                      data-testid="cast-bond"
                      data-bond={bond.kind}
                      data-parent-first={bond.parent ? String(bond.parent === cast[i - 1]?.personId) : undefined}
                      className={cn(
                        "z-10 flex shrink-0 self-start text-xl leading-none",
                        look.womenMask && bond.women ? "-mx-0.5" : "-mx-2",
                        look.tone,
                        m.support ? "mt-[24px]" : "mt-[31px]",
                      )}
                    >
                      {look.womenMask && bond.women ? (
                        <span
                          aria-hidden
                          className={cn(
                            "mask-mother-daughter -mt-0.5 inline-block h-6 w-8 bg-current",
                            // The silhouette reads daughter → mother; mirrored when the mother stands left
                            bond.parent === cast[i - 1]?.personId && "-scale-x-100",
                          )}
                        />
                      ) : (
                        look.sign
                      )}
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="text-xs">
                    {words}
                  </TooltipContent>
                </Tooltip>
              );
            })()}
            {firstSupport && (
              <div className="flex shrink-0 items-center self-stretch border-l border-white/10 pl-2">
                <span className="text-[11px] uppercase tracking-wide text-muted-foreground/70 [writing-mode:vertical-rl] rotate-180">
                  Appearing
                </span>
              </div>
            )}
            <Tooltip>
              <TooltipTrigger asChild>
                <Link
                  href={`/people/${m.personId}`}
                  data-trail-name={m.name}
                  aria-label={m.support ? `${m.name} (appearing)` : undefined}
                  className={cn(
                    "group flex shrink-0 snap-start flex-col items-center gap-1 rounded-xl border p-2 shadow-sm transition-colors hover:border-white/30 hover:bg-card",
                    m.support
                      ? "w-[84px] self-end border-white/10 bg-card/50 opacity-75 hover:opacity-100"
                      : "w-[100px] border-white/15 bg-card/80",
                  )}
                >
                  <div
                    className="relative shrink-0 overflow-hidden rounded-full border-2 border-card bg-muted/60"
                    style={{ width: size, height: size }}
                  >
                    {m.headshot ? (
                      <Image
                        src={m.headshot.url}
                        alt={m.name}
                        fill
                        className="object-cover"
                        style={focalStyle(m.headshot.focalX, m.headshot.focalY)}
                        unoptimized
                        sizes={`${size}px`}
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-sm font-semibold text-muted-foreground">
                        {initials}
                      </span>
                    )}
                  </div>

                  <div className="mt-0.5 w-full text-center">
                    <p
                      className={cn(
                        "line-clamp-2 font-medium leading-tight text-foreground [overflow-wrap:anywhere]",
                        m.support ? "text-xs" : "text-sm",
                      )}
                    >
                      {m.name}
                    </p>
                    {m.creditedAs && (
                      <p className="line-clamp-1 text-xs italic leading-tight text-muted-foreground/70">
                        as {m.creditedAs}
                      </p>
                    )}
                    {m.age && (
                      <p className="text-xs leading-tight text-muted-foreground/60">{m.age}</p>
                    )}
                    {m.era && m.era.count > 0 && (
                      <p
                        className={cn(
                          "truncate text-[11px] leading-tight",
                          m.era.count > 1
                            ? "italic text-muted-foreground/50"
                            : "text-amber-600/80 dark:text-amber-400/80",
                        )}
                      >
                        {m.era.count > 1
                          ? `${m.era.count} eras`
                          : m.era.isBaseline
                            ? "Baseline"
                            : m.era.label}
                      </p>
                    )}
                  </div>
                </Link>
              </TooltipTrigger>

              <TooltipContent
                side="top"
                sideOffset={6}
                className="flex flex-col items-center gap-2 rounded-xl border border-white/15 bg-card/90 p-2.5 shadow-xl backdrop-blur-md [&>svg]:fill-primary/35"
              >
                <div
                  className="relative overflow-hidden rounded-full border-2 border-white/20"
                  style={{ width: HOVER_SIZE, height: HOVER_SIZE }}
                >
                  {m.headshot ? (
                    <Image
                      src={m.headshot.url}
                      alt={m.name}
                      fill
                      className="object-cover"
                      style={focalStyle(m.headshot.focalX, m.headshot.focalY)}
                      unoptimized
                      sizes={`${HOVER_SIZE}px`}
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-xl font-medium text-muted-foreground">
                      {initials}
                    </span>
                  )}
                </div>
                <span className="text-xs font-medium text-popover-foreground">{m.name}</span>
                {m.creditedAs && (
                  <span className="text-xs italic text-muted-foreground">as {m.creditedAs}</span>
                )}
                {m.age && <span className="text-xs text-muted-foreground">{m.age}</span>}
                {m.support && <span className="text-[11px] text-muted-foreground">Appearing</span>}
              </TooltipContent>
            </Tooltip>
            </Fragment>
          );
        })}
        </div>

        {/* Edge fades — only when the rail overflows, cueing more off-screen */}
        {fade.left && (
          <div className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-card to-transparent" />
        )}
        {fade.right && (
          <div className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-card to-transparent" />
        )}
      </div>
    </TooltipProvider>
  );
}
