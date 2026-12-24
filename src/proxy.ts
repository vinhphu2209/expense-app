import type { NextRequest, NextResponse } from "next/server";

import { updateSession } from "@/lib/supabase/proxy";

export function proxy(request: NextRequest): Promise<NextResponse> {
  return updateSession(request);
}

export const config = {
  // Everything except static files, icons and the web app manifest.
  matcher: ["/((?!_next/static|_next/image|icons/|favicon.ico|manifest.webmanifest).*)"],
};
