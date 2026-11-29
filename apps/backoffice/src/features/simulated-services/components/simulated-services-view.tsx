"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { FlaskConicalIcon } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@whitebank/ui/components/badge";
import { Button } from "@whitebank/ui/components/button";
import { Skeleton } from "@whitebank/ui/components/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@whitebank/ui/components/toggle-group";

import { PageHeader } from "@/components/page-header";
import { isApiError } from "@/lib/api/errors";
import { useCan } from "@/lib/session/provider";

import { setServiceMode } from "../actions";
import { simulatedServicesKeys } from "../api";
import { simulatedServicesQuery } from "../queries";
import { serviceModes, type ServiceMode, type SimulatedService } from "../types";

/** Configuration › Simulated services: what each simulator returns, and its failure switch. */
export function SimulatedServicesView() {
  const t = useTranslations("simulatedServices");
  const canManage = useCan("simulators.manage");
  const services = useQuery({ ...simulatedServicesQuery, enabled: canManage });

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      <div
        role="note"
        className="flex items-start gap-2 rounded-lg border bg-warning-soft px-4 py-3 text-sm text-warning"
      >
        <FlaskConicalIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
        <p>{t("banner")}</p>
      </div>
      {!canManage ? (
        <StateCard
          role="status"
          title={t("noAccess.title")}
          description={t("noAccess.description")}
        />
      ) : services.isError ? (
        <StateCard role="alert" title={t("loadError.title")}>
          <Button variant="outline" size="sm" onClick={() => services.refetch()}>
            {t("loadError.retry")}
          </Button>
        </StateCard>
      ) : services.data ? (
        <div className="grid gap-4 md:grid-cols-2">
          {services.data.map((service) => (
            <ServiceCard key={service.key} service={service} />
          ))}
        </div>
      ) : (
        <Skeleton className="h-72 w-full" aria-busy />
      )}
    </div>
  );
}

function StateCard({
  role,
  title,
  description,
  children,
}: {
  role: "status" | "alert";
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div
      role={role}
      className="flex flex-col items-center gap-2 rounded-xl border bg-card shadow-xs px-6 py-14 text-center"
    >
      <p className="font-medium">{title}</p>
      {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      {children}
    </div>
  );
}

const modeClass: Record<ServiceMode, string> = {
  ok: "bg-success-soft text-success",
  outage: "bg-destructive/10 text-destructive",
  timeout: "bg-warning-soft text-warning",
};

function ServiceCard({ service }: { service: SimulatedService }) {
  const t = useTranslations("simulatedServices");
  const queryClient = useQueryClient();
  const name = t(`services.${service.key}.name`);

  // The API holds the mode; a successful switch refreshes the list (ADR-002 R3).
  const switchMode = useMutation({
    mutationFn: (mode: ServiceMode) => setServiceMode(service.key, mode),
    onSuccess: (_, mode) => {
      toast.success(t("toast.switched", { name, mode: t(`modes.${mode}`) }));
      void queryClient.invalidateQueries({ queryKey: simulatedServicesKeys.all });
    },
    onError: (error) =>
      toast.error(
        isApiError(error) && error.status === 403 ? t("toast.forbidden") : t("toast.failed"),
      ),
  });
  const mode = service.mode;

  return (
    <section
      aria-labelledby={`service-${service.key}`}
      data-testid={`service-${service.key}`}
      className="flex flex-col gap-4 rounded-xl border bg-card shadow-xs p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 id={`service-${service.key}`} className="font-semibold">
            {name}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t(`services.${service.key}.description`)}
          </p>
          <p className="font-mono text-xs text-muted-foreground">
            {t("port", { port: service.port })}
          </p>
        </div>
        <Badge variant="secondary" className={modeClass[mode]} data-testid={`mode-${service.key}`}>
          {t(`modes.${mode}`)}
        </Badge>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {t("mode")}
        </p>
        <ToggleGroup
          type="single"
          variant="outline"
          value={mode}
          disabled={switchMode.isPending}
          onValueChange={(value) =>
            value && value !== mode && switchMode.mutate(value as ServiceMode)
          }
          aria-label={`${t("mode")}: ${name}`}
        >
          {serviceModes.map((m) => (
            <ToggleGroupItem key={m} value={m}>
              {t(`modes.${m}`)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {mode !== "ok" ? (
          <p className="text-sm text-muted-foreground" data-testid={`failure-${service.key}`}>
            <span className="font-medium text-foreground">{t("failureTitle")}: </span>
            {t(`failure.${service.key}`)}
          </p>
        ) : null}
      </div>

      <div className="mt-auto space-y-2 border-t pt-4">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {t("responses")}
        </p>
        <ul className="space-y-2 text-sm">
          {service.responses.map((r) => (
            <li key={r.subject}>
              <p className="font-medium">{r.subject}</p>
              <p className="text-muted-foreground">{r.response}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
