import "server-only";
import { revalidatePath } from "next/cache";

export function refreshStudy(subjectId?: string, classId?: string) {
  revalidatePath("/dashboard");
  revalidatePath("/subjects");
  revalidatePath("/revision");
  revalidatePath("/fact-bank");
  revalidatePath("/memory-tricks");
  revalidatePath("/mcq");
  revalidatePath("/sources");
  revalidatePath("/settings");
  if (subjectId) revalidatePath(`/subjects/${subjectId}`);
  if (subjectId && classId) revalidatePath(`/subjects/${subjectId}/classes/${classId}`);
}
