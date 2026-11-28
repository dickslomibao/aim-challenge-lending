/**
 * Shared sidebar item styling (works with the light and the ink sidebar):
 * - icons at 75% so labels read first; full strength when active
 * - active item: semibold text on the accent tint
 */
export const navItemClass = [
  "transition-colors [&>svg]:opacity-75 hover:[&>svg]:opacity-100",
  "data-[active=true]:font-semibold data-[active=true]:text-sidebar-accent-foreground data-[active=true]:[&>svg]:opacity-100",
].join(" ");

/** Section row holding the current page: adds the prototype's gold bar on the left. */
export const navSectionActiveClass =
  "data-[active=true]:shadow-[inset_3px_0_0_var(--sidebar-primary)]";

/**
 * Dashboard only: on hover the gold of its left bar sweeps in from left to right.
 * The gold is a background-image layer whose width animates 0% -> 100%, so it slides over
 * the normal tint; the inset gold bar (box-shadow) stays on top. Keeps the shadcn
 * width/height/padding transition used when the sidebar collapses.
 */
export const dashboardHoverClass = [
  "bg-[linear-gradient(var(--sidebar-primary),var(--sidebar-primary))] bg-no-repeat bg-left",
  "bg-[length:0%_100%] hover:bg-[length:100%_100%]",
  "hover:text-sidebar-primary-foreground!",
  "transition-[background-size,color,width,height,padding] duration-300 ease-out",
  "motion-reduce:transition-none",
].join(" ");
