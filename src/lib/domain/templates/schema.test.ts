import { describe, expect, it } from "vitest";

import { QuickTemplateSchema } from "./schema";

const template = {
  id: "11111111-1111-4111-8111-111111111111",
  label: " Coffee ",
  amount: null,
  envelopeId: "22222222-2222-4222-8222-222222222222",
  accountId: "33333333-3333-4333-8333-333333333333",
};

describe("QuickTemplateSchema", () => {
  it("allows an open amount and trims the label", () => {
    expect(QuickTemplateSchema.parse(template)).toMatchObject({ label: "Coffee", amount: null });
  });

  it.each([
    { amount: 0 },
    { amount: 1.5 },
    { label: "  " },
    { label: "x".repeat(31) },
    { accountId: "" },
  ])("rejects %o", (change) => {
    expect(QuickTemplateSchema.safeParse({ ...template, ...change }).success).toBe(false);
  });
});
