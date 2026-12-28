import { formatVnd, negateVnd, type SpendingRoom, type Vnd } from "@/lib/domain";

export type SpendingRoomInput = {
  room: SpendingRoom;
  /** Overspend of the previous month, part of the numbers in `room`. */
  carriedIn: Vnd;
  /** Income − everything assigned; negative when the budget is larger than the income. */
  unassigned: Vnd;
  pendingCount: number;
  /** The month is over but not closed. */
  isPast: boolean;
  /** Something is below zero and can be covered now. */
  canCover: boolean;
};

export type SpendingRoomText = { label: string; value: Vnd; details: string[] };

export function spendingRoomText(input: SpendingRoomInput): SpendingRoomText {
  const { room, unassigned, pendingCount } = input;
  const { label, value, detail } = headline(input);
  return {
    label,
    value,
    details: [
      detail,
      room.kind === "left"
        ? null
        : input.canCover
          ? "Bạn có thể bù ngay hoặc chọn cách bù khi đóng tháng."
          : "Bạn chọn cách bù khi đóng tháng.",
      unassigned < 0
        ? `Ngân sách đang phân bổ vượt thu nhập ${formatVnd(negateVnd(unassigned))}. Hãy sửa ngân sách để số này khớp với tiền thật có.`
        : null,
      unassigned > 0 && room.kind !== "left"
        ? `Còn ${formatVnd(unassigned)} thu nhập chưa phân bổ, có thể thêm vào ngân sách để bù.`
        : null,
      pendingCount > 0 ? `Chưa tính ${pendingCount} khoản chưa chọn danh mục.` : null,
    ].filter((text) => text !== null),
  };
}

function headline({ room, carriedIn, isPast }: SpendingRoomInput): {
  label: string;
  value: Vnd;
  detail: string | null;
} {
  const toFunds = formatVnd(room.toFunds);
  const given = room.givenByFunds > 0 ? formatVnd(room.givenByFunds) : null;
  const carried = carriedIn > 0 ? ` (tính cả ${formatVnd(carriedIn)} vượt chi từ tháng trước)` : "";

  if (room.kind === "left") {
    return {
      label: isPast ? "Còn dư từ các khoản chi thường" : "Còn được chi",
      value: room.left,
      detail: given
        ? `Đã lấy ${given} từ Quỹ để bù, nên tháng này Quỹ được góp ${toFunds}.`
        : room.toFunds > 0
          ? `Đã chừa ${toFunds} để góp Quỹ.`
          : null,
    };
  }
  const over = formatVnd(room.over);
  const contribution = given
    ? `${toFunds} góp Quỹ (sau khi lấy ${given} để bù)`
    : `${toFunds} dự tính góp Quỹ`;
  if (room.kind === "funds_short") {
    return {
      label: "Còn góp được vào Quỹ",
      value: room.fundsLeft,
      detail: `Trong ${contribution}, chi vượt đã lấn ${over}${carried}.`,
    };
  }
  if (room.toFunds === 0) {
    return {
      label: "Còn thiếu",
      value: room.over,
      detail: `Chi vượt ngân sách ${over}${carried}, tháng này không còn phần góp Quỹ để bù.`,
    };
  }
  return room.beyondFunds === 0
    ? {
        label: "Còn góp được vào Quỹ",
        value: room.beyondFunds,
        detail: `Chi vượt đã dùng hết ${contribution}${carried}.`,
      }
    : {
        label: "Thiếu sau khi dùng hết phần góp Quỹ",
        value: room.beyondFunds,
        detail: `Chi vượt ${over}${carried}, nhiều hơn ${contribution}.`,
      };
}
