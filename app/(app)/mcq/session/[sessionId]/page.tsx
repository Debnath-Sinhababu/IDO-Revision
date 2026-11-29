import Link from "next/link";
import { notFound } from "next/navigation";
import { getQuizView } from "@/lib/data/quiz";
import { QUIZ_MODE_LABELS } from "@/lib/domain/constants";
import { formatPercent, formatScore, isUuid } from "@/lib/domain/text";
import { QuizPlayer } from "@/components/quiz/player";

export const metadata = { title: "Quiz" };

export default async function QuizSessionPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  if (!isUuid(sessionId)) notFound();
  const view = await getQuizView(sessionId);
  if (!view) notFound();

  if (view.kind === "empty") {
    return (
      <div>
        <h1 className="text-2xl font-semibold">No questions in this quiz</h1>
        <p className="mt-2 text-sm text-muted">Add MCQs to a class, then start again.</p>
        <Link className="mt-4 inline-block text-sm underline" href="/mcq">Back to practice</Link>
      </div>
    );
  }

  if (view.kind === "review") {
    const answered = view.session.correct + view.session.incorrect;
    const accuracy = answered === 0 ? null : view.session.correct / answered;
    return (
      <div>
        <h1 className="text-2xl font-semibold">Quiz review</h1>
        <p className="mt-1 text-sm text-muted">{QUIZ_MODE_LABELS[view.session.mode]} · {view.session.scoringMode === "exam" ? "Exam simulation" : "Practice"}</p>
        <p className="mt-3 text-lg">{view.session.scoringMode === "exam" ? `Score ${formatScore(view.session.score)}` : `${view.session.correct} correct`}</p>
        <p className="text-sm text-muted">{view.session.correct} correct · {view.session.incorrect} incorrect · {view.session.unanswered} unanswered · accuracy {formatPercent(accuracy)}</p>
        <ol className="mt-6 space-y-4">
          {view.questions.map((question, index) => (
            <li key={question.id} className="rounded-xl border border-line bg-card p-4">
              <p className="text-xs text-muted">Question {index + 1}{question.subjectName ? ` · ${question.subjectName}` : ""}{question.classTitle ? ` · ${question.classTitle}` : ""}</p>
              <p className="mt-1 font-medium" dir="auto">{question.question}</p>
              <ul className="mt-2 text-sm">
                {question.options.map((option) => {
                  const chosen = option.key === question.selected;
                  const correct = option.key === question.correctOption;
                  return (
                    <li key={option.key} className={correct ? "text-ok" : chosen ? "text-danger" : ""}>
                      {option.key}. {option.text}
                      {correct ? " · correct" : ""}
                      {chosen && !correct ? " · your answer" : ""}
                      {chosen && correct ? " · your answer" : ""}
                    </li>
                  );
                })}
              </ul>
              {question.selected == null ? <p className="mt-2 text-sm text-muted">Unanswered.</p> : null}
              {question.explanation ? <p className="mt-2 text-sm" dir="auto">{question.explanation}</p> : null}
            </li>
          ))}
        </ol>
        <Link className="mt-6 inline-block text-sm underline" href="/mcq">Practice again</Link>
      </div>
    );
  }

  const index = Math.min(Math.max(view.session.index, 0), view.questions.length - 1);
  const question = view.questions[index];
  if (!question) notFound();
  return (
    <QuizPlayer
      sessionId={view.session.id}
      index={index}
      total={view.session.total}
      scoringLabel={view.session.scoringMode === "exam" ? "Exam simulation" : "Practice, no negative marks"}
      question={question}
    />
  );
}
