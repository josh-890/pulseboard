"use client";

import { useEffect, useRef, useState } from "react";
import {
  SearchSyntaxChips,
  SearchSyntaxHelp,
} from "@/components/shared/search-syntax-hint";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function SetSearch() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [value, setValue] = useState(searchParams.get("q") ?? "");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    debounceRef.current = setTimeout(() => {
      const currentQ = searchParams.get("q") ?? "";
      const trimmed = value.trim();
      if (trimmed === currentQ) return;
      const params = new URLSearchParams(searchParams.toString());
      if (trimmed) {
        params.set("q", trimmed);
      } else {
        params.delete("q");
      }
      router.replace(`/sets?${params.toString()}`);
    }, 300);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [value, router, searchParams]);

  function handleClear() {
    setValue("");
    const params = new URLSearchParams(searchParams.toString());
    params.delete("q");
    router.replace(`/sets?${params.toString()}`);
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1">
        <div className="relative flex-1">
          <Search
            size={16}
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
            aria-hidden="true"
          />
          <Input
            type="search"
            placeholder="Search sets…  (mar* · *ez · =x · !x)"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className={cn("pl-9", value && "pr-8")}
            aria-label="Search sets by title"
          />
          {value && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear search"
              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              <X size={14} />
            </button>
          )}
        </div>
        <SearchSyntaxHelp />
      </div>
      <SearchSyntaxChips query={value} />
    </div>
  );
}
