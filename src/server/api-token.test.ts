import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { clientIdToUuid, hashApiToken, newApiToken } from "./api-token";

vi.mock("server-only", () => ({}));

describe("API tokens", () => {
  it("makes a different token every time", () => {
    expect(newApiToken()).toMatch(/^chitieu_[\w-]{43}$/);
    expect(newApiToken()).not.toBe(newApiToken());
  });

  it("hashes like sha256 in Postgres", () => {
    expect(hashApiToken("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});

describe("clientIdToUuid", () => {
  it("gives the same valid UUID for the same text only", () => {
    const id = clientIdToUuid("2026-12-10 12:00:00");
    expect(z.uuid().safeParse(id).success).toBe(true);
    expect(clientIdToUuid("2026-12-10 12:00:00")).toBe(id);
    expect(clientIdToUuid("2026-12-10 12:00:01")).not.toBe(id);
  });
});
