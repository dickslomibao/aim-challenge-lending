"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";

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

import { demoAccounts } from "@/lib/api/identity";
import { signIn } from "@/lib/session/actions";

const emails = demoAccounts.map((account) => account.email) as [string, ...string[]];
const password = z.string().min(1, "passwordRequired");

/** Demo mode: pick a seeded account. Otherwise: type a work email. */
const schemas = {
  demo: z.object({ email: z.enum(emails, { error: "accountRequired" }), password }),
  email: z.object({ email: z.string().trim().email("emailInvalid"), password }),
};
type Values = { email: string; password: string };
type ErrorKey = "accountRequired" | "emailInvalid" | "passwordRequired";

/**
 * Sign-in form. `demo` shows an account dropdown of the seeded staff; `email` (DEMO_LOGIN=off)
 * shows a work email field. Both send email + password; the server sets the session cookie.
 */
export function SignInForm({
  next = "/",
  mode = "demo",
}: {
  next?: string;
  mode?: "demo" | "email";
}) {
  const t = useTranslations("auth");
  const tr = useTranslations("usersRoles.roles");
  const router = useRouter();
  const queryClient = useQueryClient();
  const form = useForm<Values>({
    resolver: zodResolver(schemas[mode]),
    defaultValues: { email: mode === "demo" ? undefined : "", password: "" },
  });
  const { errors, isSubmitting } = form.formState;

  async function onSubmit({ email, password }: Values) {
    const result = await signIn(email, password);
    if (!result.ok) {
      form.setError("root", { message: result.code });
      return;
    }
    queryClient.clear(); // nothing cached from a previous user
    router.replace(next);
    router.refresh();
  }

  const rootError = errors.root?.message as
    "invalid_credentials" | "user_inactive" | "too_many_requests" | "unknown" | undefined;
  const errorText = (key?: string) =>
    key ? [{ message: t(`errors.${key as ErrorKey}`) }] : undefined;

  return (
    <form noValidate onSubmit={form.handleSubmit(onSubmit)}>
      <FieldGroup>
        {rootError ? (
          <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-destructive">
            {t(`errors.${rootError}`)}
          </p>
        ) : null}

        {mode === "demo" ? (
          <Controller
            control={form.control}
            name="email"
            render={({ field, fieldState }) => {
              const selected = demoAccounts.find((account) => account.email === field.value);
              return (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="sign-in-account">{t("account")}</FieldLabel>
                  <Select
                    value={field.value ?? ""}
                    onValueChange={(value) => {
                      field.onChange(value);
                      form.setFocus("password");
                    }}
                  >
                    <SelectTrigger
                      id="sign-in-account"
                      className="w-full"
                      aria-invalid={fieldState.invalid}
                    >
                      <SelectValue placeholder={t("accountPlaceholder")}>
                        {selected ? selected.name : null}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {demoAccounts.map((account) => (
                        <SelectItem
                          key={account.email}
                          value={account.email}
                          className="[&>span:last-child]:w-full"
                        >
                          <span className="flex w-full items-center justify-between gap-4">
                            <span>{account.name}</span>
                            <span className="text-xs text-muted-foreground">
                              {tr(`${account.roleKey}.name`)}
                            </span>
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {selected ? (
                    <FieldDescription>
                      {tr(`${selected.roleKey}.name`)} · {selected.email}
                    </FieldDescription>
                  ) : null}
                  <FieldError errors={errorText(fieldState.error?.message)} />
                </Field>
              );
            }}
          />
        ) : (
          <Field data-invalid={!!errors.email}>
            <FieldLabel htmlFor="sign-in-email">{t("email")}</FieldLabel>
            <Input
              id="sign-in-email"
              type="email"
              autoComplete="username"
              {...form.register("email")}
              aria-invalid={!!errors.email}
            />
            <FieldError errors={errorText(errors.email?.message)} />
          </Field>
        )}

        <Field data-invalid={!!errors.password}>
          <FieldLabel htmlFor="sign-in-password">{t("password")}</FieldLabel>
          <Input
            id="sign-in-password"
            type="password"
            autoComplete="current-password"
            {...form.register("password")}
            aria-invalid={!!errors.password}
          />
          <FieldError errors={errorText(errors.password?.message)} />
        </Field>

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? t("signingIn") : t("signIn")}
        </Button>
      </FieldGroup>
    </form>
  );
}
