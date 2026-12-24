import type { ReactElement } from "react";

export type PlaceholderScreenProps = { title: string };

/** Temporary content of a screen that is not built yet. */
export function PlaceholderScreen({ title }: PlaceholderScreenProps): ReactElement {
  return (
    <div className="px-4 py-6">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">Màn hình này đang được làm.</p>
    </div>
  );
}
