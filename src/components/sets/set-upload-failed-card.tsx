import { FileWarning } from "lucide-react";
import { DismissFailedUploadButton } from "@/components/dashboard/dismiss-failed-upload-button";

// The full list of files the archive upload agent could not upload into this set
// (Set.archiveUploadFailed, 2026-12-05) — the dashboard only names the first two.
// An entry comes off by itself once a file of that name arrives in the set.

export type SetUploadFailedCardProps = { setId: string; title: string; entries: string[] };

/** "<file name> (<reason>)" → its parts; a name may itself hold parentheses ("img (1).jpg") */
export function splitFailedEntry(entry: string): { name: string; reason: string | null } {
  const m = /^(.+\.[A-Za-z0-9]+) \((.+)\)$/.exec(entry);
  return m ? { name: m[1], reason: m[2] } : { name: entry, reason: null };
}

export function SetUploadFailedCard({ setId, title, entries }: SetUploadFailedCardProps) {
  return (
    <section
      id="upload-failed"
      data-testid="set-upload-failed"
      aria-labelledby="upload-failed-heading"
      className="scroll-mt-24 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 shadow-md backdrop-blur-sm sm:p-5"
    >
      <div className="flex flex-wrap items-start gap-2">
        <FileWarning size={16} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h2 id="upload-failed-heading" className="text-sm font-semibold">
            {entries.length} file{entries.length === 1 ? "" : "s"} from the archive did not upload
          </h2>
          <p className="text-xs text-muted-foreground">
            Upload them by hand with the same file name and each leaves this list by itself — or dismiss what you won&apos;t upload.
          </p>
        </div>
        <DismissFailedUploadButton setId={setId} title={title} />
      </div>
      <ul className="mt-3 max-h-72 space-y-0.5 overflow-y-auto pl-6 text-xs">
        {entries.map((entry) => {
          const { name, reason } = splitFailedEntry(entry);
          return (
            <li key={entry} className="flex flex-wrap gap-x-2 break-all">
              <span className="font-mono">{name}</span>
              {reason && <span className="text-muted-foreground">{reason}</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
