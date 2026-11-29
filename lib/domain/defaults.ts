/**
 * First-run subject list. The app inserts these once per account, then sets
 * user_settings.subjects_seeded. Deleting a subject does not bring it back.
 * Add further subjects in the app, or append to this list only if new
 * accounts should receive them too.
 *
 * Keep supabase/seed.sql in sync with these names.
 */
export const DEFAULT_SUBJECTS = [
  {
    name: "Industrial Safety, Security & Pollution Control",
    description: "",
  },
  {
    name: "Environmental Issues, Energy & Renewable Energy",
    description: "",
  },
  {
    name: "Industrial Scenario & Industrial Potential",
    description: "",
  },
] as const;

export type ScheduleConfig = {
  difficultDays: number;
  moderateDays: number;
  easyGrowth: number[];
  lowAccuracyPercent: number;
  highAccuracyPercent: number;
  repeatedMissThreshold: number;
};

export type ExamScoring = {
  correct: number;
  incorrect: number;
  unanswered: number;
};

export const DEFAULT_SCHEDULE: ScheduleConfig = {
  difficultDays: 1,
  moderateDays: 3,
  easyGrowth: [7, 15, 30],
  lowAccuracyPercent: 60,
  highAccuracyPercent: 85,
  repeatedMissThreshold: 2,
};

export const DEFAULT_EXAM_SCORING: ExamScoring = {
  correct: 1,
  incorrect: -0.25,
  unanswered: 0,
};
