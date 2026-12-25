import { createHash, randomBytes } from "node:crypto";

import "server-only";

/** 256 random bits: guessing one is not possible, so a fast hash is enough (ADR-0023). */
export function newApiToken(): string {
  return `chitieu_${randomBytes(32).toString("base64url")}`;
}

/** Must give the same hash as `fn_token_user` in the database. */
export function hashApiToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** The same text always gives the same UUID (version 8), for the idempotency key. */
export function clientIdToUuid(clientId: string): string {
  const bytes = createHash("sha256").update(`ingest:${clientId}`, "utf8").digest().subarray(0, 16);
  bytes.writeUInt8((bytes.readUInt8(6) & 0x0f) | 0x80, 6);
  bytes.writeUInt8((bytes.readUInt8(8) & 0x3f) | 0x80, 8);
  return bytes.toString("hex").replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}
