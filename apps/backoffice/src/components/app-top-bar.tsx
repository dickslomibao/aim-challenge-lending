"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

import { BrandBackdrop } from "@/components/brand-backdrop";
import { ThemeToggle } from "@/components/theme-toggle";
import { breadcrumbFor } from "@/config/navigation";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@whitebank/ui/components/breadcrumb";
import { Separator } from "@whitebank/ui/components/separator";
import { SidebarTrigger } from "@whitebank/ui/components/sidebar";

/**
 * The shell's top bar: sidebar toggle and the page's breadcrumb on the left (spec
 * "backoffice-navigation"), theme switch on the right (spec "backoffice-theme"). Same colour as the sidebar, with its own copy of the brand glow; the bottom
 * line is drawn by ::after, above the glow (a border would sit under it).
 */
export function AppTopBar() {
  const t = useTranslations("shell");
  return (
    <header className="relative isolate flex h-16 shrink-0 items-center gap-2 bg-sidebar transition-[width,height] ease-linear after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-sidebar-border/60 group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
      <BrandBackdrop part="header" />
      <div className="flex items-center gap-2 px-4">
        <SidebarTrigger className="-ml-1" label={t("toggleSidebar")} />
        <Separator
          orientation="vertical"
          className="mr-2 data-vertical:h-4 data-vertical:self-auto"
        />
        <TopBarBreadcrumb />
      </div>
      <div className="ml-auto px-4">
        <ThemeToggle />
      </div>
    </header>
  );
}

/** Section › page (› Details) for the current path; the section shows from tablet width up. */
function TopBarBreadcrumb() {
  const t = useTranslations("nav");
  const tb = useTranslations("shell.breadcrumb");
  const crumb = breadcrumbFor(usePathname());
  if (!crumb) return null;
  return (
    <Breadcrumb aria-label={tb("label")}>
      <BreadcrumbList>
        {crumb.kind === "dashboard" ? (
          <BreadcrumbItem>
            <BreadcrumbPage>{t("items.dashboard")}</BreadcrumbPage>
          </BreadcrumbItem>
        ) : (
          <>
            <BreadcrumbItem className="hidden md:inline-flex">
              {t(`sections.${crumb.section}`)}
            </BreadcrumbItem>
            <BreadcrumbSeparator className="hidden md:block" />
            <BreadcrumbItem>
              {crumb.detail ? (
                <BreadcrumbLink asChild>
                  <Link href={crumb.item.href}>{t(`items.${crumb.item.key}`)}</Link>
                </BreadcrumbLink>
              ) : (
                <BreadcrumbPage>{t(`items.${crumb.item.key}`)}</BreadcrumbPage>
              )}
            </BreadcrumbItem>
            {crumb.detail ? (
              <>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage>{tb("details")}</BreadcrumbPage>
                </BreadcrumbItem>
              </>
            ) : null}
          </>
        )}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
