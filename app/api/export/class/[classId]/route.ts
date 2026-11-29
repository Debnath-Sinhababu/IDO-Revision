import { getWorkspace } from "@/lib/data/workspace";
import { fileSlug, isUuid } from "@/lib/domain/text";
import { workspaceToPack } from "@/lib/export/pack";
import { downloadResponse } from "@/lib/http";

export async function GET(_request: Request, context: { params: Promise<{ classId: string }> }) {
  const { classId } = await context.params;
  if (!isUuid(classId)) return new Response("Class not found.", { status: 404 });
  const workspace = await getWorkspace(classId);
  if (!workspace) return new Response("Class not found.", { status: 404 });
  const pack = workspaceToPack(workspace);
  const filename = `${fileSlug(workspace.classItem.title)}.study-pack.json`;
  return downloadResponse(filename, JSON.stringify(pack, null, 2), "application/json; charset=utf-8");
}
