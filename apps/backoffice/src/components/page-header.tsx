import type { ReactNode } from "react";

/** Page title block used at the top of every staff page. */
export function PageHeader({
  title,
  titleAddon,
  description,
  actions,
}: {
  title: string;
  /** Shown right after the title, e.g. the record's status. */
  titleAddon?: ReactNode;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {titleAddon}
        </div>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}
