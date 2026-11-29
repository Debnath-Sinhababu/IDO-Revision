export type ActionState = {
  status: "idle" | "success" | "error";
  message: string;
  href?: string;
};

export const idleState: ActionState = { status: "idle", message: "" };
