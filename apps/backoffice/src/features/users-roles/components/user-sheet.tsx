"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";

import { Button } from "@whitebank/ui/components/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@whitebank/ui/components/field";
import { Input } from "@whitebank/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@whitebank/ui/components/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@whitebank/ui/components/sheet";
import { Switch } from "@whitebank/ui/components/switch";

import { formatAmountInput, parseAmountInput } from "@/lib/money/money";
import {
  DEFAULT_LIMIT_ROLES,
  makeUserFormSchema,
  type UserFormErrorKey,
  type UserFormInput,
  type UserFormValues,
} from "../schema";
import { roleKeys, type ActionResult, type StaffUser } from "../types";

export type UserSheetState = { mode: "invite" } | { mode: "edit"; user: StaffUser } | null;

const blank: UserFormInput = {
  name: "",
  email: "",
  role: "loanOfficer",
  approvalLimit: null,
  status: "active",
};

function toFormValues(user: StaffUser): UserFormInput {
  const { name, email, role, approvalLimit, status } = user;
  return { name, email, role, approvalLimit, status };
}

/** Invite or edit a user in a side panel. Submits validated values; never fetches. */
export function UserSheet({
  state,
  onOpenChange,
  onSubmit,
  limitRoles = DEFAULT_LIMIT_ROLES,
}: {
  state: UserSheetState;
  /** Role keys that grant application.approve, so they need an approval limit. */
  limitRoles?: readonly string[];
  onOpenChange: (open: boolean) => void;
  /** Resolves with the API outcome; field errors are shown on the form. */
  onSubmit: (values: UserFormValues, state: Exclude<UserSheetState, null>) => Promise<ActionResult>;
}) {
  const t = useTranslations("usersRoles.form");
  const tr = useTranslations("usersRoles.roles");
  const tc = useTranslations("common");

  const form = useForm<UserFormInput, unknown, UserFormValues>({
    resolver: zodResolver(makeUserFormSchema(limitRoles)),
    defaultValues: blank,
  });

  // Reset the form whenever the panel opens for a different user or mode.
  useEffect(() => {
    if (state) form.reset(state.mode === "edit" ? toFormValues(state.user) : blank);
  }, [state, form]);

  const role = useWatch({ control: form.control, name: "role" });
  const isEdit = state?.mode === "edit";
  const errorText = (message?: string) =>
    message ? [{ message: t(`errors.${message as UserFormErrorKey}`) }] : undefined;

  return (
    <Sheet open={state !== null} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 sm:max-w-md">
        <SheetHeader className="border-b">
          <SheetTitle>{isEdit ? t("editTitle") : t("inviteTitle")}</SheetTitle>
          <SheetDescription>
            {isEdit ? t("editDescription") : t("inviteDescription")}
          </SheetDescription>
        </SheetHeader>

        <form
          id="user-form"
          noValidate
          className="flex-1 overflow-y-auto p-4"
          onSubmit={form.handleSubmit(async (values) => {
            if (!state) return;
            const result = await onSubmit(values, state);
            if (!result.ok) {
              for (const { field, key } of result.fieldErrors ?? []) {
                form.setError(field, { message: key }, { shouldFocus: true });
              }
            }
          })}
        >
          <FieldGroup>
            <Field data-invalid={!!form.formState.errors.name}>
              <FieldLabel htmlFor="user-name">{t("name")}</FieldLabel>
              <Input
                id="user-name"
                autoComplete="off"
                {...form.register("name")}
                aria-invalid={!!form.formState.errors.name}
              />
              <FieldError errors={errorText(form.formState.errors.name?.message)} />
            </Field>

            <Field data-invalid={!!form.formState.errors.email}>
              <FieldLabel htmlFor="user-email">{t("email")}</FieldLabel>
              <Input
                id="user-email"
                type="email"
                autoComplete="off"
                {...form.register("email")}
                aria-invalid={!!form.formState.errors.email}
              />
              <FieldError errors={errorText(form.formState.errors.email?.message)} />
            </Field>

            <Controller
              control={form.control}
              name="role"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="user-role">{t("role")}</FieldLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="user-role" aria-invalid={fieldState.invalid}>
                      <SelectValue placeholder={t("rolePlaceholder")}>
                        {field.value ? tr(`${field.value}.name`) : null}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {roleKeys.map((key) => (
                        <SelectItem key={key} value={key}>
                          {tr(`${key}.name`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldDescription>{tr(`${field.value}.description`)}</FieldDescription>
                  <FieldError errors={errorText(fieldState.error?.message)} />
                </Field>
              )}
            />

            {/* Only roles that can approve carry an approval limit. */}
            {limitRoles.includes(role) ? (
              <Controller
                control={form.control}
                name="approvalLimit"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="user-limit">{t("approvalLimit")}</FieldLabel>
                    <div className="relative">
                      <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-muted-foreground">
                        ₱
                      </span>
                      <Input
                        id="user-limit"
                        inputMode="decimal"
                        className="pl-6 tabular-nums"
                        // Shown with thousands separators; held as a decimal string (ADR-003 R5).
                        value={formatAmountInput(field.value ?? null)}
                        onChange={(event) => field.onChange(parseAmountInput(event.target.value))}
                        onBlur={field.onBlur}
                        aria-invalid={fieldState.invalid}
                      />
                    </div>
                    <FieldDescription>{t("approvalLimitHint")}</FieldDescription>
                    <FieldError errors={errorText(fieldState.error?.message)} />
                  </Field>
                )}
              />
            ) : null}

            {isEdit ? (
              <Controller
                control={form.control}
                name="status"
                render={({ field }) => (
                  <Field orientation="horizontal" className="rounded-lg border p-3">
                    <div className="flex-1 space-y-0.5">
                      <FieldLabel htmlFor="user-status">{t("status")}</FieldLabel>
                      <FieldDescription>{t("statusHint")}</FieldDescription>
                    </div>
                    <Switch
                      id="user-status"
                      checked={field.value === "active"}
                      onCheckedChange={(checked) => field.onChange(checked ? "active" : "inactive")}
                    />
                  </Field>
                )}
              />
            ) : null}
          </FieldGroup>
        </form>

        <SheetFooter className="flex-row justify-end border-t">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {tc("cancel")}
          </Button>
          <Button type="submit" form="user-form" disabled={form.formState.isSubmitting}>
            {isEdit ? t("submitEdit") : t("submitInvite")}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
