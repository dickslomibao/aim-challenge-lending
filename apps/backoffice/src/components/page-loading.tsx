import { getTranslations } from "next-intl/server";

import { Skeleton } from "@whitebank/ui/components/skeleton";

/**
 * Placeholder while a staff page loads its session and API data. Each route's `loading.tsx`
 * renders it, giving that page its own Suspense boundary: Next needs one below the shared
 * segments for instant navigation between sibling pages (cacheComponents).
 */
export async function PageLoading() {
  const t = await getTranslations("shell");
  return (
    <div
      className="mx-auto flex w-full max-w-6xl flex-col gap-6"
      role="status"
      aria-busy
      aria-label={t("loading")}
    >
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <Skeleton className="h-64 w-full" />
    </div>
  );
}
