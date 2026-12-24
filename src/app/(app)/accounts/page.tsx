import type { Metadata } from "next";
import type { ReactElement } from "react";

import { AccountsScreen } from "@/components/accounts/accounts-screen";
import { setAccountBalance } from "@/server/actions/balances";
import { getAccounts } from "@/server/queries/reference";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Tài khoản" };

export default async function AccountsPage(): Promise<ReactElement> {
  const { supabase } = await requireSession();
  return <AccountsScreen accounts={await getAccounts(supabase)} onSetBalance={setAccountBalance} />;
}
