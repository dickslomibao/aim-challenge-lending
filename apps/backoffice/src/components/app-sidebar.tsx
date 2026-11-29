"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { AppBrand } from "@/components/app-brand";
import { BrandBackdrop } from "@/components/brand-backdrop";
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

export function AppSidebar(props: React.ComponentProps<typeof Sidebar>) {
  const t = useTranslations("shell");

  return (
    <Sidebar
      collapsible="icon"
      mobileTitle={t("sidebar")}
      mobileDescription={t("sidebarDescription")}
      {...props}
    >
      {/* Brand backdrop (glow and faint mark); its page half continues it past the edge. The
          positioned (relative) parts below paint on top of it. */}
      <BrandBackdrop part="sidebar" />
      <SidebarHeader className="relative border-b border-sidebar-border/60">
        <AppBrand />
      </SidebarHeader>
      <SidebarContent className="relative">
        <NavMain />
        <NavShortcuts />
      </SidebarContent>
      <SidebarFooter className="relative border-t border-sidebar-border">
        <NavUser />
      </SidebarFooter>
      <SidebarRail aria-label={t("toggleSidebar")} title={t("toggleSidebar")} />
    </Sidebar>
  );
}
