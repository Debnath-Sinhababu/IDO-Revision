import { getSubjectDetail } from "@/lib/data/subjects";
import { getWorkspace } from "@/lib/data/workspace";
import { SCHEMA_VERSION } from "@/lib/domain/constants";
import { fileSlug, isUuid } from "@/lib/domain/text";
import { workspaceToPack } from "@/lib/export/pack";
import { downloadResponse } from "@/lib/http";

export async function GET(_request: Request, context: { params: Promise<{ subjectId: string }> }) {
  const { subjectId } = await context.params;
  if (!isUuid(subjectId)) return new Response("Subject not found.", { status: 404 });
  const detail = await getSubjectDetail(subjectId, true);
  if (!detail) return new Response("Subject not found.", { status: 404 });
  const packs = [];
  for (const item of detail.classes) {
    const workspace = await getWorkspace(item.id);
    if (workspace) packs.push(workspaceToPack(workspace));
  }
  const body = {
    schemaVersion: SCHEMA_VERSION,
    exportType: "subject",
    subject: { name: detail.subject.name },
    packs,
  };
  return downloadResponse(`${fileSlug(detail.subject.name)}.subject.json`, JSON.stringify(body, null, 2), "application/json; charset=utf-8");
}
