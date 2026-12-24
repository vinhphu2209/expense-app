import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

import { env } from "@/env";
import type { Database } from "@/lib/db.types";

import { sessionCookieOptions } from "./cookie-options";

const LOGIN_PATH = "/login";

/**
 * Refreshes the session cookie and sends visitors without a session to the login page. This is only
 * a convenience: queries and actions check the session again, and row level security protects data.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });
  const supabase = createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookieOptions: sessionCookieOptions,
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
          for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const isSignedIn = data !== null;
  const isLogin = request.nextUrl.pathname === LOGIN_PATH;
  // Server actions are POST requests; they answer "unauthenticated" themselves.
  const isNavigation = request.method === "GET" || request.method === "HEAD";
  if (!isNavigation || isSignedIn !== isLogin) return response;

  const url = request.nextUrl.clone();
  url.pathname = isSignedIn ? "/" : LOGIN_PATH;
  url.search = "";
  const redirect = NextResponse.redirect(url);
  for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
  return redirect;
}
