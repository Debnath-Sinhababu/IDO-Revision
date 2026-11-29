"use client";

import { useActionState } from "react";
import { idleState, type ActionState } from "@/lib/actions/state";

export function ActionForm({
  action,
  children,
  className = "",
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  className?: string;
}) {
  const [state, formAction] = useActionState(action, idleState);
  return (
    <form action={formAction} className={className}>
      {state.message ? (
        <p className={`mb-3 text-sm ${state.status === "error" ? "text-danger" : "text-ok"}`} role="status">
          {state.message}{" "}
          {state.href && state.status === "success" ? (
            <a className="underline" href={state.href}>
              Open
            </a>
          ) : null}
        </p>
      ) : null}
      {children}
    </form>
  );
}
