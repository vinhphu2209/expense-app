import type { Metadata } from "next";
import type { ReactElement } from "react";

import { PlaceholderScreen } from "@/components/shell/placeholder-screen";

export const metadata: Metadata = { title: "Giao dịch" };

export default function TransactionsPage(): ReactElement {
  return <PlaceholderScreen title="Giao dịch" />;
}
