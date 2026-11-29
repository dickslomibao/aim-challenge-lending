import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppSidebar } from "@/components/app-sidebar";
import { applicationsKeys } from "@/features/applications/api";
import { NewApplicationProvider } from "@/features/applications/components/new-application-provider";
import { getNextSteps } from "@/features/applications/data";
import { hasNextSteps } from "@/features/applications/types";
import { makeQueryClient } from "@/lib/query/client";
import { SessionProvider } from "@/lib/session/provider";
import { getSession } from "@/lib/session/server";
import { Separator } from "@whitebank/ui/components/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@whitebank/ui/components/sidebar";

// Entering the shell checks the session and may redirect to /login, so it blocks on the server
// by design (Next docs: instant-navigation#opting-out). Pages below keep their own loading.tsx,
// so navigation between staff pages still streams.
export const instant = false;

/** Authenticated staff shell: sidebar + top bar. Every staff page lives under (shell). */
export default async function ShellLayout({ children }: LayoutProps<"/">) {
  // Keep the expanded/collapsed state the user last chose (cookie written by SidebarProvider).
  const defaultOpen = (await cookies()).get("sidebar_state")?.value !== "false";
  const t = await getTranslations("shell");
  const session = await getSession();
  // No valid session (missing, expired, or user deactivated): sign in first.
  if (!session) redirect("/login");

  // Sidebar counts arrive with the page instead of popping in after it (ADR-002 R1). prefetchQuery
  // never throws: a failure only means no badges until the browser query retries.
  const queryClient = makeQueryClient();
  if (hasNextSteps(session.permissions))
    await queryClient.prefetchQuery({
      queryKey: applicationsKeys.nextSteps(),
      queryFn: getNextSteps,
    });

  return (
    <SessionProvider session={session}>
      <HydrationBoundary state={dehydrate(queryClient)}>
        <NewApplicationProvider>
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
        </NewApplicationProvider>
      </HydrationBoundary>
    </SessionProvider>
  );
}
