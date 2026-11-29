import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "@/lib/supabase/env";

export function updateSession(request: NextRequest) {
  if (getSupabaseEnv()) return NextResponse.next();
  if (request.nextUrl.pathname.startsWith("/setup")) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = "/setup";
  return NextResponse.redirect(url);
}
