import { assertNoError } from "@/lib/errors";
import { asRows } from "@/lib/data/rows";
import { requireUser } from "@/lib/supabase/server";
import { downloadResponse, toCsv } from "@/lib/http";

export async function GET() {
  const { supabase } = await requireUser();
  const result = await supabase
    .from("mcq_questions")
    .select("question, correct_option, explanation, difficulty, tags, classes(title), subjects(name), mcq_options(option_key, option_text)")
    .order("created_at", { ascending: false });
  assertNoError(result.error);
  const rows = [["subject", "class", "question", "A", "B", "C", "D", "correct", "explanation", "difficulty", "tags"]];
  for (const row of asRows<Record<string, unknown>>(result.data)) {
    const options = new Map(
      asRows<{ option_key: string; option_text: string }>(row.mcq_options).map((option) => [option.option_key, option.option_text]),
    );
    rows.push([
      nameOf(row.subjects),
      nameOf(row.classes, "title"),
      String(row.question ?? ""),
      options.get("A") ?? "",
      options.get("B") ?? "",
      options.get("C") ?? "",
      options.get("D") ?? "",
      String(row.correct_option ?? ""),
      String(row.explanation ?? ""),
      String(row.difficulty ?? ""),
      Array.isArray(row.tags) ? row.tags.join("; ") : "",
    ]);
  }
  return downloadResponse("mcqs.csv", toCsv(rows), "text/csv; charset=utf-8");
}

function nameOf(value: unknown, key = "name") {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== "object") return "";
  const record = row as Record<string, unknown>;
  return record[key] ? String(record[key]) : "";
}
