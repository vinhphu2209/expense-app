import { describe, expect, it } from "vitest";

import type { Envelope } from "../envelopes";
import { toVnd } from "../money";
import {
  CoverEnvelopeSchema,
  listCovers,
  listShortItems,
  listSources,
  monthsToRefill,
  mostFrom,
  UndoCoverSchema,
} from ".";

const id = (n: number) => `11111111-1111-4111-8111-11111111111${n}`;

function envelope(n: number, isFund: boolean, isArchived = false): Envelope {
  return {
    id: id(n),
    groupId: id(9),
    groupName: "G",
    name: `E${n}`,
    isFund,
    targetAmount: null,
    pourPct: 0,
    icon: null,
    isArchived,
  };
}
const line = (n: number, available: number, assigned = 0, pct = 0) => ({
  envelopeId: id(n),
  pct,
  assigned: toVnd(assigned),
  isOverride: false,
  spent: toVnd(0),
  moved: toVnd(0),
  available: toVnd(available),
});

describe("items below zero", () => {
  const envelopes = [
    envelope(1, true),
    envelope(2, false),
    envelope(3, true),
    envelope(4, true, true),
  ];

  it("lists them in display order, archived ones included", () => {
    const items = listShortItems(
      [line(4, -5), line(2, -300_000), line(1, -10), line(3, 0)],
      envelopes,
    );
    expect(items.map((item) => [item.envelope.name, item.short])).toEqual([
      ["E1", 10],
      ["E2", 300_000],
      ["E4", 5],
    ]);
  });

  it("counts the months a fund needs from next month's contribution", () => {
    const item = { envelope: envelope(1, true), short: toVnd(1_000_001) };
    const income = toVnd(10_000_000);
    const thisMonth = { income, lines: [line(1, -1_000_001, 900_000, 5)] };
    expect(monthsToRefill(item, thisMonth, null)).toBe(3);
    expect(monthsToRefill(item, thisMonth, { lines: [line(1, 0, 1_000_000)] })).toBe(2);
    // An override of this month is not copied to the next one.
    expect(monthsToRefill(item, { income, lines: [line(1, 0, 900_000)] }, null)).toBeNull();
  });

  it("offers regular leftovers before funds, and nothing that is empty or archived", () => {
    const available = new Map([10, 0, 0, 30].map((amount, i) => [id(i + 1), toVnd(amount)]));
    const lines = [line(1, 500), line(2, 20), line(3, 40), line(4, 30)];
    const sources = listSources(lines, envelopes, available);
    expect(sources.map((s) => [s.envelope.name, s.available])).toEqual([
      ["E2", 20],
      ["E1", 10],
    ]);
  });

  it("fills only what is still missing", () => {
    expect(mostFrom(toVnd(500), toVnd(300), toVnd(100))).toBe(200);
    expect(mostFrom(toVnd(150), toVnd(300), toVnd(100))).toBe(150);
    expect(mostFrom(toVnd(150), toVnd(300), toVnd(400))).toBe(0);
  });
});

describe("covers of a month", () => {
  const move = (from: number, to: number, amount: number) => ({
    fromId: id(from),
    toId: id(to),
    amount: toVnd(amount),
  });

  it("adds up a pair, subtracts undone moves and drops empty pairs", () => {
    expect(
      listCovers([move(1, 2, 100), move(1, 2, 50), move(2, 1, 30), move(3, 2, 70), move(2, 3, 70)]),
    ).toEqual([move(1, 2, 120)]);
    expect(listCovers([move(1, 2, 10), move(2, 1, 40)])).toEqual([move(2, 1, 30)]);
  });
});

describe("CoverEnvelopeSchema", () => {
  const parse = (sources: { envelopeId: string; amount: number }[]) =>
    CoverEnvelopeSchema.safeParse({ month: "2026-12-01", envelopeId: id(1), short: 100, sources })
      .success;

  it("accepts sources up to the shortfall only", () => {
    expect(
      parse([
        { envelopeId: id(2), amount: 60 },
        { envelopeId: id(3), amount: 40 },
      ]),
    ).toBe(true);
    expect(parse([{ envelopeId: id(2), amount: 101 }])).toBe(false);
    expect(parse([])).toBe(false);
  });

  it("rejects the envelope itself and a source used twice", () => {
    expect(parse([{ envelopeId: id(1), amount: 1 }])).toBe(false);
    expect(
      parse([
        { envelopeId: id(2), amount: 1 },
        { envelopeId: id(2), amount: 1 },
      ]),
    ).toBe(false);
  });
});

describe("UndoCoverSchema", () => {
  it("needs a positive amount", () => {
    const undo = { month: "2026-12-01", fromId: id(1), toId: id(2) };
    expect(UndoCoverSchema.safeParse({ ...undo, amount: 1 }).success).toBe(true);
    expect(UndoCoverSchema.safeParse({ ...undo, amount: 0 }).success).toBe(false);
  });
});
