import type { Envelope, OverspendOption, SurplusOption } from "@/lib/domain";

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

/** Ways to handle overspending (plan §3.5). Without any fund, the fund options are left out. */
export function overspendOptions(
  funds: readonly Envelope[],
  current: OverspendOption | null,
): Option<OverspendOption>[] {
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
      key: "leave",
      value: { kind: "leave" },
      title: "Để nguyên",
      description: "Không trừ ở đâu. Số dư quỹ sẽ cao hơn tiền thật.",
    },
  ];
}
