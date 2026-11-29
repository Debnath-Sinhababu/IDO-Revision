import type { RecallRating } from "@/lib/domain/constants";
import type { ScheduleConfig } from "@/lib/domain/defaults";

export type IntervalDecision = {
  days: number;
  explanation: string;
};

/**
 * Deterministic next-gap rules. Day 0 is the study session that produced this rating.
 *
 * 1. Use difficultDays when recall is difficult, recent accuracy is under
 *    lowAccuracyPercent, or repeatedly missed questions reach the threshold.
 *    These cases never receive a longer gap.
 * 2. Otherwise a moderate rating uses moderateDays.
 * 3. An easy rating walks easyGrowth: the first easy recall uses the first
 *    step, the next easy recall the second step, then stays on the last step.
 *    Accuracy below highAccuracyPercent caps the gap at the first easy step.
 */
export function nextIntervalDays(input: {
  recall: RecallRating;
  consecutiveEasy: number;
  recentAccuracy: number | null;
  repeatedMisses: number;
  config: ScheduleConfig;
}): IntervalDecision {
  const { recall, config } = input;
  const low = config.lowAccuracyPercent / 100;
  const high = config.highAccuracyPercent / 100;
  const weakAccuracy = input.recentAccuracy !== null && input.recentAccuracy < low;
  const repeated = input.repeatedMisses >= config.repeatedMissThreshold;
  const difficult = recall === "difficult";

  if (difficult || weakAccuracy || repeated) {
    const because = [
      difficult ? "recall was difficult" : null,
      weakAccuracy ? `recent quiz accuracy is under ${config.lowAccuracyPercent}%` : null,
      repeated
        ? `at least ${config.repeatedMissThreshold} questions were missed more than once`
        : null,
    ].filter((item): item is string => Boolean(item));
    return {
      days: config.difficultDays,
      explanation: `Next review in ${dayLabel(config.difficultDays)} because ${joinReasons(because)}.`,
    };
  }

  if (recall === "moderate") {
    return {
      days: config.moderateDays,
      explanation: `Next review in ${dayLabel(config.moderateDays)} because recall was moderate.`,
    };
  }

  const capped = input.recentAccuracy !== null && input.recentAccuracy < high;
  if (capped) {
    const days = config.easyGrowth[0] ?? config.moderateDays;
    return {
      days,
      explanation: `Next review in ${dayLabel(days)}. Recall was easy, and the gap stays at the first easy step until recent accuracy reaches ${config.highAccuracyPercent}%.`,
    };
  }

  const steps = config.easyGrowth.length > 0 ? config.easyGrowth : [config.moderateDays];
  const index = Math.min(Math.max(input.consecutiveEasy, 1), steps.length) - 1;
  const days = steps[index] ?? steps[0] ?? config.moderateDays;
  return {
    days,
    explanation: `Next review in ${dayLabel(days)} because recall was easy (${Math.max(input.consecutiveEasy, 1)} in a row).`,
  };
}

export function consecutiveEasyCount(historyNewestFirst: RecallRating[], current: RecallRating): number {
  if (current !== "easy") return 0;
  let count = 1;
  for (const rating of historyNewestFirst) {
    if (rating !== "easy") break;
    count += 1;
  }
  return count;
}

export function explainSchedule(config: ScheduleConfig): string[] {
  const growth = config.easyGrowth.join(", ");
  return [
    `Day 0 is the study session. A difficult recall is due again in ${config.difficultDays} day, a moderate recall in ${config.moderateDays} days, and an easy recall in ${config.easyGrowth[0] ?? config.moderateDays} days.`,
    `Further easy recalls grow through ${growth} days, then stay at the last step.`,
    `A difficult rating, quiz accuracy under ${config.lowAccuracyPercent}%, or ${config.repeatedMissThreshold} or more repeatedly missed questions keeps the next gap at ${config.difficultDays} day.`,
    `Easy recalls stay at the first easy step until recent accuracy reaches ${config.highAccuracyPercent}%.`,
    "Changing these numbers affects the next rating. Dates already on the planner stay until you review that class.",
  ];
}

function dayLabel(days: number): string {
  return days === 1 ? "1 day" : `${days} days`;
}

function joinReasons(reasons: string[]): string {
  if (reasons.length <= 1) return reasons[0] ?? "the class needs a short gap";
  return `${reasons.slice(0, -1).join(", ")} and ${reasons[reasons.length - 1]}`;
}
