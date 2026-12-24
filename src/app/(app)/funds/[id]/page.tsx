import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { z } from "zod";

import { FundDetailScreen } from "@/components/funds/fund-detail-screen";
import { setFundBalance } from "@/server/actions/balances";
import { getFundHistory, getFunds } from "@/server/queries/funds";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Quỹ" };

export default async function FundPage({
  params,
}: PageProps<"/funds/[id]">): Promise<ReactElement> {
  const { supabase } = await requireSession();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [{ month, funds }, history] = await Promise.all([
    getFunds(supabase, new Date()),
    getFundHistory(supabase, id),
  ]);
  const fund = funds.find((item) => item.envelope.id === id);
  if (!fund) notFound();
  return (
    <FundDetailScreen
      envelope={fund.envelope}
      balance={fund.balance}
      month={month}
      history={history}
      onSetBalance={setFundBalance}
    />
  );
}
