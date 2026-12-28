import { describe, expect, it } from "vitest";

import type { Envelope } from "../envelopes";
import { toVnd } from "../money";
import {
  type EnvelopeMonth,
  type EnvelopeTransfer,
  monthNet,
  spendingRoom,
  toRegularResult,
} from ".";

const id = (n: number) => `11111111-1111-4111-8111-11111111111${n}`;

function envelope(n: number, isFund = false, isArchived = false): Envelope {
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

function line(n: number, assigned: number, spent: number, moved = 0): EnvelopeMonth {
  return {
    envelopeId: id(n),
    pct: 0,
    assigned: toVnd(assigned),
    isOverride: false,
    spent: toVnd(spent),
    moved: toVnd(moved),
    available: toVnd(assigned + moved - spent),
    planned: toVnd(0),
  };
}

const ENVELOPES = [
  envelope(1),
  envelope(2),
  envelope(3, true),
  envelope(4, true),
  envelope(5, false, true),
  envelope(6, true, true),
];

const transfer = (from: number, to: number, amount: number): EnvelopeTransfer => ({
  fromId: id(from),
  toId: id(to),
  amount: toVnd(amount),
});

const room = (lines: EnvelopeMonth[], transfers: EnvelopeTransfer[] = [], carriedIn = 0) =>
  spendingRoom({ lines, carriedIn: toVnd(carriedIn) }, ENVELOPES, transfers);

describe("spendingRoom", () => {
  it("offsets regular envelopes against each other and leaves the funds alone", () => {
    expect(
      room([line(1, 4_000_000, 4_500_000), line(2, 3_000_000, 500_000), line(3, 3_000_000, 0)]),
    ).toEqual({ kind: "left", left: 2_000_000, toFunds: 3_000_000, givenByFunds: 0 });
  });

  it("does not count spending from a fund", () => {
    expect(room([line(1, 4_000_000, 1_000_000), line(3, 3_000_000, 5_000_000)])).toEqual({
      kind: "left",
      left: 3_000_000,
      toFunds: 3_000_000,
      givenByFunds: 0,
    });
  });

  it("has nothing left when the regular budgets are used up exactly", () => {
    expect(room([line(1, 4_000_000, 4_000_000), line(3, 3_000_000, 0)])).toEqual({
      kind: "left",
      left: 0,
      toFunds: 3_000_000,
      givenByFunds: 0,
    });
  });

  it("says what is left for the funds when spending went into their part", () => {
    expect(room([line(1, 4_000_000, 5_000_000), line(3, 3_000_000, 0)])).toEqual({
      kind: "funds_short",
      over: 1_000_000,
      toFunds: 3_000_000,
      givenByFunds: 0,
      fundsLeft: 2_000_000,
    });
  });

  it("has nothing left for the funds when all of their part was spent", () => {
    expect(room([line(1, 4_000_000, 7_000_000), line(3, 3_000_000, 0)])).toEqual({
      kind: "over",
      over: 3_000_000,
      toFunds: 3_000_000,
      givenByFunds: 0,
      beyondFunds: 0,
    });
  });

  it("says how far spending went past the part of the funds", () => {
    expect(room([line(1, 4_000_000, 7_500_000), line(3, 3_000_000, 0)])).toEqual({
      kind: "over",
      over: 3_500_000,
      toFunds: 3_000_000,
      givenByFunds: 0,
      beyondFunds: 500_000,
    });
  });

  it("is over at once when the budget gives nothing to the funds", () => {
    expect(room([line(1, 4_000_000, 4_200_000)])).toEqual({
      kind: "over",
      over: 200_000,
      toFunds: 0,
      givenByFunds: 0,
      beyondFunds: 200_000,
    });
  });

  it("does not change what the funds get when a fund covers the overspend", () => {
    const covered = (amount: number) =>
      room(
        [line(1, 7_000_000, 8_000_000, amount), line(3, 3_000_000, 0, -amount)],
        [transfer(3, 1, amount)],
      );
    expect(room([line(1, 7_000_000, 8_000_000), line(3, 3_000_000, 0)])).toMatchObject({
      kind: "funds_short",
      fundsLeft: 2_000_000,
    });
    expect(covered(400_000)).toEqual({
      kind: "funds_short",
      over: 600_000,
      toFunds: 2_600_000,
      givenByFunds: 400_000,
      fundsLeft: 2_000_000,
    });
    expect(covered(1_000_000)).toEqual({
      kind: "left",
      left: 0,
      toFunds: 2_000_000,
      givenByFunds: 1_000_000,
    });
  });

  it("has nothing for the funds when they gave more than this month's contributions", () => {
    expect(
      room(
        [line(1, 4_000_000, 9_000_000, 5_000_000), line(3, 3_000_000, 0, -5_000_000)],
        [transfer(3, 1, 5_000_000)],
      ),
    ).toEqual({ kind: "left", left: 0, toFunds: 0, givenByFunds: 5_000_000 });
  });

  it("does not take a fund balance set by hand for a contribution", () => {
    expect(room([line(1, 4_000_000, 4_000_000), line(3, 3_000_000, 0, 50_000_000)])).toMatchObject({
      toFunds: 3_000_000,
      givenByFunds: 0,
    });
  });

  it("ignores transfers between funds and between regular envelopes, and undone covers", () => {
    const lines = [line(1, 4_000_000, 4_000_000), line(3, 3_000_000, 0)];
    const transfers = [
      transfer(3, 4, 700_000),
      transfer(1, 2, 200_000),
      transfer(3, 1, 500_000),
      transfer(1, 3, 500_000),
    ];
    expect(room(lines, transfers)).toMatchObject({ toFunds: 3_000_000, givenByFunds: 0 });
  });

  it("adds an installment to what the funds get", () => {
    expect(
      room(
        [line(1, 7_000_000, 7_000_000, -500_000), line(3, 3_000_000, 0, 500_000)],
        [transfer(1, 3, 500_000)],
      ),
    ).toEqual({
      kind: "funds_short",
      over: 500_000,
      toFunds: 3_500_000,
      givenByFunds: 0,
      fundsLeft: 3_000_000,
    });
  });

  it("counts archived envelopes, budget cuts and overspend carried in, like the month close", () => {
    const regular = [
      line(1, 4_000_000, 3_000_000, -300_000),
      line(5, 0, 200_000),
      // Not in the list of envelopes: regular, as in the close.
      line(8, 100_000, 0),
    ];
    const result = room([...regular, line(6, 1_000_000, 0)], [], 400_000);
    expect(result).toEqual({ kind: "left", left: 200_000, toFunds: 1_000_000, givenByFunds: 0 });
    expect(monthNet(regular.map(toRegularResult), toVnd(400_000))).toBe(200_000);
  });
});
