import { NextResponse } from "next/server";
import { searchLibrary } from "@/lib/data/search";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q") ?? "";
  const hits = await searchLibrary(query);
  return NextResponse.json({ hits });
}
