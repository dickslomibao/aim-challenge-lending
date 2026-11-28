"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

import { navItemClass } from "@/components/nav-styles";
import { shortcuts } from "@/config/navigation";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@whitebank/ui/components/sidebar";

/** sidebar-07 "Projects" pattern: flat quick links, hidden in the icon rail. */
export function NavShortcuts() {
  const t = useTranslations("nav");
  const pathname = usePathname();

  return (
    <SidebarGroup className="group-data-[collapsible=icon]:hidden">
      <SidebarGroupLabel className="text-[11px] font-bold uppercase tracking-[0.1em] text-sidebar-foreground/50">
        {t("groups.shortcuts")}
      </SidebarGroupLabel>
      <SidebarMenu className="gap-[5px]">
        {shortcuts.map((shortcut) => {
          const Icon = shortcut.icon;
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
