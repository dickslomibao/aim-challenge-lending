"use client";

import { useTranslations } from "next-intl";

import { Badge } from "@whitebank/ui/components/badge";
import { cn } from "@whitebank/ui/lib/utils";

import type { ApplicationStatus } from "../types";

const tone: Record<ApplicationStatus, string> = {
  approved: "bg-success-soft text-success",
  referred: "bg-warning-soft text-warning",
  declined: "bg-destructive/10 text-destructive",
  signed: "bg-info-soft text-info",
  booking_requested: "bg-info-soft text-info",
  booking_failed: "bg-destructive/10 text-destructive",
  booked: "bg-success-soft text-success",
  recommended: "bg-warning-soft text-warning",
};

/** The status's text colour (for a dot in its colour, e.g. in a status filter). */
export const statusColor = (status: ApplicationStatus) =>
  tone[status].split(" ").find((c) => c.startsWith("text-")) ?? "";

/**
 * Application status as a coloured badge (engineering standard 6: clear outcomes). `lg` is the
 * page-level status next to a title: larger, with a dot in the status colour.
 */
export function StatusBadge({
  status,
  size = "default",
}: {
  status: ApplicationStatus;
  size?: "default" | "lg";
}) {
  const t = useTranslations("applications.status");
  return (
    <Badge
      variant="secondary"
      className={cn(tone[status], size === "lg" && "h-7 gap-1.5 px-3 text-sm font-semibold")}
      data-status={status}
    >
      {size === "lg" ? <span className="size-2 rounded-full bg-current" aria-hidden /> : null}
      {t(status)}
    </Badge>
  );
}
