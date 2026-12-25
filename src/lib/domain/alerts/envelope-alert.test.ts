import { describe, expect, it } from "vitest";

import { toVnd } from "../money";
import { envelopeAlert } from ".";

const use = (spent: number, assigned = 1_000_000, moved = 0, opening = 0) => ({
  opening: toVnd(opening),
  assigned: toVnd(assigned),
  moved: toVnd(moved),
  spent: toVnd(spent),
});

describe("envelopeAlert", () => {
  it("starts exactly at the threshold and never rounds up to it", () => {
    expect(envelopeAlert(use(799_999), 80)).toBeNull();
    expect(envelopeAlert(use(800_000), 80)).toEqual({ kind: "near", pct: 80, left: 200_000 });
    expect(envelopeAlert(use(1_000_000), 100)).toEqual({ kind: "near", pct: 100, left: 0 });
  });

  it("tells how far an envelope is over, also without a planned amount", () => {
    expect(envelopeAlert(use(1_000_001), 80)).toEqual({ kind: "over", by: 1 });
    expect(envelopeAlert(use(45_000, 0), 80)).toEqual({ kind: "over", by: 45_000 });
  });

  it("counts moved budget and the old balance of a fund", () => {
    expect(envelopeAlert(use(800_000, 1_000_000, 1_000_000), 80)).toBeNull();
    expect(envelopeAlert(use(800_000, 1_000_000, -200_000), 80)).toMatchObject({ pct: 100 });
    expect(envelopeAlert(use(800_000, 100_000, 0, 5_000_000), 80)).toBeNull();
    expect(envelopeAlert(use(50_000, 100_000, 0, -200_000), 80)).toEqual({
      kind: "over",
      by: 150_000,
    });
  });

  it("says nothing about an empty envelope without spending", () => {
    expect(envelopeAlert(use(0, 0), 80)).toBeNull();
  });
});
