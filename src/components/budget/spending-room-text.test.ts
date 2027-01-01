import { describe, expect, it } from "vitest";

import { type SpendingRoom, toVnd } from "@/lib/domain";

import { type SpendingRoomInput, spendingRoomText } from "./spending-room-text";

const vnd = toVnd;
const NO_FUNDS = { toFunds: vnd(0), givenByFunds: vnd(0) };
const FUNDS = { toFunds: vnd(3_000_000), givenByFunds: vnd(0) };

const text = (room: SpendingRoom, input: Partial<SpendingRoomInput> = {}) =>
  spendingRoomText({
    room,
    spentFromFunds: vnd(0),
    carriedIn: vnd(0),
    unassigned: vnd(0),
    pendingCount: 0,
    isPast: false,
    canCover: false,
    ...input,
  });

const left: SpendingRoom = { ...FUNDS, kind: "left", left: vnd(1_000_000) };
const short: SpendingRoom = {
  ...FUNDS,
  kind: "funds_short",
  over: vnd(1_000_000),
  fundsLeft: vnd(2_000_000),
};

describe("spendingRoomText", () => {
  it("says what can be spent, or what was left when the month is over", () => {
    expect(text(left)).toEqual({
      label: "Còn được chi",
      value: 1_000_000,
      details: ["Đã chừa 3.000.000đ để góp Quỹ."],
    });
    expect(text(left, { isPast: true }).label).toBe("Còn dư từ các khoản chi thường");
    expect(text({ ...left, ...NO_FUNDS }).details).toEqual([]);
  });

  it("says what the funds gave", () => {
    const given = { toFunds: vnd(2_600_000), givenByFunds: vnd(400_000) };
    expect(text({ ...left, ...given }).details[0]).toBe(
      "Đã lấy 400.000đ từ Quỹ để bù, nên tháng này Quỹ được góp 2.600.000đ.",
    );
    expect(text({ ...short, ...given }).details[0]).toBe(
      "Trong 2.600.000đ góp Quỹ (sau khi lấy 400.000đ để bù), chi vượt đã lấn 1.000.000đ.",
    );
  });

  it("says when the funds spent more than they get, instead of calling it set aside", () => {
    const details = (spent: number, room = left) =>
      text(room, { spentFromFunds: vnd(spent) }).details;
    expect(details(3_000_000)).toEqual(["Đã chừa 3.000.000đ để góp Quỹ."]);
    expect(details(4_000_000)).toEqual([
      "Quỹ được góp 3.000.000đ nhưng đã chi 4.000.000đ, vượt 1.000.000đ.",
    ]);
    expect(details(4_000_000, { ...left, ...NO_FUNDS })).toEqual([
      "Quỹ không được góp thêm tháng này nhưng đã chi 4.000.000đ.",
    ]);
    const given = { toFunds: vnd(2_600_000), givenByFunds: vnd(400_000) };
    expect(details(4_000_000, { ...left, ...given })).toEqual([
      "Đã lấy 400.000đ từ Quỹ để bù, nên tháng này Quỹ được góp 2.600.000đ.",
      "Quỹ được góp 2.600.000đ nhưng đã chi 4.000.000đ, vượt 1.400.000đ.",
    ]);
  });

  it("offers to cover now only when something can be covered", () => {
    expect(text(short).details).toContain("Bạn chọn cách bù khi đóng tháng.");
    expect(text(short, { canCover: true }).details).toContain(
      "Bạn có thể bù ngay hoặc chọn cách bù khi đóng tháng.",
    );
  });

  it("names the overspend of the month before as part of the amount", () => {
    expect(text(short, { carriedIn: vnd(2_000_000) }).details[0]).toBe(
      "Trong 3.000.000đ dự tính góp Quỹ, chi vượt đã lấn 1.000.000đ (tính cả 2.000.000đ vượt chi từ tháng trước).",
    );
  });

  it("says when nothing is left for the funds, exactly or by more", () => {
    const over = (amount: number, beyond: number): SpendingRoom => ({
      ...FUNDS,
      kind: "over",
      over: vnd(amount),
      beyondFunds: vnd(beyond),
    });
    expect(text(over(3_000_000, 0))).toMatchObject({ label: "Còn góp được vào Quỹ", value: 0 });
    expect(text(over(3_500_000, 500_000))).toMatchObject({
      label: "Thiếu sau khi dùng hết phần góp Quỹ",
      value: 500_000,
    });
    expect(text({ ...over(200_000, 200_000), ...NO_FUNDS })).toMatchObject({
      label: "Còn thiếu",
      value: 200_000,
    });
  });

  it("warns when the budget does not add up to the income", () => {
    const tooMuch =
      "Ngân sách đang phân bổ vượt thu nhập 2.000.000đ. Hãy sửa ngân sách để số này khớp với tiền thật có.";
    const free = "Còn 5.000.000đ thu nhập chưa phân bổ, có thể thêm vào ngân sách để bù.";
    expect(text(left, { unassigned: vnd(-2_000_000) }).details).toContain(tooMuch);
    expect(text(short, { unassigned: vnd(5_000_000) }).details).toContain(free);
    expect(text(left, { unassigned: vnd(5_000_000) }).details).not.toContain(free);
  });

  it("says how many expenses are not counted yet", () => {
    expect(text(left, { pendingCount: 2 }).details).toContain(
      "Chưa tính 2 khoản chưa chọn danh mục.",
    );
  });
});
