"use client";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="rounded-xl border border-line bg-card p-5">
      <h1 className="text-xl font-semibold">This page could not be loaded</h1>
      <p className="mt-2 text-sm text-muted">Check your connection and try again. Nothing on this screen includes secret keys.</p>
      <button className="mt-4 rounded-lg bg-accent px-3 py-2 text-sm text-white" type="button" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
