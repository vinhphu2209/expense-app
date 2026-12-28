import { describe, expect, it } from "vitest";

import { toVnd } from "../money";
import { fundBalance } from ".";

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
