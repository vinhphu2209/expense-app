import type { Metadata } from "next";
import type { ReactElement } from "react";

import { TransactionsScreen } from "@/components/transactions/transactions-screen";
import { deleteTransaction, updateTransaction } from "@/server/actions/transactions";
import { getAccounts, getEnvelopes } from "@/server/queries/reference";
import { getTransactions } from "@/server/queries/transactions";
import { monthParam } from "@/server/search-params";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Giao dịch" };

export default async function TransactionsPage({
  searchParams,
}: PageProps<"/transactions">): Promise<ReactElement> {
  const { supabase } = await requireSession();
  const month = await monthParam(searchParams);
  const [transactions, accounts, envelopes] = await Promise.all([
    getTransactions(supabase, month),
    getAccounts(supabase),
    getEnvelopes(supabase),
  ]);
  return (
    <TransactionsScreen
      key={month}
      month={month}
      transactions={transactions}
      accounts={accounts}
      envelopes={envelopes}
      onUpdate={updateTransaction}
      onDelete={deleteTransaction}
    />
  );
}
