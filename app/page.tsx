import { redirect } from "next/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

export default function HomePage() {
  if (!getSupabaseEnv()) redirect("/setup");
  redirect("/dashboard");
}
