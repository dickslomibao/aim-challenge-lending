type ReasonCode = { code: string; staff: string };

/**
 * Reason codes with their staff wording: the codes sit in one column and the wording lines up in
 * the next, so a wrapped line never stretches its code chip. Stacked on narrow screens.
 */
export function ReasonCodeList({ codes, testId }: { codes: ReasonCode[]; testId?: string }) {
  return (
    <ul
      className="grid gap-y-2 text-sm sm:grid-cols-[max-content_minmax(0,1fr)] sm:gap-x-3"
      data-testid={testId}
    >
      {codes.map((r) => (
        <li
          key={r.code}
          className="grid gap-0.5 sm:col-span-2 sm:grid-cols-subgrid sm:items-start sm:gap-x-3"
        >
          <code className="w-fit self-start rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
            {r.code}
          </code>
          <span className="text-muted-foreground">{r.staff}</span>
        </li>
      ))}
    </ul>
  );
}
