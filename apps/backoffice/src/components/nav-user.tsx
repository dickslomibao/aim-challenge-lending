"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { ChevronsUpDownIcon, LogOutIcon } from "lucide-react";

import { Avatar, AvatarFallback } from "@whitebank/ui/components/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@whitebank/ui/components/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@whitebank/ui/components/sidebar";

import { signOut } from "@/lib/session/actions";
import { useSession } from "@/lib/session/provider";

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function UserSummary({ name, subtitle }: { name: string; subtitle: string }) {
  return (
    <>
      <Avatar className="size-8 rounded-full border border-sidebar-border">
        <AvatarFallback className="rounded-full bg-sidebar-primary text-[11px] font-bold text-sidebar-primary-foreground">
          {initials(name)}
        </AvatarFallback>
      </Avatar>
      <div className="grid flex-1 text-left text-sm leading-tight">
        <span className="truncate font-medium">{name}</span>
        <span className="truncate text-xs">{subtitle}</span>
      </div>
    </>
  );
}

/** Signed-in user and Sign out. */
export function NavUser() {
  const { isMobile } = useSidebar();
  const t = useTranslations("user");
  const tr = useTranslations("usersRoles.roles");
  const session = useSession();
  const queryClient = useQueryClient();
  const [pending, startTransition] = useTransition();

  const name = session?.name ?? "";
  const subtitle = session ? tr(`${session.roleKey as "tenantAdmin"}.name`) : "";

  function handleSignOut() {
    startTransition(async () => {
      queryClient.clear(); // nothing cached survives the session
      await signOut(); // clears the cookie and redirects to /login
    });
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              aria-busy={pending}
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <UserSummary name={name} subtitle={subtitle} />
              <ChevronsUpDownIcon className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="min-w-56"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                <UserSummary name={name} subtitle={session?.email ?? subtitle} />
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled={pending} onSelect={handleSignOut}>
              <LogOutIcon />
              {t("signOut")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
