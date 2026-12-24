import type { Metadata } from "next";
import type { ReactElement } from "react";

import { BillsScreen } from "@/components/bills/bills-screen";
import { localDayOf, monthKeyOf } from "@/lib/domain";
import { payBill, saveBill, stopBill } from "@/server/actions/bills";
import { deleteTransaction } from "@/server/actions/transactions";
import { getBills } from "@/server/queries/bills";
import { getAccounts, getEnvelopes } from "@/server/queries/reference";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Hóa đơn và nợ" };

export default async function BillsPage(): Promise<ReactElement> {
  const { supabase } = await requireSession();
  const now = new Date();
  const [{ bills, payments }, accounts, envelopes] = await Promise.all([
    getBills(supabase, monthKeyOf(now)),
    getAccounts(supabase),
    getEnvelopes(supabase),
  ]);
  return (
    <BillsScreen
      today={localDayOf(now)}
      bills={bills}
      payments={payments}
      accounts={accounts}
      envelopes={envelopes}
      onSave={saveBill}
      onStop={stopBill}
      onPay={payBill}
      onUndo={deleteTransaction}
    />
  );
}
