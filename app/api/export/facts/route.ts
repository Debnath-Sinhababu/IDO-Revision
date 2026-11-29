import { assertNoError } from "@/lib/errors";
import { asRows } from "@/lib/data/rows";
import { requireUser } from "@/lib/supabase/server";
import { downloadResponse, toCsv } from "@/lib/http";

export async function GET() {
  const { supabase } = await requireUser();
  const result = await supabase
    .from("facts")
    .select("title, value, category, year, importance, confidence, source_file_name, page_start, page_end, classes(title), subjects(name), topics(name)")
    .order("updated_at", { ascending: false });
  assertNoError(result.error);
  const rows = [["subject", "class", "topic", "title", "value", "category", "year", "importance", "confidence", "source", "page start", "page end"]];
  for (const row of asRows<Record<string, unknown>>(result.data)) {
    rows.push([
      nameOf(row.subjects),
      nameOf(row.classes, "title"),
      nameOf(row.topics),
      String(row.title ?? ""),
      String(row.value ?? ""),
      String(row.category ?? ""),
      row.year == null ? "" : String(row.year),
      String(row.importance ?? ""),
      String(row.confidence ?? ""),
      String(row.source_file_name ?? ""),
      row.page_start == null ? "" : String(row.page_start),
      row.page_end == null ? "" : String(row.page_end),
    ]);
  }
  return downloadResponse("facts.csv", toCsv(rows), "text/csv; charset=utf-8");
}

function nameOf(value: unknown, key = "name") {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== "object") return "";
  const record = row as Record<string, unknown>;
  return record[key] ? String(record[key]) : "";
}
