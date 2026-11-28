"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";

import { WhiteBankMark } from "@/components/brand/whitebank-mark";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@whitebank/ui/components/sidebar";

/** Single-bank header (replaces the block's team switcher; MVP serves one tenant). */
export function AppBrand() {
  const t = useTranslations("app");

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton size="lg" className="gap-3" asChild>
          <Link href="/">
            {/* 40px mark when expanded; shrinks to fit the 32px icon rail when collapsed. */}
            <div className="flex h-8 w-10 shrink-0 items-center justify-center text-sidebar-foreground group-data-[collapsible=icon]:w-8">
              {/* `!` beats SidebarMenuButton's [&_svg]:size-4 icon rule. */}
              <WhiteBankMark className="h-auto! w-full!" />
            </div>
            <div className="grid flex-1 text-left text-sm leading-tight">
              <span className="truncate text-base font-extrabold tracking-tight text-sidebar-foreground">
                {t("name")}
              </span>
              <span className="truncate text-xs text-sidebar-foreground/60">{t("product")}</span>
            </div>
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
