import { describe, expect, it } from "vitest";

import { toVnd } from "../money";
import { fundBalance, totalWithSaved } from ".";

const split = (total: number, planned: number) => fundBalance(toVnd(total), toVnd(planned));

describe("fundBalance", () => {
  it("does not count a planned contribution as saved", () => {
    expect(split(500_000, 500_000)).toMatchObject({ saved: 0, plannedLeft: 500_000 });
    expect(split(2_500_000, 500_000)).toMatchObject({ saved: 2_000_000, plannedLeft: 500_000 });
  });

  it("uses the saved money before the planned contribution", () => {
    // 100,000 saved, 500,000 planned, 400,000 spent.
    expect(split(200_000, 500_000)).toEqual({
      total: 200_000,
      saved: 0,
      planned: 500_000,
      plannedLeft: 200_000,
    });
  });

  it("is below zero only when both are used up", () => {
    expect(split(0, 500_000)).toMatchObject({ saved: 0, plannedLeft: 0 });
    expect(split(-300_000, 500_000)).toMatchObject({ saved: -300_000, plannedLeft: 0 });
  });

  it("is the whole balance when every month is closed", () => {
    expect(split(700_000, 0)).toMatchObject({ saved: 700_000, plannedLeft: 0 });
    expect(split(-700_000, 0)).toMatchObject({ saved: -700_000, plannedLeft: 0 });
  });

  it("refills a balance carried below zero with the plan first", () => {
    // Closed at -300,000; the next month plans 500,000.
    expect(split(200_000, 500_000)).toMatchObject({ saved: 0, plannedLeft: 200_000 });
  });

  it("always adds up to the total", () => {
    for (const total of [-900_000, -1, 0, 1, 499_999, 500_000, 500_001, 3_000_000]) {
      for (const planned of [0, 1, 500_000]) {
        const { saved, plannedLeft } = split(total, planned);
        expect(saved + plannedLeft).toBe(total);
        expect(plannedLeft).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe("totalWithSaved", () => {
  const set = (total: number, planned: number, saved: number) =>
    totalWithSaved(split(total, planned), toVnd(saved));

  it("puts the whole plan on top of a balance above zero", () => {
    expect(set(800_000, 500_000, 1_000_000)).toBe(1_500_000);
    expect(set(300_000, 500_000, 1_000_000)).toBe(1_500_000);
  });

  it("does not give back a used plan when the balance is set to zero", () => {
    expect(set(-300_000, 500_000, 0)).toBe(0);
    expect(set(300_000, 500_000, 0)).toBe(300_000);
    expect(set(1_500_000, 500_000, 0)).toBe(500_000);
  });

  it("shows the balance that was set, whatever there was before", () => {
    for (const total of [-300_000, 0, 300_000, 500_000, 1_500_000]) {
      for (const saved of [-100_000, 0, 1, 700_000]) {
        const after = totalWithSaved(split(total, 500_000), toVnd(saved));
        expect(split(after, 500_000).saved).toBe(saved);
      }
    }
  });
});
