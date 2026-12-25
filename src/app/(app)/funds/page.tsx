import type { Metadata } from "next";
import type { ReactElement } from "react";

import { FundsScreen } from "@/components/funds/funds-screen";
import { getFunds } from "@/server/queries/funds";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Quỹ" };

export default async function FundsPage(): Promise<ReactElement> {
  const { supabase } = await requireSession();
  const { month, funds } = await getFunds(supabase, new Date());
  return <FundsScreen month={month} funds={funds} />;
}
