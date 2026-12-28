import { formatVnd, type FundBalance } from "@/lib/domain";

/** What the planned contribution adds to a fund balance; null when nothing is planned. */
export function fundPlanText({ planned, plannedLeft, total }: FundBalance): string | null {
  if (planned === 0) return null;
  if (plannedLeft === planned) return `Dự tính góp ${formatVnd(planned)}`;
  return plannedLeft > 0
    ? `Còn chi được ${formatVnd(total)}, gồm phần dự tính góp`
    : `Đã dùng hết ${formatVnd(planned)} dự tính góp`;
}
