"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronRightIcon } from "lucide-react";

import { dashboardHoverClass, navItemClass, navSectionActiveClass } from "@/components/nav-styles";
import {
  dashboard,
  visibleNavigation,
  type NavItemKey,
  type NavSection,
} from "@/config/navigation";
import { nextStepsQuery, type NextStepCounts } from "@/features/applications/queries";
import { hasNextSteps } from "@/features/applications/types";
import { useSession } from "@/lib/session/provider";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@whitebank/ui/components/collapsible";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@whitebank/ui/components/sidebar";

const matches = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

/** Count of cases waiting for this user; hidden at 0 and when the sidebar is icons only. */
function CountBadge({
  count,
  label,
  className = "",
}: {
  count: number;
  label: string;
  className?: string;
}) {
  if (!count) return null;
  return (
    <span
      className={`flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-accent/25 px-1 text-[10px] leading-none font-semibold text-sidebar-foreground tabular-nums group-data-[collapsible=icon]:hidden ${className}`}
      aria-label={label}
      data-testid="next-step-count"
    >
      {count}
    </span>
  );
}

/**
 * The signed-in user's next-step counts, prefetched by the shell layout (ADR-002 R1). Only asked
 * (and polled) for users who can act on a step; for anyone else every count is 0.
 */
function useNextSteps(): Partial<Record<NavItemKey, number>> {
  const session = useSession();
  const counts = useQuery({
    ...nextStepsQuery,
    enabled: hasNextSteps(session?.permissions ?? []),
  });
  const data: NextStepCounts | undefined = counts.data;
  return data ?? {};
}

/** sidebar-07 "Platform" pattern: labelled groups of collapsible sections, by permission. */
export function NavMain() {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const counts = useNextSteps();
  const session = useSession();
  const navigation = visibleNavigation(session?.permissions ?? []);
  const countLabel = (count: number) => t("nextStepCount", { count });

  const sectionHasActive = (section: NavSection) =>
    section.items.some((item) => matches(pathname, item.href));
  const DashboardIcon = dashboard.icon;
  const dashboardTitle = t(`items.${dashboard.key}`);

  return (
    <>
      {/* Dashboard: standalone, above the labelled groups; extra top space under the header. */}
      <SidebarGroup className="pt-4">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              tooltip={dashboardTitle}
              isActive={pathname === dashboard.href}
              className={`${navItemClass} ${navSectionActiveClass} ${dashboardHoverClass}`}
            >
              <Link href={dashboard.href}>
                <DashboardIcon />
                <span>{dashboardTitle}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarGroup>

      {navigation.map((group) => (
        <SidebarGroup key={group.key}>
          <SidebarGroupLabel className="text-[11px] font-bold uppercase tracking-[0.1em] text-sidebar-foreground/50">
            {t(`groups.${group.key}`)}
          </SidebarGroupLabel>
          {/* 5px between sections (My work, Applications, ...). */}
          <SidebarMenu className="gap-[5px]">
            {group.sections.map((section) => {
              const title = t(`sections.${section.key}`);
              const active = sectionHasActive(section);
              const Icon = section.icon;
              const sectionCount = section.items.reduce((n, i) => n + (counts[i.key] ?? 0), 0);

              return (
                <Collapsible
                  key={section.key}
                  asChild
                  defaultOpen={active}
                  className="group/collapsible"
                >
                  <SidebarMenuItem>
                    <CollapsibleTrigger asChild>
                      <SidebarMenuButton
                        tooltip={title}
                        isActive={active}
                        className={`${navItemClass} ${navSectionActiveClass}`}
                      >
                        <Icon />
                        <span>{title}</span>
                        {/* The section total, so a closed section still shows there is work. */}
                        <span className="ml-auto flex items-center gap-1.5">
                          <CountBadge count={sectionCount} label={countLabel(sectionCount)} />
                          <ChevronRightIcon className="transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                        </span>
                      </SidebarMenuButton>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <SidebarMenuSub>
                        {section.items.map((item) => (
                          <SidebarMenuSubItem key={item.key}>
                            <SidebarMenuSubButton
                              asChild
                              isActive={matches(pathname, item.href)}
                              className={navItemClass}
                            >
                              <Link href={item.href}>
                                <span>{t(`items.${item.key}`)}</span>
                                <CountBadge
                                  className="ml-auto"
                                  count={counts[item.key] ?? 0}
                                  label={countLabel(counts[item.key] ?? 0)}
                                />
                              </Link>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        ))}
                      </SidebarMenuSub>
                    </CollapsibleContent>
                  </SidebarMenuItem>
                </Collapsible>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>
      ))}
    </>
  );
}
