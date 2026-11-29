import type { ReactNode } from "react";

export function PageHeader({
  title,
  bn,
  description,
  actions,
}: {
  title: string;
  bn?: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {bn ? (
          <p className="text-sm text-muted" lang="bn">
            {bn}
          </p>
        ) : null}
        {description ? <p className="mt-2 max-w-2xl text-sm text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-card px-5 py-8">
      <h2 className="font-medium">{title}</h2>
      <p className="mt-1 max-w-xl text-sm text-muted">{body}</p>
    </div>
  );
}

export function Panel({ title, children, action }: { title?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
      {title ? (
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-medium">{title}</h2>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}
