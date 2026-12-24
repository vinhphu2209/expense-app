// Stops a release when Vercel and the migrations point at different Supabase projects.
// Usage: SUPABASE_DB_URL=... node scripts/check-production-target.mjs <env-file from `vercel pull`>
// Prints no values: the logs are public.
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const appEnv = parseEnv(readFileSync(process.argv[2], "utf8"));

function fail(message) {
  console.error(`::error::${message}`);
  process.exit(1);
}

/** Session pooler logins are `<role>.<project-ref>`. */
function databaseRef() {
  try {
    return decodeURIComponent(new URL(process.env.SUPABASE_DB_URL ?? "").username).split(".")[1];
  } catch {
    return undefined;
  }
}

/** API URLs are `https://<project-ref>.supabase.co`. */
function appRef() {
  try {
    return new URL(appEnv.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname.match(
      /^([a-z0-9]+)\.supabase\.co$/,
    )?.[1];
  } catch {
    return undefined;
  }
}

if (appEnv.NEXT_PUBLIC_APP_ENV !== "production")
  fail("NEXT_PUBLIC_APP_ENV on Vercel Production is not `production`");
if (!databaseRef()) fail("SUPABASE_DB_URL is missing or is not a session pooler connection string");
if (!appRef())
  fail("NEXT_PUBLIC_SUPABASE_URL on Vercel Production is missing or is not a Supabase URL");
if (databaseRef() !== appRef())
  fail("Vercel Production and SUPABASE_DB_URL point at different Supabase projects");

console.log("Vercel Production and the migrations use the same Supabase project.");
