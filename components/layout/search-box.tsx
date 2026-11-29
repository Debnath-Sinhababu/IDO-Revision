"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { SearchHit } from "@/lib/search/types";

export function SearchBox() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (query.trim().length < 2) {
      setHits([]);
      return;
    }
    const handle = setTimeout(async () => {
      const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
      if (!response.ok) return;
      const body = (await response.json()) as { hits: SearchHit[] };
      setHits(body.hits ?? []);
      setOpen(true);
    }, 300);
    return () => clearTimeout(handle);
  }, [query]);

  return (
    <div className="relative min-w-0 flex-1">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (query.trim().length < 2) return;
          setOpen(false);
          router.push(`/search?q=${encodeURIComponent(query.trim())}`);
        }}
      >
        <label className="sr-only" htmlFor="global-search">
          Search the study library
        </label>
        <input
          id="global-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onFocus={() => hits.length > 0 && setOpen(true)}
          placeholder="Search subjects, classes, facts, MCQs…"
          className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
        />
      </form>
      {open && hits.length > 0 ? (
        <div className="absolute z-20 mt-1 max-h-96 w-full overflow-auto rounded-lg border border-line bg-card shadow-lg">
          {hits.map((hit) => (
            <a key={`${hit.type}-${hit.id}`} href={hit.href} className="block border-b border-line px-3 py-2 last:border-0 hover:bg-paper" onClick={() => setOpen(false)}>
              <span className="text-xs text-muted">{hit.type} · {hit.context}</span>
              <span className="block text-sm">{hit.title}</span>
            </a>
          ))}
        </div>
      ) : null}
    </div>
  );
}
