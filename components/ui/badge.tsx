import type { ClassStatus } from "@/lib/domain/constants";
import { CLASS_STATUS_LABELS } from "@/lib/domain/constants";

const tones: Record<string, string> = {
  not_started: "bg-paper text-muted",
  in_progress: "bg-accent-soft text-accent",
  study_pack_ready: "bg-warn-soft text-warn",
  completed: "bg-ok-soft text-ok",
  high: "bg-danger-soft text-danger",
  medium: "bg-warn-soft text-warn",
  low: "bg-paper text-muted",
  neutral: "bg-paper text-ink",
};

export function Badge({ tone = "neutral", children }: { tone?: string; children: React.ReactNode }) {
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${tones[tone] ?? tones.neutral}`}>{children}</span>;
}

export function StatusBadge({ status }: { status: ClassStatus }) {
  return <Badge tone={status}>{CLASS_STATUS_LABELS[status]}</Badge>;
}
