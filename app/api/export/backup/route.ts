import { exportBackup } from "@/lib/data/backup";
import { downloadResponse } from "@/lib/http";

export async function GET() {
  const backup = await exportBackup();
  const stamp = new Date().toISOString().slice(0, 10);
  return downloadResponse(`ido-study-hub-backup-${stamp}.json`, JSON.stringify(backup, null, 2), "application/json; charset=utf-8");
}
