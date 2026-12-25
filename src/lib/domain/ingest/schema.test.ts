import { describe, expect, it } from "vitest";

import { IngestExpenseSchema } from "./schema";

const parse = (input: object) => IngestExpenseSchema.safeParse({ clientId: "1", ...input });

describe("IngestExpenseSchema", () => {
  it.each([
    ["45k", 45_000],
    ["45.000", 45_000],
    [45_000, 45_000],
    ["1tr2", 1_200_000],
  ])("reads the amount %s", (amount, expected) => {
    expect(parse({ amount }).data?.amount).toBe(expected);
  });

  it.each(["", "abc", 0, -45_000, 45.5, "45", 999])("refuses the amount %s", (amount) => {
    expect(parse({ amount }).success).toBe(false);
  });

  it("takes empty texts as missing", () => {
    const { data } = parse({ amount: "45k", envelope: " ", account: "", note: "", occurredAt: "" });
    expect(data).toEqual({
      clientId: "1",
      amount: 45_000,
      envelope: null,
      account: null,
      note: null,
      occurredAt: null,
    });
    expect(parse({ amount: "45k" }).data).toEqual(data);
  });

  it("reads names in either Unicode form", () => {
    const name = "Ăn uống";
    expect(parse({ amount: "45k", envelope: name.normalize("NFD") }).data?.envelope).toBe(name);
  });

  it("needs a client id and a time with an offset", () => {
    expect(parse({ amount: "45k", clientId: " " }).success).toBe(false);
    expect(parse({ amount: "45k", occurredAt: "2026-12-10T12:00:00" }).success).toBe(false);
    expect(parse({ amount: "45k", occurredAt: "0001-12-10T12:00:00Z" }).success).toBe(false);
    expect(parse({ amount: "45k", occurredAt: "2026-12-10T12:00:00+07:00" }).success).toBe(true);
  });
});
