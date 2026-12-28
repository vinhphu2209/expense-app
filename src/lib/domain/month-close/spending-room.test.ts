import { describe, expect, it } from "vitest";

import type { Envelope } from "../envelopes";
import { toVnd } from "../money";
import { type EnvelopeMonth, spendingRoom } from ".";

const id = (n: number) => `11111111-1111-4111-8111-11111111111${n}`;

function envelope(n: number, isFund = false): Envelope {
  return {
    id: id(n),
    groupId: id(9),
    groupName: "G",
    name: `E${n}`,
    isFund,
    targetAmount: null,
    pourPct: 0,
    icon: null,
    isArchived: false,
  };
}

function line(n: number, assigned: number, spent: number, moved = 0): EnvelopeMonth {
  return {
    envelopeId: id(n),
    pct: 0,
    assigned: toVnd(assigned),
    isOverride: false,
    spent: toVnd(spent),
    moved: toVnd(moved),
    available: toVnd(assigned + moved - spent),
  };
}

const ENVELOPES = [envelope(1), envelope(2), envelope(3, true)];

const room = (lines: EnvelopeMonth[], carriedIn = 0) =>
  spendingRoom({ lines, carriedIn: toVnd(carriedIn) }, ENVELOPES);

describe("spendingRoom", () => {
  it("offsets regular envelopes against each other and leaves the funds alone", () => {
    expect(
      room([line(1, 4_000_000, 4_500_000), line(2, 3_000_000, 500_000), line(3, 3_000_000, 0)]),
    ).toEqual({ kind: "left", left: 2_000_000, toFunds: 3_000_000 });
  });

  it("does not count spending from a fund", () => {
    expect(room([line(1, 4_000_000, 1_000_000), line(3, 3_000_000, 5_000_000)])).toEqual({
      kind: "left",
      left: 3_000_000,
      toFunds: 3_000_000,
    });
  });

  it("has nothing left when the regular budgets are used up exactly", () => {
    expect(room([line(1, 4_000_000, 4_000_000), line(3, 3_000_000, 0)])).toEqual({
      kind: "left",
      left: 0,
      toFunds: 3_000_000,
    });
  });

  it("says what is left for the funds when spending went into their part", () => {
    expect(room([line(1, 4_000_000, 5_000_000), line(3, 3_000_000, 0)])).toEqual({
      kind: "funds_short",
      over: 1_000_000,
      toFunds: 3_000_000,
      fundsLeft: 2_000_000,
    });
  });

  it("has nothing left for the funds when all of their part was spent", () => {
    expect(room([line(1, 4_000_000, 7_000_000), line(3, 3_000_000, 0)])).toEqual({
      kind: "over",
      over: 3_000_000,
      toFunds: 3_000_000,
      beyondFunds: 0,
    });
  });

  it("says how far spending went past the part of the funds", () => {
    expect(room([line(1, 4_000_000, 7_500_000), line(3, 3_000_000, 0)])).toEqual({
      kind: "over",
      over: 3_500_000,
      toFunds: 3_000_000,
      beyondFunds: 500_000,
    });
  });

  it("is over at once when the budget gives nothing to the funds", () => {
    expect(room([line(1, 4_000_000, 4_200_000)])).toEqual({
      kind: "over",
      over: 200_000,
      toFunds: 0,
      beyondFunds: 200_000,
    });
  });

  it("counts money moved by hand and overspending carried in, like the month close", () => {
    const covered = [line(1, 4_000_000, 5_000_000, 1_000_000), line(3, 3_000_000, 0, -1_000_000)];
    expect(room(covered)).toMatchObject({ kind: "left", left: 0 });
    expect(room(covered, 400_000)).toMatchObject({ kind: "funds_short", over: 400_000 });
  });
});
