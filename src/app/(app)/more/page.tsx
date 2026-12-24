import type { Metadata } from "next";
import type { ReactElement } from "react";

import { Button } from "@/components/ui/button";
import { signOut } from "@/server/actions/auth";

export const metadata: Metadata = { title: "Thêm" };

export default function MorePage(): ReactElement {
  return (
    <div className="flex flex-col gap-6 px-4 py-6">
      <h1 className="text-xl font-semibold">Thêm</h1>
      <form action={signOut}>
        <Button type="submit" variant="outline" className="h-12 w-full text-base">
          Đăng xuất
        </Button>
      </form>
    </div>
  );
}
