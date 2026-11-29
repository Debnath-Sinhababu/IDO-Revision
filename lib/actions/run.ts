import "server-only";
import { actionError } from "@/lib/errors";
import type { ActionState } from "@/lib/actions/state";

export async function run(work: () => Promise<ActionState>): Promise<ActionState> {
  try {
    return await work();
  } catch (error) {
    return { status: "error", message: actionError(error) };
  }
}

export function failed(message: string): ActionState {
  return { status: "error", message };
}

export function succeeded(message: string, href?: string): ActionState {
  return { status: "success", message, href };
}
