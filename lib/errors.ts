export class DataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DataError";
  }
}

export function isMissingSchema(error: { code?: string; message?: string }): boolean {
  const message = error.message ?? "";
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    error.code === "PGRST204" ||
    /relation .* does not exist/i.test(message) ||
    /could not find the table/i.test(message) ||
    /schema cache/i.test(message)
  );
}

export function friendlyDbError(message: string): string {
  const stopped = message.match(/stopped:\s*([^\n]+)/i);
  if (stopped?.[1]) return stopped[1].trim();
  if (/unique|duplicate key/i.test(message)) {
    return "An item with this name already exists.";
  }
  if (/Not authenticated|row-level security|permission denied|user_settings_user_id_fkey|auth\.users/i.test(message)) {
    return "Run supabase/migrations/20261126190000_local_access.sql again in the SQL Editor, then refresh.";
  }
  if (/Class not found/i.test(message)) return "That class is no longer available.";
  if (/Topic and class must belong/i.test(message)) return "That topic belongs to a different subject.";
  if (/Choose a recall rating/i.test(message)) return "Choose Difficult, Moderate, or Easy.";
  if (/Backup contains records/i.test(message)) return "This backup contains records from another account.";
  if (/not an IDO Study Hub/i.test(message)) return message;
  if (/MCQ must have/i.test(message)) return message;
  if (/Invalid importance/i.test(message) || /exactly four options/i.test(message)) return message;
  if (/service_role|eyJ|sb_secret|sb_publishable|postgres:\/\//i.test(message)) {
    return "The database rejected the request.";
  }
  return "The change could not be saved. Please try again.";
}

export function assertNoError(error: { message: string; code?: string } | null): void {
  if (!error) return;
  console.error(error.message);
  if (isMissingSchema(error)) {
    throw new DataError("The database tables are missing. Run the SQL setup from Settings.");
  }
  throw new DataError(friendlyDbError(error.message));
}

export function rethrowNextError(error: unknown): void {
  if (
    error instanceof Error &&
    "digest" in error &&
    typeof error.digest === "string" &&
    (error.digest.startsWith("NEXT_REDIRECT") || error.digest.startsWith("NEXT_HTTP_ERROR"))
  ) {
    throw error;
  }
}

export function actionError(error: unknown): string {
  rethrowNextError(error);
  if (error instanceof DataError) return error.message;
  console.error(error);
  return "The change could not be saved. Please try again.";
}
