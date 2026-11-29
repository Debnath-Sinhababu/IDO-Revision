import Link from "next/link";
import { browseFacts } from "@/lib/data/browse";
import { getOverview } from "@/lib/data/overview";
import { FACT_QUICK_FILTERS, IMPORTANCE_LEVELS, PAGE_SIZE } from "@/lib/domain/constants";
import { formatPages } from "@/lib/domain/pages";
import { firstParam, pageNumber } from "@/lib/domain/text";
import { EmptyState, PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { inputClass } from "@/components/ui/button";

export const metadata = { title: "Fact Bank" };

export default async function FactBankPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  const filters = {
    q: firstParam(query.q),
    subjectId: firstParam(query.subjectId),
    classId: firstParam(query.classId),
    importance: firstParam(query.importance),
    category: firstParam(query.category),
    page: pageNumber(query.page),
  };
  const [overview, facts] = await Promise.all([getOverview(), browseFacts(filters)]);
  const pages = Math.max(1, Math.ceil(facts.total / PAGE_SIZE));

  return (
    <div>
      <PageHeader
        title="Fact bank"
        bn="তথ্য"
        description="Facts from every subject. Add a subject in the app and its facts appear here with the same filters."
        actions={<a className="text-sm underline" href="/api/export/facts">Download CSV</a>}
      />
      <form className="mb-4 flex flex-wrap gap-2" method="get">
        <input className={inputClass} style={{ maxWidth: 240 }} name="q" defaultValue={filters.q} placeholder="Search facts" aria-label="Search facts" />
        <select className={inputClass} style={{ maxWidth: 220 }} name="subjectId" defaultValue={filters.subjectId} aria-label="Subject">
          <option value="">All subjects</option>
          {overview.subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
        </select>
        <select className={inputClass} style={{ maxWidth: 220 }} name="classId" defaultValue={filters.classId} aria-label="Class">
          <option value="">All classes</option>
          {overview.classes.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
        <select className={inputClass} style={{ maxWidth: 160 }} name="importance" defaultValue={filters.importance} aria-label="Importance">
          <option value="">Any importance</option>
          {IMPORTANCE_LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
        </select>
        <select className={inputClass} style={{ maxWidth: 220 }} name="category" defaultValue={filters.category} aria-label="Category">
          <option value="">Any category</option>
          {FACT_QUICK_FILTERS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
        <button className="rounded-lg border border-line px-3 text-sm" type="submit">Filter</button>
      </form>
      {facts.items.length === 0 ? (
        <EmptyState title="No facts yet" body="Open a class and add a fact, or import a study pack. Filters stay empty until the library has matching rows." />
      ) : (
        <ul className="space-y-2">
          {facts.items.map((fact) => (
            <li key={fact.id} className="rounded-lg border border-line bg-card p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium" dir="auto">{fact.title}</p>
                  <p dir="auto">{fact.value}</p>
                </div>
                <Badge tone={fact.importance}>{fact.importance}</Badge>
              </div>
              <p className="mt-1 text-xs text-muted">
                {fact.subjectName} · <Link className="underline" href={`/subjects/${fact.subjectId}/classes/${fact.classId}?tab=facts`}>{fact.classTitle}</Link>
                {fact.topicName ? ` · ${fact.topicName}` : ""} · {fact.category}{fact.year ? ` · ${fact.year}` : ""} · {formatPages(fact.pageStart, fact.pageEnd)} {fact.sourceFileName}
              </p>
            </li>
          ))}
        </ul>
      )}
      <Pager page={filters.page} pages={pages} query={filters} />
    </div>
  );
}

function Pager({ page, pages, query }: { page: number; pages: number; query: Record<string, string | number> }) {
  if (pages <= 1) return null;
  const href = (next: number) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (key === "page" || value === "" || value == null) continue;
      params.set(key, String(value));
    }
    params.set("page", String(next));
    return `?${params.toString()}`;
  };
  return (
    <p className="mt-4 flex gap-3 text-sm">
      {page > 1 ? <Link className="underline" href={href(page - 1)}>Previous</Link> : null}
      <span>Page {page} of {pages}</span>
      {page < pages ? <Link className="underline" href={href(page + 1)}>Next</Link> : null}
    </p>
  );
}
