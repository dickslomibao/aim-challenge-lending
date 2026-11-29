import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { AppSidebar } from "@/components/app-sidebar";
import { AppTopBar } from "@/components/app-top-bar";
import { BrandBackdrop } from "@/components/brand-backdrop";
import { applicationsKeys } from "@/features/applications/api";
import { NewApplicationProvider } from "@/features/applications/components/new-application-provider";
import { getNextSteps } from "@/features/applications/data";
import { hasNextSteps } from "@/features/applications/types";
import { makeQueryClient } from "@/lib/query/client";
import { SessionProvider } from "@/lib/session/provider";
import { getSession } from "@/lib/session/server";
import { SidebarInset, SidebarProvider } from "@whitebank/ui/components/sidebar";

// Entering the shell checks the session and may redirect to /login, so it blocks on the server
// by design (Next docs: instant-navigation#opting-out). Pages below keep their own loading.tsx,
// so navigation between staff pages still streams.
export const instant = false;

/** Authenticated staff shell: sidebar + top bar. Every staff page lives under (shell). */
export default async function ShellLayout({ children }: LayoutProps<"/">) {
  // Keep the expanded/collapsed state the user last chose (cookie written by SidebarProvider).
  const defaultOpen = (await cookies()).get("sidebar_state")?.value !== "false";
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
            {/* isolate: the page half of the backdrop sits above the page background and below
                its content. Page and top bar share the sidebar's colour (white in light, ink in dark); the
                top bar carries its own copy of the glow. */}
            <SidebarInset className="isolate bg-sidebar">
              <BrandBackdrop part="page" />
              <AppTopBar />
              <div className="flex flex-1 flex-col gap-4 p-4">{children}</div>
            </SidebarInset>
          </SidebarProvider>
        </NewApplicationProvider>
      </HydrationBoundary>
    </SessionProvider>
  );
}
