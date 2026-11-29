"use client";

import { useTranslations } from "next-intl";

import { Badge } from "@whitebank/ui/components/badge";

import type { ApplicationStatus } from "../types";

const tone: Record<ApplicationStatus, string> = {
  approved: "bg-success-soft text-success",
  referred: "bg-warning-soft text-warning",
  declined: "bg-destructive/10 text-destructive",
  signed: "bg-info-soft text-info",
  booking_requested: "bg-info-soft text-info",
  booking_failed: "bg-destructive/10 text-destructive",
  booked: "bg-success-soft text-success",
};

/** Application status as a coloured badge (engineering standard 6: clear outcomes). */
export function StatusBadge({ status }: { status: ApplicationStatus }) {
  const t = useTranslations("applications.status");
  return (
    <Badge variant="secondary" className={tone[status]} data-status={status}>
      {t(status)}
    </Badge>
  );
}
