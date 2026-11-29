import { cn } from "@whitebank/ui/lib/utils";

import { WhiteBankMark } from "@/components/brand/whitebank-mark";

/**
 * The brand backdrop: a soft gold glow at the top that runs across the sidebar edge, and the
 * WhiteBank mark, faint, at the bottom of the sidebar only. The glow is drawn twice at the same
 * screen position, inside the sidebar and behind the page, so the two halves meet at the edge
 * instead of being cut there. The page's top bar has the sidebar's colour and its own copy of the
 * glow at the same screen position, so the glow runs through it too.
 * Visual only.
 *
 * Both halves are measured from the left of the screen: the sidebar container is fixed at
 * left 0 / top 0, and the page half is `fixed`. Collapsed to icons, the mark hides and the glow
 * follows the narrow rail.
 */
export function BrandBackdrop({ part }: { part: "sidebar" | "header" | "page" }) {
  const sidebar = part === "sidebar";
  // The top bar is opaque (same colour as the sidebar), so it carries its own copy of the glow.
  // It starts at the sidebar edge, so the glow's screen position is -9rem from its left.
  if (part === "header")
    return (
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 hidden overflow-hidden md:block"
      >
        <div className="absolute -top-28 -left-36 size-72 rounded-full bg-brand-accent/10 blur-3xl" />
      </div>
    );
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none overflow-hidden",
        sidebar ? "absolute inset-0" : "fixed inset-0 -z-10 hidden md:block",
      )}
    >
      <div
        className={cn(
          "absolute -top-28 left-[calc(var(--sidebar-width)-9rem)] size-72 rounded-full bg-brand-accent/10 blur-3xl transition-[left] duration-200 ease-linear",
          sidebar
            ? "group-data-[collapsible=icon]:left-[calc(var(--sidebar-width-icon)-9rem)]"
            : "group-has-data-[collapsible=icon]/sidebar-wrapper:left-[calc(var(--sidebar-width-icon)-9rem)]",
        )}
      />
      {/* The mark stays inside the sidebar: tilted and hanging off its left and bottom edges,
          with its right corner short of the sidebar edge, so it never reaches the page. */}
      {sidebar ? (
        <WhiteBankMark className="absolute bottom-[calc(-5rem+10px)] left-[calc(var(--sidebar-width)-26rem)] h-auto w-[24rem] max-w-none rotate-18 text-sidebar-foreground/[0.02] group-data-[collapsible=icon]:hidden" />
      ) : null}
    </div>
  );
}

/**
 * The sign-in page's backdrop on the brand surface (desktop only; slate in light, ink in dark):
 * a soft gold glow behind the top of the floating card (centred in the right column, at 76.19%
 * across: the grid splits 1.1 : 1), so the card looks lit, a fainter one at the top left, and the
 * faint, tilted mark in the bottom left corner, hanging off both edges. Opacity as in the sidebar.
 * The card (z-10) sits above it.
 */
export function LoginBackdrop() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 hidden overflow-hidden lg:block"
    >
      <div className="absolute top-[calc(50%-22rem)] left-[calc(76.19%-12rem)] size-96 rounded-full bg-brand-accent/15 blur-3xl" />
      <div className="absolute -top-40 -left-32 size-96 rounded-full bg-brand-accent/[0.06] blur-3xl" />
      <WhiteBankMark className="absolute -bottom-16 -left-44 h-auto w-[36rem] max-w-none rotate-45 text-foreground/[0.03]" />
    </div>
  );
}
