import type { Envelope, OverspendPreset, ShortfallOption, SurplusOption } from "@/lib/domain";

export type Option<T> = { key: string; value: T; title: string; description: string };

export const surplusOptions: Option<SurplusOption>[] = [
  {
    key: "keep_pouring",
    value: "keep_pouring",
    title: "Vẫn chia theo tỷ lệ",
    description: "Mục tiêu chỉ để theo dõi, quỹ đủ rồi vẫn nhận tiếp.",
  },
  {
    key: "redistribute",
    value: "redistribute",
    title: "Dừng ở mục tiêu",
    description: "Quỹ đủ mục tiêu thì dừng, phần còn lại chia cho các quỹ khác.",
  },
];

export const shortfallOptions: Option<ShortfallOption>[] = [
  {
    key: "by_percentage",
    value: "by_percentage",
    title: "Không bù riêng",
    description: "Mọi quỹ nhận theo tỷ lệ, nên quỹ đang âm có thể vẫn còn âm.",
  },
  {
    key: "refill_first",
    value: "refill_first",
    title: "Bù quỹ âm trước",
    description:
      "Đưa quỹ âm về 0đ rồi mới chia phần còn lại. Nếu không đủ, quỹ âm nhiều hơn được bù nhiều hơn.",
  },
];

export type SelectedOverspend = OverspendPreset | { kind: "combined" };

/** Ways to cover overspending (ADR-0026). Without any fund, the fund options are left out. */
export function overspendOptions(
  funds: readonly Envelope[],
  current: SelectedOverspend | null,
): Option<SelectedOverspend>[] {
  const currentId = current?.kind === "one_fund" ? current.fundId : undefined;
  const fund = funds.find(({ id }) => id === currentId) ?? funds[0];
  return [
    ...(fund
      ? [
          {
            key: "one_fund",
            value: { kind: "one_fund" as const, fundId: fund.id },
            title: "Lấy từ một quỹ",
            description: "Bạn chọn quỹ nào chịu phần vượt chi.",
          },
          {
            key: "split_funds",
            value: { kind: "split_funds" as const },
            title: "Chia cho tất cả quỹ",
            description: "Mỗi quỹ chịu một phần theo tỷ lệ của quỹ.",
          },
        ]
      : []),
    {
      key: "next_month",
      value: { kind: "next_month" },
      title: "Chuyển sang tháng sau",
      description: "Trừ vào kết quả của tháng sau.",
    },
    {
      key: "combined",
      value: { kind: "combined" },
      title: "Kết hợp nhiều cách",
      description: "Mượn quỹ rồi trả góp, giảm ngân sách tháng sau… Bạn tự chia số tiền.",
    },
  ];
}
