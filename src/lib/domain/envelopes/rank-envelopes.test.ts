import { describe, expect, it } from "vitest";

import { rankEnvelopes } from ".";

const now = new Date("2026-12-24T12:00:00+07:00");
const use = (envelopeId: string, at: string) => ({ envelopeId, occurredAt: new Date(at) });

describe("rankEnvelopes", () => {
  it("returns nothing without history", () => {
    expect(rankEnvelopes([], now)).toEqual([]);
  });

  it("puts the most used envelope first", () => {
    const history = [
      use("food", "2026-12-23T12:00:00+07:00"),
      use("bills", "2026-12-23T12:00:00+07:00"),
      use("food", "2026-12-22T12:00:00+07:00"),
    ];
    expect(rankEnvelopes(history, now)).toEqual(["food", "bills"]);
  });

  it("prefers what is usually bought around this time of day", () => {
    const history = [
      use("transport", "2026-12-23T20:00:00+07:00"),
      use("transport", "2026-12-22T20:00:00+07:00"),
      use("food", "2026-12-23T12:30:00+07:00"),
    ];
    expect(rankEnvelopes(history, now)[0]).toBe("food");
  });

  it("treats 23:00 and 00:00 as close", () => {
    const midnight = new Date("2026-12-24T00:00:00+07:00");
    const history = [
      use("bills", "2026-12-23T12:00:00+07:00"),
      use("food", "2026-12-22T23:00:00+07:00"),
    ];
    expect(rankEnvelopes(history, midnight)[0]).toBe("food");
  });

  it("forgets old habits", () => {
    const history = [
      use("old", "2026-06-01T12:00:00+07:00"),
      use("old", "2026-06-02T12:00:00+07:00"),
      use("new", "2026-12-23T12:00:00+07:00"),
    ];
    expect(rankEnvelopes(history, now)[0]).toBe("new");
  });
});
