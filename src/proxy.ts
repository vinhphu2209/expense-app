import type { NextRequest, NextResponse } from "next/server";

import { updateSession } from "@/lib/supabase/proxy";

export function proxy(request: NextRequest): Promise<NextResponse> {
  return updateSession(request);
}

export const config = {
  // Everything except static files, icons, the web app manifest, the files for offline use and the
  // API, which has its own tokens.
  matcher: [
    "/((?!api/|_next/static|_next/image|icons/|favicon.ico|manifest.webmanifest|sw.js|offline.html).*)",
  ],
};
