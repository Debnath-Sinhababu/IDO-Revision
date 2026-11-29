import type { ImportIssue } from "@/lib/validation/study-pack";

export type ImportPreview = {
  ok: boolean;
  errors: ImportIssue[];
  warnings: string[];
  normalizations: string[];
  subjectName: string | null;
  classTitle: string | null;
  classNumber: number | null;
  targetSubjectName: string;
  targetClassTitle: string;
  factCount: number;
  trickCount: number;
  mcqCount: number;
  topicCount: number;
  notesPreview: string;
  canReplace: boolean;
  subjects: { id: string; name: string }[];
};

export type ImportTarget =
  | { kind: "class"; classId: string }
  | { kind: "new-class"; subjectId: string; title: string; classNumber: number | null }
  | { kind: "new-subject"; subjectName: string; title: string; classNumber: number | null };
