"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronRightIcon } from "lucide-react";

import { dashboardHoverClass, navItemClass, navSectionActiveClass } from "@/components/nav-styles";
import { dashboard, navigation, type NavSection } from "@/config/navigation";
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

/** sidebar-07 "Platform" pattern: labelled groups of collapsible sections. */
export function NavMain() {
  const t = useTranslations("nav");
  const pathname = usePathname();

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
                        <ChevronRightIcon className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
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
