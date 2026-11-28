import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppSidebar } from "@/components/app-sidebar";
import { SessionProvider } from "@/lib/session/provider";
import { getSession } from "@/lib/session/server";
import { Separator } from "@whitebank/ui/components/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@whitebank/ui/components/sidebar";

/** Authenticated staff shell: sidebar + top bar. Every staff page lives under (shell). */
export default async function ShellLayout({ children }: LayoutProps<"/">) {
  // Keep the expanded/collapsed state the user last chose (cookie written by SidebarProvider).
  const defaultOpen = (await cookies()).get("sidebar_state")?.value !== "false";
  const t = await getTranslations("shell");
  const session = await getSession();
  // No valid session (missing, expired, or user deactivated): sign in first.
  if (!session) redirect("/login");

  return (
    <SessionProvider session={session}>
      <SidebarProvider defaultOpen={defaultOpen}>
        <AppSidebar />
        <SidebarInset>
          <header className="flex h-16 shrink-0 items-center gap-2 border-b bg-card transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
            <div className="flex items-center gap-2 px-4">
              <SidebarTrigger className="-ml-1" label={t("toggleSidebar")} />
              <Separator
                orientation="vertical"
                className="mr-2 data-vertical:h-4 data-vertical:self-auto"
              />
              {/* Breadcrumbs go here once pages exist. */}
            </div>
          </header>
          <div className="flex flex-1 flex-col gap-4 p-4">{children}</div>
        </SidebarInset>
      </SidebarProvider>
    </SessionProvider>
  );
}
