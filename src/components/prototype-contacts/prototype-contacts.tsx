"use client";

// PROTOTYPE (2026-12-08) — throwaway. Three variants of entering contacts (site · action · who · with what),
// switchable via ?variant=A|B|C and the floating bar (← →). Nothing is saved. Delete when decided.
import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Contact, ProtoObject } from "./contact-model";
import { ProtoFrame } from "./proto-frame";
import { VariantBodyMap } from "./variant-body-map";
import { VariantSiteRows } from "./variant-site-rows";
import { VariantSentence } from "./variant-sentence";

const VARIANTS = [
  { key: "A", name: "Body map" },
  { key: "B", name: "Site rows (seat plan)" },
  { key: "C", name: "Sentence builder" },
] as const;

export function PrototypeContacts({ objects }: { objects: ProtoObject[] }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const key = (params.get("variant") ?? "A").toUpperCase();
  const i = Math.max(0, VARIANTS.findIndex((v) => v.key === key));
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [clicks, setClicks] = useState(0);
  const go = (n: number) => {
    const v = VARIANTS[(n + VARIANTS.length) % VARIANTS.length]!;
    router.replace(`${pathname}?variant=${v.key}`, { scroll: false });
    setContacts([]);
    setClicks(0);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "ArrowLeft") go(i - 1);
      if (e.key === "ArrowRight") go(i + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const props = { objects, contacts, setContacts };

  return (
    <div onClickCapture={(e) => { if ((e.target as HTMLElement).closest("button") && !(e.target as HTMLElement).closest("[data-proto-bar]")) setClicks((c) => c + 1); }}>
      <ProtoFrame contacts={contacts} setContacts={setContacts} clicks={clicks} resetClicks={() => setClicks(0)}>
        {VARIANTS[i]!.key === "A" && <VariantBodyMap {...props} />}
        {VARIANTS[i]!.key === "B" && <VariantSiteRows {...props} />}
        {VARIANTS[i]!.key === "C" && <VariantSentence {...props} />}
      </ProtoFrame>
      {process.env.NODE_ENV !== "production" && (
        <div data-proto-bar className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full bg-zinc-900 px-4 py-2 text-sm text-white shadow-xl">
          <button type="button" aria-label="Previous variant" onClick={() => go(i - 1)}>←</button>
          <span className="font-mono">{VARIANTS[i]!.key} — {VARIANTS[i]!.name}</span>
          <button type="button" aria-label="Next variant" onClick={() => go(i + 1)}>→</button>
        </div>
      )}
    </div>
  );
}
