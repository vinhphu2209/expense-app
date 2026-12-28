import { describe, expect, it } from "vitest";

import { fundBalance, toVnd } from "@/lib/domain";

import { fundPlanText } from "./fund-plan-text";

const text = (total: number, planned: number) =>
  fundPlanText(fundBalance(toVnd(total), toVnd(planned)));

describe("fundPlanText", () => {
  it("says what is planned, what is left of it, or that it is used up", () => {
    expect(text(2_500_000, 500_000)).toBe("Dự tính góp 500.000đ");
    expect(text(200_000, 500_000)).toBe("Còn chi được 200.000đ, gồm phần dự tính góp");
    expect(text(0, 500_000)).toBe("Đã dùng hết 500.000đ dự tính góp");
    expect(text(-100_000, 500_000)).toBe("Đã dùng hết 500.000đ dự tính góp");
  });

  it("says nothing without a plan", () => {
    expect(text(500_000, 0)).toBeNull();
  });
});
