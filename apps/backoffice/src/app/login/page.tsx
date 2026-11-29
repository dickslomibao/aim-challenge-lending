import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { ThemeToggle } from "@/components/theme-toggle";
import { LoginBackdrop } from "@/components/brand-backdrop";
import { WhiteBankMark } from "@/components/brand/whitebank-mark";
import { SignInForm } from "@/features/auth/sign-in-form";
import { isDemoLoginEnabled } from "@/lib/session/actions";
import { getSession } from "@/lib/session/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("title") };
}

/**
 * Sign-in page, outside the staff shell. The page is the brand surface and follows the theme;
 * desktop shows the mark and name on the left and the form floating on the right in its own card,
 * phones and tablets the mark and name above the card. Signed-in users go to the dashboard.
 */
export default async function LoginPage() {
  if (await getSession()) redirect("/");
  const t = await getTranslations("auth");
  const ta = await getTranslations("app");
  const demo = await isDemoLoginEnabled();
  // Demo mode: a short test-login line with the shared password under the form.
  const demoPassword = process.env.DEMO_LOGIN_PASSWORD || "12345678";

  return (
    // The whole page is the brand surface and follows the theme: pale slate in the light theme,
    // ink in the dark. Desktop: brand panel on the left, the form floating on the right in its own
    // card, the backdrop across both. Phones and tablets: the brand header above the form.
    <main className="relative isolate flex min-h-svh flex-col justify-center gap-6 bg-muted py-12 lg:grid lg:gap-0 lg:py-0 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] dark:bg-background">
      {/* Brand panel: desktop only: mark and name. */}
      <section
        aria-label={ta("product")}
        className="relative hidden items-center justify-center px-10 py-12 lg:flex"
      >
        <div className="relative z-10 flex flex-col items-center gap-5 text-center">
          <WhiteBankMark className="h-auto w-24 text-foreground" />
          <div className="leading-tight">
            <p className="text-3xl font-extrabold tracking-tight">{ta("name")}</p>
            <p className="mt-1 text-sm text-muted-foreground">{ta("product")}</p>
          </div>
        </div>
      </section>

      {/* Phones and tablets: the brand header, with a soft glow, above the form card; the two are
          centred on the screen together. */}
      <div
        data-testid="brand-header"
        className="relative flex flex-col items-center gap-3 px-6 text-center lg:hidden"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute -top-28 left-1/2 size-72 -translate-x-1/2 rounded-full bg-brand-accent/15 blur-3xl"
        />
        <WhiteBankMark className="relative h-auto w-12 text-foreground" />
        <div className="relative leading-tight">
          <p className="text-base font-extrabold tracking-tight">{ta("name")}</p>
          <p className="text-xs text-muted-foreground">{ta("product")}</p>
        </div>
      </div>

      <LoginBackdrop />

      {/* Theme switch at the top right of the page. */}
      <ThemeToggle className="absolute top-4 right-4 z-20" />

      {/* Form: a compact card floating on the brand surface (rounded, raised), just the size of its
          content, inset from the screen edges on phones too. */}
      <section className="relative z-10 flex justify-center px-5 sm:px-8 lg:flex-1 lg:items-center lg:py-10">
        <div className="relative w-full max-w-sm space-y-6 rounded-3xl bg-card px-6 pt-8 pb-6 shadow-xl ring-1 ring-border sm:px-8 lg:max-w-[26rem] lg:px-10 lg:pt-12 lg:pb-8 lg:shadow-2xl motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-500">
          <div className="space-y-1.5 text-center">
            <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
            <p className="text-sm text-muted-foreground">
              {t(demo ? "description" : "descriptionEmail")}
            </p>
          </div>
          <SignInForm mode={demo ? "demo" : "email"} />
          {demo ? (
            <p className="text-center text-xs text-muted-foreground">
              {t("demo.note", { password: demoPassword })}
            </p>
          ) : null}
        </div>
      </section>
    </main>
  );
}
