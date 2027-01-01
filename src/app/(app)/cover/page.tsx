import type { Metadata } from "next";
import type { ReactElement } from "react";

import { CoverScreen } from "@/components/cover/cover-screen";
import { BackHeader } from "@/components/shared/back-header";
import {
  addMonths,
  listShortItems,
  listSources,
  monthKeyOf,
  monthNet,
  nextContributions,
} from "@/lib/domain";
import { coverEnvelope, undoCover } from "@/server/actions/cover";
import { startRepayment, stopRepayment } from "@/server/actions/repayments";
import { getCovers, getFundAvailable, getRepayments } from "@/server/queries/cover";
import {
  ensureMonth,
  getMonthOverview,
  getMonthToClose,
  toCloseInput,
} from "@/server/queries/months";
import { getEnvelopes } from "@/server/queries/reference";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Bù khoản âm" };

export default async function CoverPage(): Promise<ReactElement> {
  const { supabase } = await requireSession();
  const current = monthKeyOf(new Date());
  await ensureMonth(supabase, current);
  // The oldest open month first: its balances are the start of every later month.
  const month = (await getMonthToClose(supabase)) ?? current;
  const [overview, nextMonth, envelopes, covers, fundAvailable, repayments] = await Promise.all([
    getMonthOverview(supabase, month),
    getMonthOverview(supabase, addMonths(month, 1)),
    getEnvelopes(supabase),
    getCovers(supabase, month),
    getFundAvailable(supabase, month),
    getRepayments(supabase, month),
  ]);
  if (overview === null || overview.isClosed) {
    return (
      <div className="flex flex-col gap-4 px-4 py-4">
        <BackHeader title="Bù khoản âm" href="/more" />
        <p className="text-sm text-muted-foreground">
          Tháng này đã đóng. Mở lại tháng nếu bạn cần bù thêm.
        </p>
      </div>
    );
  }
  const { regular, carriedIn } = toCloseInput(overview, envelopes, repayments);
  return (
    <CoverScreen
      month={month}
      items={listShortItems(overview.lines, envelopes)}
      contributions={nextContributions(overview, nextMonth)}
      sources={listSources(overview.lines, envelopes, fundAvailable)}
      net={monthNet(regular, carriedIn)}
      covers={covers}
      repayments={repayments}
      envelopes={envelopes}
      onCover={coverEnvelope}
      onUndo={undoCover}
      onStartRepayment={startRepayment}
      onStopRepayment={stopRepayment}
    />
  );
}
