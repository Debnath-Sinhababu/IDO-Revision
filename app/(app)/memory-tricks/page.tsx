import Link from "next/link";
import { browseTricks } from "@/lib/data/browse";
import { getOverview } from "@/lib/data/overview";
import { PAGE_SIZE } from "@/lib/domain/constants";
import { firstParam, pageNumber } from "@/lib/domain/text";
import { EmptyState, PageHeader } from "@/components/shared/page-header";
import { inputClass } from "@/components/ui/button";

export const metadata = { title: "Memory tricks" };

export default async function MemoryTricksPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  const filters = {
    q: firstParam(query.q),
    subjectId: firstParam(query.subjectId),
    classId: firstParam(query.classId),
    page: pageNumber(query.page),
  };
  const [overview, tricks] = await Promise.all([getOverview(), browseTricks(filters)]);
  const pages = Math.max(1, Math.ceil(tricks.total / PAGE_SIZE));

  return (
    <div>
      <PageHeader title="Memory tricks" bn="স্মৃতি কৌশল" description="Each trick can point at the facts it is meant to recall. A trick with no linked fact is marked so you can fix it." />
      <form className="mb-4 flex flex-wrap gap-2" method="get">
        <input className={inputClass} style={{ maxWidth: 240 }} name="q" defaultValue={filters.q} placeholder="Search tricks" aria-label="Search tricks" />
        <select className={inputClass} style={{ maxWidth: 220 }} name="subjectId" defaultValue={filters.subjectId} aria-label="Subject">
          <option value="">All subjects</option>
          {overview.subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
        </select>
        <select className={inputClass} style={{ maxWidth: 220 }} name="classId" defaultValue={filters.classId} aria-label="Class">
          <option value="">All classes</option>
          {overview.classes.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
        <button className="rounded-lg border border-line px-3 text-sm" type="submit">Filter</button>
      </form>
      {tricks.items.length === 0 ? (
        <EmptyState title="No memory tricks yet" body="Add one inside a class, or import a study pack that includes memoryTricks." />
      ) : (
        <ul className="space-y-3">
          {tricks.items.map((trick) => (
            <li key={trick.id} className="rounded-lg border border-line bg-card p-3">
              <p className="font-medium" dir="auto">{trick.title}</p>
              <p className="text-xs text-muted">{trick.trickType} · {trick.subjectName} · <Link className="underline" href={`/subjects/${trick.subjectId}/classes/${trick.classId}?tab=tricks`}>{trick.classTitle}</Link></p>
              <p className="mt-2" dir="auto">{trick.mnemonic}</p>
              <p className="text-sm text-muted" dir="auto">{trick.explanation}</p>
              {trick.facts.length === 0 ? (
                <p className="mt-2 text-sm text-warn">No fact is linked, so this trick cannot be checked against the fact bank.</p>
              ) : (
                <ul className="mt-2 list-disc pl-5 text-sm">
                  {trick.facts.map((fact) => <li key={fact.id}>{fact.title}: {fact.value}</li>)}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
      {pages > 1 ? (
        <p className="mt-4 flex gap-3 text-sm">
          {filters.page > 1 ? <Link className="underline" href={`?q=${encodeURIComponent(filters.q)}&subjectId=${filters.subjectId}&classId=${filters.classId}&page=${filters.page - 1}`}>Previous</Link> : null}
          <span>Page {filters.page} of {pages}</span>
          {filters.page < pages ? <Link className="underline" href={`?q=${encodeURIComponent(filters.q)}&subjectId=${filters.subjectId}&classId=${filters.classId}&page=${filters.page + 1}`}>Next</Link> : null}
        </p>
      ) : null}
    </div>
  );
}
