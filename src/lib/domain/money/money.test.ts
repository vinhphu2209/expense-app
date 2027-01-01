import { describe, expect, it } from "vitest";

import {
  distributeByNeed,
  distributeVnd,
  formatVnd,
  parseVnd,
  pctFromVnd,
  pctOfVnd,
  PctSchema,
  percentOfTotal,
  sumPct,
  sumVnd,
  toVnd,
  VndAmountSchema,
} from ".";

describe("parseVnd", () => {
  it.each([
    ["45000", 45_000],
    ["45k", 45_000],
    ["45 K", 45_000],
    ["45k5", 45_500],
    ["1.5k", 1_500],
    ["45 nghìn", 45_000],
    ["45 ngàn", 45_000],
    ["1tr", 1_000_000],
    ["1tr2", 1_200_000],
    ["1tr25", 1_250_000],
    ["1tr250", 1_250_000],
    ["1tr05", 1_050_000],
    ["1,5tr", 1_500_000],
    ["2 triệu", 2_000_000],
    ["1 tỷ", 1_000_000_000],
    ["1.250.000", 1_250_000],
    ["1,250,000", 1_250_000],
    ["45.000đ", 45_000],
    ["45.000 VND", 45_000],
  ])("reads %s", (text, expected) => {
    expect(parseVnd(text)).toBe(expected);
  });

  it.each(["", "abc", "0", "0k", "-45k", "1.25", "1.250,000", "1.250k", "1,5tr2", "9".repeat(20)])(
    "rejects %s",
    (text) => {
      expect(parseVnd(text)).toBeNull();
    },
  );
});

describe("formatVnd", () => {
  it.each([
    [0, "0đ"],
    [-0, "0đ"],
    [999, "999đ"],
    [1_000, "1.000đ"],
    [1_250_000_000, "1.250.000.000đ"],
    [-45_000, "-45.000đ"],
  ])("formats %d", (amount, expected) => {
    expect(formatVnd(toVnd(amount))).toBe(expected);
  });
});

describe("Vnd", () => {
  it("rejects fractions and unsafe integers", () => {
    expect(() => toVnd(0.5)).toThrow(RangeError);
    expect(() => toVnd(2 ** 53)).toThrow(RangeError);
    expect(VndAmountSchema.safeParse(0).success).toBe(false);
    expect(VndAmountSchema.safeParse(1.5).success).toBe(false);
  });

  it("gives no percentage of an empty total", () => {
    expect(percentOfTotal(toVnd(50), toVnd(0))).toBeNull();
    expect(percentOfTotal(toVnd(50), toVnd(200))).toBe(25);
  });
});

describe("percentages", () => {
  it("rounds half up to thousands", () => {
    expect(pctOfVnd(toVnd(10_000_000), 15)).toBe(1_500_000);
    expect(pctOfVnd(toVnd(10_490), 10)).toBe(1_000);
    expect(pctOfVnd(toVnd(14_990), 10)).toBe(1_000);
    expect(pctOfVnd(toVnd(15_000), 10)).toBe(2_000);
  });

  it("stays exact for huge amounts and two-decimal percentages", () => {
    expect(pctOfVnd(toVnd(9_000_000_000_000_000), 33.33)).toBe(2_999_700_000_000_000);
    expect(sumPct([0.1, 0.2])).toBe(0.3);
    expect(sumPct([33.33, 66.67])).toBe(100);
  });

  it("gives the share of a total, rounded half up to two decimals", () => {
    expect(pctFromVnd(toVnd(3_000_000), toVnd(20_000_000))).toBe(15);
    expect(pctFromVnd(toVnd(1_000_000), toVnd(3_000_000))).toBe(33.33);
    expect(pctFromVnd(toVnd(2_000_000), toVnd(3_000_000))).toBe(66.67);
    expect(pctFromVnd(toVnd(3_333_000), toVnd(20_000_000))).toBe(16.67);
    expect(pctFromVnd(toVnd(0), toVnd(20_000_000))).toBe(0);
  });

  it("gives a valid share for extreme amounts", () => {
    expect(pctFromVnd(toVnd(1), toVnd(0))).toBeNull();
    expect(pctFromVnd(toVnd(30_000_000), toVnd(20_000_000))).toBe(150);
    expect(pctFromVnd(toVnd(1_000), toVnd(20_000_000))).toBe(0.01);
    expect(() => pctFromVnd(toVnd(-1), toVnd(1))).toThrow(RangeError);
    expect(pctFromVnd(toVnd(Number.MAX_SAFE_INTEGER), toVnd(Number.MAX_SAFE_INTEGER))).toBe(100);
    for (let part = 0; part <= 700; part++) {
      expect(PctSchema.safeParse(pctFromVnd(toVnd(part), toVnd(700))).success).toBe(true);
    }
  });

  it("accepts at most two decimals between 0 and 100", () => {
    expect([0, 0.29, 33.33, 100].every((pct) => PctSchema.safeParse(pct).success)).toBe(true);
    expect([-1, 100.01, 1.234].some((pct) => PctSchema.safeParse(pct).success)).toBe(false);
  });
});

describe("distributeVnd", () => {
  const amounts = (d: ReturnType<typeof distributeVnd>) => d.shares.map((share) => share.amount);
  const target = (id: string, pct: number, cap: number | null = null) => ({
    id,
    pct,
    cap: cap === null ? null : toVnd(cap),
  });

  it("always adds up to the amount", () => {
    const targets = [target("a", 33.33), target("b", 33.33), target("c", 33.34)];
    for (const amount of [0, 1, 2, 100, 999_999, 123_456_789]) {
      const { shares, remainder } = distributeVnd(toVnd(amount), targets);
      expect(sumVnd(shares.map((s) => s.amount)) + remainder).toBe(amount);
      expect(remainder).toBe(0);
    }
  });

  it("gives the odd đồng to the largest remainder, then to the first target", () => {
    expect(
      amounts(distributeVnd(toVnd(100), [target("a", 1), target("b", 1), target("c", 1)])),
    ).toEqual([34, 33, 33]);
  });

  it("passes on what a capped target cannot take, repeatedly", () => {
    const result = distributeVnd(toVnd(100), [
      target("a", 50, 10),
      target("b", 25, 30),
      target("c", 25),
    ]);
    expect(amounts(result)).toEqual([10, 30, 60]);
    expect(result.remainder).toBe(0);
  });

  it("returns the rest when every target is full or has no share", () => {
    const result = distributeVnd(toVnd(100), [
      target("a", 50, 10),
      target("b", 0),
      target("c", 50, 0),
    ]);
    expect(amounts(result)).toEqual([10, 0, 0]);
    expect(result.remainder).toBe(90);
  });
});

describe("distributeByNeed", () => {
  const give = (amount: number, ...needs: number[]) => {
    const targets = needs.map((need, index) => ({ id: `t${index}`, need: toVnd(need) }));
    const { shares, remainder } = distributeByNeed(toVnd(amount), targets);
    return { amounts: shares.map((share) => share.amount), remainder };
  };

  it("gives everyone what they need and returns the rest", () => {
    expect(give(1_000, 300, 0, 100)).toEqual({ amounts: [300, 0, 100], remainder: 600 });
    expect(give(400, 300, 0, 100)).toEqual({ amounts: [300, 0, 100], remainder: 0 });
  });

  it("gives everyone the same part of their need when there is too little", () => {
    expect(give(100, 300, 0, 100)).toEqual({ amounts: [75, 0, 25], remainder: 0 });
  });

  it("adds up to the amount and never gives more than the need", () => {
    const needs = [1, 1, 1, 333_333, 9_007_199_254];
    for (const amount of [0, 1, 2, 4, 333_335, 123_456_789, 9_007_532_589]) {
      const { amounts, remainder } = give(amount, ...needs);
      expect(sumVnd(amounts) + remainder).toBe(amount);
      amounts.forEach((given, index) => {
        expect(given).toBeLessThanOrEqual(needs[index] ?? 0);
      });
    }
  });

  it("returns everything when nobody needs anything", () => {
    expect(give(100)).toEqual({ amounts: [], remainder: 100 });
    expect(give(100, 0, 0)).toEqual({ amounts: [0, 0], remainder: 100 });
  });

  it("refuses negative numbers", () => {
    expect(() => give(-1, 10)).toThrow(RangeError);
    expect(() => give(10, -1)).toThrow(RangeError);
  });
});
