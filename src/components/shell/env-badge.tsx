import type { ReactElement } from "react";

import { env } from "@/env";

/** Marks every environment except production, so two installed apps cannot be confused. */
export function EnvBadge(): ReactElement | null {
  if (env.NEXT_PUBLIC_APP_ENV === "production") return null;
  return (
    <p className="bg-amber-300 py-0.5 text-center text-xs font-semibold text-amber-950">
      {env.NEXT_PUBLIC_APP_ENV === "uat" ? "UAT — dữ liệu thử" : "DEV — dữ liệu thử"}
    </p>
  );
}
