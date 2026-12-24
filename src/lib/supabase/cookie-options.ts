import type { CookieOptionsWithName } from "@supabase/ssr";

import { env } from "@/env";

/**
 * Session cookie settings. The installed PWA keeps its own cookies, so the session lasts as long as
 * the browser allows (400 days) and is refreshed on every visit. JavaScript never needs the
 * session: all data access goes through the server.
 */
export const sessionCookieOptions: CookieOptionsWithName = {
  httpOnly: true,
  secure: env.NEXT_PUBLIC_APP_ENV !== "development",
  sameSite: "lax",
  path: "/",
  maxAge: 60 * 60 * 24 * 400,
};
