import type { Metadata } from "next";
import type { ReactElement } from "react";

import { PlaceholderScreen } from "@/components/shell/placeholder-screen";

export const metadata: Metadata = { title: "Ngân sách" };

export default function BudgetPage(): ReactElement {
  return <PlaceholderScreen title="Ngân sách" />;
}
