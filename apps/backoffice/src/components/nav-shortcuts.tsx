"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

import { navItemClass } from "@/components/nav-styles";
import { visibleShortcuts } from "@/config/navigation";
import { useNewApplication } from "@/features/applications/components/new-application-provider";
import { useSession } from "@/lib/session/provider";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@whitebank/ui/components/sidebar";

/** sidebar-07 "Projects" pattern: flat quick links by permission, hidden in the icon rail. */
export function NavShortcuts() {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const openNewApplication = useNewApplication();
  const shortcuts = visibleShortcuts(useSession()?.permissions ?? []);
  if (shortcuts.length === 0) return null;

  return (
    <SidebarGroup className="group-data-[collapsible=icon]:hidden">
      <SidebarGroupLabel className="text-[11px] font-bold uppercase tracking-[0.1em] text-sidebar-foreground/50">
        {t("groups.shortcuts")}
      </SidebarGroupLabel>
      <SidebarMenu className="gap-[5px]">
        {shortcuts.map((shortcut) => {
          const Icon = shortcut.icon;
          // New application opens the sheet on the current page; hidden for users who can't create.
          if (shortcut.key === "newApplication")
            return openNewApplication ? (
              <SidebarMenuItem key={shortcut.key}>
                <SidebarMenuButton onClick={openNewApplication} className={navItemClass}>
                  <Icon />
                  <span>{t(`shortcuts.${shortcut.key}`)}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ) : null;
          return (
            <SidebarMenuItem key={shortcut.key}>
              <SidebarMenuButton
                asChild
                isActive={pathname === shortcut.href}
                className={navItemClass}
              >
                <Link href={shortcut.href}>
                  <Icon />
                  <span>{t(`shortcuts.${shortcut.key}`)}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          );
        })}
      </SidebarMenu>
    </SidebarGroup>
  );
}
