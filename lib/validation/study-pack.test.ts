import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_SUBJECTS } from "@/lib/domain/defaults";
import { parsePageRange } from "@/lib/domain/pages";
import { scoreQuiz } from "@/lib/quiz/score";
import { DEFAULT_EXAM_SCORING } from "@/lib/domain/defaults";
import { parseStudyPack } from "@/lib/validation/study-pack";

const sample = {
  schemaVersion: "1.0",
  subject: { name: "Environmental Issues, Energy & Renewable Energy" },
  class: { title: "Class 05", number: 5 },
  topics: [{ name: "Ecology" }],
  notes: {
    quickConceptNotes: "Format sample only. Not exam content.",
    oneMinuteRevision: "Sample revision line.",
  },
  facts: [
    {
      title: "Ecosystem term",
      value: "A. G. Tansley",
      category: "Person",
      year: 1935,
      topic: "Ecology",
      importance: "high",
      confidence: "normal",
      memoryTrick: "",
      source: { fileName: "environment.pdf", page: 4 },
    },
  ],
  memoryTricks: [
    {
      title: "Example mnemonic",
      trickType: "association",
      mnemonic: "Example text",
      explanation: "How the mnemonic maps to the facts",
      factTitles: ["Ecosystem term"],
      importance: "medium",
    },
  ],
  mcqs: [
    {
      question: "Sample question?",
      options: [
        { key: "A", text: "Option A" },
        { key: "B", text: "Option B" },
        { key: "C", text: "Option C" },
        { key: "D", text: "Option D" },
      ],
      correctOption: "B",
      explanation: "",
      difficulty: "medium",
      topic: "Ecology",
      source: { fileName: "environment.pdf", page: "4-6" },
    },
  ],
};

describe("study pack parser", () => {
  it("accepts the documented sample and normalises confidence", () => {
    const parsed = parseStudyPack(sample);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.pack.facts[0]?.confidence).toBe("moderate");
    expect(parsed.pack.facts[0]?.pageStart).toBe(4);
    expect(parsed.pack.mcqs[0]?.pageEnd).toBe(6);
    expect(parsed.pack.topics).toEqual(["Ecology"]);
    expect(parsed.normalizations.some((note) => note.includes("normal"))).toBe(true);
  });

  it("accepts snake_case aliases", () => {
    const parsed = parseStudyPack({
      schema_version: "1.0",
      facts: [{ title: "A river", value: "Hooghly", memory_trick: "H for Hooghly", importance: "low" }],
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.pack.facts[0]?.memoryTrick).toBe("H for Hooghly");
  });

  it("reports record-level MCQ errors and does not drop the rest silently", () => {
    const parsed = parseStudyPack({
      schemaVersion: "1.0",
      facts: [{ title: "Kept", value: "Yes" }],
      mcqs: [
        {
          question: "Broken?",
          options: [
            { key: "A", text: "Only one" },
            { key: "B", text: "Two" },
          ],
          correctOption: "A",
        },
      ],
    });
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.errors.some((error) => error.path.includes("mcqs[0]"))).toBe(true);
  });

  it("rejects an unknown schema version", () => {
    const parsed = parseStudyPack({ schemaVersion: "9.0", facts: [{ title: "X", value: "Y" }] });
    expect(parsed.ok).toBe(false);
  });
});

describe("pages, scoring, and seed list", () => {
  it("parses page ranges", () => {
    expect(parsePageRange("pp. 4-6").range).toEqual({ start: 4, end: 6 });
    expect(parsePageRange("6-4").error).toBeTruthy();
    expect(parsePageRange(3).range).toEqual({ start: 3, end: 3 });
  });

  it("scores practice and exam modes differently", () => {
    const answers = [
      { selected: "A" as const, correct: "A" as const },
      { selected: "B" as const, correct: "C" as const },
      { selected: null, correct: "D" as const },
    ];
    expect(scoreQuiz(answers, "practice", DEFAULT_EXAM_SCORING).score).toBe(1);
    expect(scoreQuiz(answers, "exam", DEFAULT_EXAM_SCORING).score).toBe(0.75);
  });

  it("keeps the SQL seed file aligned with the default subjects", () => {
    const sql = readFileSync(path.join(process.cwd(), "supabase/seed.sql"), "utf8");
    for (const subject of DEFAULT_SUBJECTS) {
      expect(sql).toContain(subject.name);
    }
  });
});
