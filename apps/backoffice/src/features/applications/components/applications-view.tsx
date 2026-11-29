"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect } from "react";
import { PlusIcon } from "lucide-react";

import { Button } from "@whitebank/ui/components/button";
import { Skeleton } from "@whitebank/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@whitebank/ui/components/table";

import { PageHeader } from "@/components/page-header";
import { usePeso } from "@/lib/money/format";
import { useCan } from "@/lib/session/provider";

import { applicationsQuery } from "../queries";
import type { ApplicationSummary } from "../types";
import { LoadError, NoAccess } from "./access-states";
import { useNewApplication } from "./new-application-provider";
import { shownTerms } from "../types";
import { StatusBadge } from "./status-badge";

/**
 * My work › Applications: newest first; each row opens the application. New application opens
 * the shell's shared side sheet; `openNew` opens it on arrival (`/applications?new=1`).
 */
export function ApplicationsView({ openNew = false }: { openNew?: boolean }) {
  const t = useTranslations("applications");
  const canView = useCan("application.view");
  const openNewApplication = useNewApplication();
  const router = useRouter();
  // Old links (/applications/new → ?new=1): open the shared sheet once, then drop the parameter.
  useEffect(() => {
    if (!openNew || !openNewApplication) return;
    openNewApplication();
    router.replace("/applications");
  }, [openNew, openNewApplication, router]);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          openNewApplication ? (
            <Button onClick={openNewApplication}>
              <PlusIcon aria-hidden />
              {t("new")}
            </Button>
          ) : null
        }
      />
      {canView ? <ApplicationsContent /> : <NoAccess />}
    </div>
  );
}

function ApplicationsContent() {
  const t = useTranslations("applications");
  const applications = useQuery(applicationsQuery);

  if (applications.isError) return <LoadError onRetry={() => applications.refetch()} />;
  if (!applications.data) return <Skeleton className="h-64 w-full" aria-busy />;
  if (!applications.data.length)
    return (
      <p className="rounded-xl border bg-card shadow-xs px-6 py-14 text-center text-sm text-muted-foreground">
        {t("empty")}
      </p>
    );
  return <ApplicationsTable applications={applications.data} />;
}

function ApplicationsTable({ applications }: { applications: ApplicationSummary[] }) {
  const t = useTranslations("applications");
  const peso = usePeso();
  const format = useFormatter();
  const router = useRouter();

  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-5">{t("columns.reference")}</TableHead>
            <TableHead>{t("columns.applicant")}</TableHead>
            <TableHead>{t("columns.product")}</TableHead>
            <TableHead className="text-right">{t("columns.amount")}</TableHead>
            <TableHead className="text-right">{t("columns.tenor")}</TableHead>
            <TableHead>{t("columns.status")}</TableHead>
            <TableHead className="pr-5">{t("columns.submitted")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {applications.map((a) => (
            <TableRow
              key={a.id}
              data-testid={`application-row-${a.reference}`}
              // The whole row opens the application; the reference stays a real link for keyboards.
              onClick={() => router.push(`/applications/${a.id}`)}
              className="cursor-pointer"
            >
              <TableCell className="pl-5">
                <Link
                  href={`/applications/${a.id}`}
                  aria-label={t("viewLabel", { reference: a.reference })}
                  onClick={(event) => event.stopPropagation()}
                  className="font-mono text-sm font-medium underline-offset-4 focus-visible:underline"
                >
                  {a.reference}
                </Link>
              </TableCell>
              <TableCell className="font-medium">{a.applicant.name}</TableCell>
              <TableCell>{a.product.name}</TableCell>
              <TableCell className="text-right tabular-nums">
                {peso(shownTerms(a).amount)}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {t("tenorMonths", { months: shownTerms(a).tenorMonths })}
              </TableCell>
              <TableCell>
                <StatusBadge status={a.status} />
              </TableCell>
              <TableCell className="pr-5 text-sm text-muted-foreground tabular-nums">
                {format.dateTime(new Date(a.createdAt), {
                  dateStyle: "medium",
                  timeStyle: "short",
                  timeZone: "Asia/Manila",
                })}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
