"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { AppBrand } from "@/components/app-brand";
import { NavMain } from "@/components/nav-main";
import { NavShortcuts } from "@/components/nav-shortcuts";
import { NavUser } from "@/components/nav-user";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from "@whitebank/ui/components/sidebar";

// Placeholder until auth provides the signed-in user.
const placeholderUser = { name: "Staff user", email: "staff@whitebank.test" };

export function AppSidebar(props: React.ComponentProps<typeof Sidebar>) {
  const t = useTranslations("shell");

  return (
    <Sidebar
      collapsible="icon"
      mobileTitle={t("sidebar")}
      mobileDescription={t("sidebarDescription")}
      {...props}
    >
      <SidebarHeader className="border-b border-sidebar-border">
        <AppBrand />
      </SidebarHeader>
      <SidebarContent>
        <NavMain />
        <NavShortcuts />
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border">
        <NavUser user={placeholderUser} />
      </SidebarFooter>
      <SidebarRail aria-label={t("toggleSidebar")} title={t("toggleSidebar")} />
    </Sidebar>
  );
}
