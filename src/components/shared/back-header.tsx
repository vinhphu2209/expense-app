import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";

export type BackHeaderProps = { title: string; href: string };

export function BackHeader({ title, href }: BackHeaderProps): ReactElement {
  return (
    <header className="flex items-center gap-1">
      <Link
        href={href}
        aria-label="Quay lại"
        className="-ml-3 flex size-11 items-center justify-center rounded-lg active:bg-muted"
      >
        <ChevronLeft aria-hidden className="size-5" />
      </Link>
      <h1 className="text-xl font-semibold">{title}</h1>
    </header>
  );
}
