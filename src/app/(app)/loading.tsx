import type { ReactElement } from "react";

import { Skeleton } from "@/components/ui/skeleton";

export default function Loading(): ReactElement {
  return (
    <div role="status" aria-label="Đang tải" className="flex flex-col gap-4 px-4 py-6">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-16 w-full" />
    </div>
  );
}
