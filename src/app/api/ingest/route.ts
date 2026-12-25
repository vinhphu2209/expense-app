import { createAnonClient } from "@/lib/supabase/anon";
import {
  getIngestOptions,
  type IngestAnswer,
  ingestExpense,
  readBearer,
} from "@/server/services/ingest";

// Documented in docs/architecture/api.md.

export async function GET(request: Request): Promise<Response> {
  const token = readBearer(request.headers.get("authorization"));
  return toResponse(await getIngestOptions(createAnonClient(), token));
}

export async function POST(request: Request): Promise<Response> {
  const token = readBearer(request.headers.get("authorization"));
  // A body that is not JSON fails the validation like any other wrong input.
  const body: unknown = await request.json().catch(() => null);
  return toResponse(await ingestExpense(createAnonClient(), token, body));
}

function toResponse({ status, body }: IngestAnswer): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
