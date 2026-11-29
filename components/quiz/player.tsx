"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveQuizProgress, submitQuiz } from "@/lib/actions/quiz";
import type { OptionKey } from "@/lib/domain/constants";
import { Button } from "@/components/ui/button";

export function QuizPlayer({
  sessionId,
  index,
  total,
  scoringLabel,
  question,
}: {
  sessionId: string;
  index: number;
  total: number;
  scoringLabel: string;
  question: { id: string; question: string; options: { key: OptionKey; text: string }[]; selected: OptionKey | null };
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<OptionKey | null>(question.selected);
  const [pending, startTransition] = useTransition();

  function choose(option: OptionKey) {
    setSelected(option);
    startTransition(async () => {
      await saveQuizProgress({ sessionId, questionId: question.id, option, index });
    });
  }

  function move(nextIndex: number) {
    startTransition(async () => {
      await saveQuizProgress({ sessionId, questionId: question.id, option: selected, index: nextIndex });
      router.refresh();
    });
  }

  function submit() {
    startTransition(async () => {
      await submitQuiz(sessionId, { questionId: question.id, option: selected });
      router.refresh();
    });
  }

  return (
    <div tabIndex={0} aria-label="Quiz" className="outline-none" onKeyDown={(event) => {
      const key = event.key.toUpperCase();
      if (key === "A" || key === "B" || key === "C" || key === "D") choose(key);
    }}>
      <p className="text-sm text-muted">Question {index + 1} of {total} · {scoringLabel}. The answer stays hidden until you submit.</p>
      <h1 className="mt-3 text-xl font-semibold" dir="auto">{question.question}</h1>
      <div className="mt-4 space-y-2">
        {question.options.map((option) => (
          <button
            key={option.key}
            type="button"
            className={`block w-full rounded-lg border px-3 py-3 text-left text-sm ${selected === option.key ? "border-accent bg-accent-soft" : "border-line bg-card"}`}
            onClick={() => choose(option.key)}
          >
            <span className="font-medium">{option.key}.</span> {option.text}
          </button>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" variant="secondary" disabled={pending || index === 0} onClick={() => move(index - 1)}>Back</Button>
        {index < total - 1 ? (
          <Button type="button" variant="secondary" disabled={pending} onClick={() => move(index + 1)}>Next</Button>
        ) : null}
        <Button type="button" disabled={pending} onClick={submit}>{pending ? "Submitting…" : "Submit quiz"}</Button>
      </div>
    </div>
  );
}
