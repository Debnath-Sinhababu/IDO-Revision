"use server";

import { CLASS_STATUSES, type ClassStatus } from "@/lib/domain/constants";
import { isUuid } from "@/lib/domain/text";
import { refreshStudy } from "@/lib/data/refresh";
import { assertNoError } from "@/lib/errors";
import { checkedValues, field, optionalInt } from "@/lib/forms";
import { requireUser } from "@/lib/supabase/server";
import { failed, run, succeeded } from "@/lib/actions/run";
import type { ActionState } from "@/lib/actions/state";

export async function createSubject(_state: ActionState, formData: FormData): Promise<ActionState> {
  return run(async () => {
    const name = field(formData, "name");
    if (!name) return failed("Enter a subject name.");
    const { supabase, user } = await requireUser();
    const existing = await supabase.from("subjects").select("sort_order").order("sort_order", { ascending: false }).limit(1);
    assertNoError(existing.error);
    const sortOrder = (existing.data?.[0]?.sort_order ?? -1) + 1;
    const inserted = await supabase
      .from("subjects")
      .insert({ user_id: user.id, name, description: field(formData, "description"), sort_order: sortOrder })
      .select("id")
      .single();
    assertNoError(inserted.error);
    if (!inserted.data) return failed("The subject could not be added.");
    refreshStudy(inserted.data.id);
    return succeeded("Subject added.", `/subjects/${inserted.data.id}`);
  });
}

export async function updateSubject(_state: ActionState, formData: FormData): Promise<ActionState> {
  return run(async () => {
    const id = field(formData, "id");
    const name = field(formData, "name");
    if (!isUuid(id) || !name) return failed("Enter a subject name.");
    const { supabase } = await requireUser();
    const updated = await supabase.from("subjects").update({ name, description: field(formData, "description") }).eq("id", id);
    assertNoError(updated.error);
    refreshStudy(id);
    return succeeded("Subject saved.");
  });
}

export async function archiveSubject(formData: FormData) {
  const id = field(formData, "id");
  const archived = field(formData, "archived") === "true";
  if (!isUuid(id)) return;
  const { supabase } = await requireUser();
  const updated = await supabase.from("subjects").update({ archived_at: archived ? null : new Date().toISOString() }).eq("id", id);
  assertNoError(updated.error);
  refreshStudy(id);
}

export async function deleteSubject(formData: FormData) {
  const id = field(formData, "id");
  if (!isUuid(id)) return;
  const { supabase } = await requireUser();
  const deleted = await supabase.from("subjects").delete().eq("id", id);
  assertNoError(deleted.error);
  refreshStudy();
}

export async function moveSubject(formData: FormData) {
  const id = field(formData, "id");
  const direction = field(formData, "direction");
  if (!isUuid(id)) return;
  const { supabase } = await requireUser();
  const listed = await supabase.from("subjects").select("id, sort_order").is("archived_at", null).order("sort_order");
  assertNoError(listed.error);
  const rows = listed.data ?? [];
  const index = rows.findIndex((row) => row.id === id);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= rows.length) return;
  const next = [...rows];
  const [item] = next.splice(index, 1);
  if (!item) return;
  next.splice(target, 0, item);
  await Promise.all(next.map((row, order) => supabase.from("subjects").update({ sort_order: order }).eq("id", row.id)));
  refreshStudy();
}

export async function createTopic(_state: ActionState, formData: FormData): Promise<ActionState> {
  return run(async () => {
    const subjectId = field(formData, "subjectId");
    const name = field(formData, "name");
    if (!isUuid(subjectId) || !name) return failed("Enter a topic name.");
    const { supabase, user } = await requireUser();
    const existing = await supabase.from("topics").select("sort_order").eq("subject_id", subjectId).order("sort_order", { ascending: false }).limit(1);
    assertNoError(existing.error);
    const inserted = await supabase.from("topics").insert({
      user_id: user.id,
      subject_id: subjectId,
      name,
      description: field(formData, "description"),
      sort_order: (existing.data?.[0]?.sort_order ?? -1) + 1,
    });
    assertNoError(inserted.error);
    refreshStudy(subjectId);
    return succeeded("Topic added.");
  });
}

export async function updateTopic(formData: FormData) {
  const id = field(formData, "id");
  const subjectId = field(formData, "subjectId");
  const name = field(formData, "name");
  if (!isUuid(id) || !isUuid(subjectId) || !name) return;
  const { supabase } = await requireUser();
  const updated = await supabase.from("topics").update({ name, description: field(formData, "description") }).eq("id", id);
  assertNoError(updated.error);
  refreshStudy(subjectId);
}

export async function archiveTopic(formData: FormData) {
  const id = field(formData, "id");
  const subjectId = field(formData, "subjectId");
  const restore = field(formData, "restore") === "true";
  if (!isUuid(id)) return;
  const { supabase } = await requireUser();
  const updated = await supabase.from("topics").update({ archived_at: restore ? null : new Date().toISOString() }).eq("id", id);
  assertNoError(updated.error);
  refreshStudy(subjectId);
}

export async function deleteTopic(formData: FormData) {
  const id = field(formData, "id");
  const subjectId = field(formData, "subjectId");
  if (!isUuid(id)) return;
  const { supabase } = await requireUser();
  const deleted = await supabase.from("topics").delete().eq("id", id);
  assertNoError(deleted.error);
  refreshStudy(subjectId);
}

export async function createClass(_state: ActionState, formData: FormData): Promise<ActionState> {
  return run(async () => {
    const subjectId = field(formData, "subjectId");
    const title = field(formData, "title");
    if (!isUuid(subjectId) || !title) return failed("Enter a class title.");
    const classNumber = optionalInt(formData, "classNumber");
    if (field(formData, "classNumber") && classNumber == null) return failed("Class number must be a whole number.");
    const minutes = optionalInt(formData, "estimatedMinutes");
    const { supabase, user } = await requireUser();
    const existing = await supabase.from("classes").select("sort_order").eq("subject_id", subjectId).order("sort_order", { ascending: false }).limit(1);
    assertNoError(existing.error);
    const inserted = await supabase
      .from("classes")
      .insert({
        user_id: user.id,
        subject_id: subjectId,
        title,
        class_number: classNumber,
        description: field(formData, "description"),
        estimated_minutes: minutes,
        sort_order: (existing.data?.[0]?.sort_order ?? -1) + 1,
      })
      .select("id")
      .single();
    assertNoError(inserted.error);
    if (!inserted.data) return failed("The class could not be added.");
    refreshStudy(subjectId, inserted.data.id);
    return succeeded("Class added.", `/subjects/${subjectId}/classes/${inserted.data.id}`);
  });
}

export async function updateClass(_state: ActionState, formData: FormData): Promise<ActionState> {
  return run(async () => {
    const id = field(formData, "id");
    const subjectId = field(formData, "subjectId");
    const title = field(formData, "title");
    const status = field(formData, "status");
    if (!isUuid(id) || !isUuid(subjectId) || !title) return failed("Enter a class title.");
    if (!CLASS_STATUSES.includes(status as ClassStatus)) return failed("Choose a class status.");
    const classNumber = optionalInt(formData, "classNumber");
    if (field(formData, "classNumber") && classNumber == null) return failed("Class number must be a whole number.");
    const { supabase, user } = await requireUser();
    const updated = await supabase
      .from("classes")
      .update({
        title,
        class_number: classNumber,
        description: field(formData, "description"),
        estimated_minutes: optionalInt(formData, "estimatedMinutes"),
        status,
      })
      .eq("id", id);
    assertNoError(updated.error);
    const topicIds = checkedValues(formData, "topicId").filter(isUuid);
    const newTopic = field(formData, "newTopic");
    const cleared = await supabase.from("class_topics").delete().eq("class_id", id);
    assertNoError(cleared.error);
    if (topicIds.length > 0) {
      const linked = await supabase.from("class_topics").insert(
        topicIds.map((topicId) => ({ class_id: id, topic_id: topicId, user_id: user.id })),
      );
      assertNoError(linked.error);
    }
    if (newTopic) {
      const created = await supabase.rpc("ensure_topic", { p_subject_id: subjectId, p_class_id: id, p_name: newTopic });
      assertNoError(created.error);
    }
    refreshStudy(subjectId, id);
    return succeeded("Class saved.");
  });
}

export async function moveClass(formData: FormData) {
  const id = field(formData, "id");
  const subjectId = field(formData, "subjectId");
  const direction = field(formData, "direction");
  if (!isUuid(id) || !isUuid(subjectId)) return;
  const { supabase } = await requireUser();
  const listed = await supabase.from("classes").select("id").eq("subject_id", subjectId).is("archived_at", null).order("sort_order");
  assertNoError(listed.error);
  const rows = listed.data ?? [];
  const index = rows.findIndex((row) => row.id === id);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= rows.length) return;
  const next = [...rows];
  const [item] = next.splice(index, 1);
  if (!item) return;
  next.splice(target, 0, item);
  await Promise.all(next.map((row, order) => supabase.from("classes").update({ sort_order: order }).eq("id", row.id)));
  refreshStudy(subjectId);
}

export async function archiveClass(formData: FormData) {
  const id = field(formData, "id");
  const subjectId = field(formData, "subjectId");
  const restore = field(formData, "restore") === "true";
  if (!isUuid(id)) return;
  const { supabase } = await requireUser();
  const updated = await supabase.from("classes").update({ archived_at: restore ? null : new Date().toISOString() }).eq("id", id);
  assertNoError(updated.error);
  refreshStudy(subjectId, id);
}

export async function deleteClass(formData: FormData) {
  const id = field(formData, "id");
  const subjectId = field(formData, "subjectId");
  if (!isUuid(id)) return;
  const { supabase } = await requireUser();
  const deleted = await supabase.from("classes").delete().eq("id", id);
  assertNoError(deleted.error);
  refreshStudy(subjectId);
}
