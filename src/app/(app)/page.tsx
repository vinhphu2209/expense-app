import type { Metadata } from "next";
import type { ReactElement } from "react";

import { PlaceholderScreen } from "@/components/shell/placeholder-screen";

export const metadata: Metadata = { title: "Nhập giao dịch" };

export default function HomePage(): ReactElement {
  return <PlaceholderScreen title="Nhập giao dịch" />;
}
