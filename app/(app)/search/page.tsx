import Link from "next/link";
import { searchLibrary } from "@/lib/data/search";
import { firstParam } from "@/lib/domain/text";
import { EmptyState, PageHeader } from "@/components/shared/page-header";
import { inputClass } from "@/components/ui/button";

export const metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = firstParam((await searchParams).q);
  const hits = q.length >= 2 ? await searchLibrary(q) : [];

  return (
    <div>
      <PageHeader title="Search" description="Subjects, classes, topics, notes, facts, tricks, MCQs, and source file names." />
      <form className="mb-4 flex gap-2" method="get">
        <input className={inputClass} name="q" defaultValue={q} aria-label="Search the library" />
        <button className="rounded-lg bg-accent px-3 text-sm text-white" type="submit">Search</button>
      </form>
      {q.length < 2 ? <p className="text-sm text-muted">Type at least two characters.</p> : null}
      {q.length >= 2 && hits.length === 0 ? <EmptyState title="No matches" body="Try a shorter word. Search looks through your own rows only." /> : null}
      <ul className="space-y-2">
        {hits.map((hit) => (
          <li key={`${hit.type}-${hit.id}`}>
            <Link className="block rounded-lg border border-line bg-card p-3 hover:border-accent" href={hit.href}>
              <p className="text-xs text-muted">{hit.type}{hit.context ? ` · ${hit.context}` : ""}</p>
              <p className="font-medium" dir="auto">{hit.title}</p>
              {hit.snippet ? <p className="text-sm text-muted" dir="auto">{hit.snippet}</p> : null}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
