import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { WhiteBankMark } from "@/components/brand/whitebank-mark";
import { SignInForm } from "@/features/auth/sign-in-form";
import { isDemoLoginEnabled } from "@/lib/session/actions";
import { getSession } from "@/lib/session/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("title") };
}

/**
 * Sign-in page, outside the staff shell: a brand panel (mark and name on ink) beside the form.
 * The panel shows on desktop only; phones and tablets get the form centered on its own. Signed-in users go to the dashboard.
 */
export default async function LoginPage() {
  if (await getSession()) redirect("/");
  const t = await getTranslations("auth");
  const ta = await getTranslations("app");
  const demo = await isDemoLoginEnabled();
  // Demo mode: a short test-login line with the shared password under the form.
  const demoPassword = process.env.DEMO_LOGIN_PASSWORD || "12345678";

  return (
    <main className="flex min-h-svh flex-col bg-background lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      {/* Brand panel: desktop only, visual only (mark and name). */}
      <section
        aria-label={ta("product")}
        className="relative isolate hidden items-center justify-center overflow-hidden bg-primary px-10 py-12 text-primary-foreground lg:flex"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute -top-40 -right-32 -z-10 size-[28rem] rounded-full bg-brand-accent/25 blur-3xl"
        />
        <WhiteBankMark
          aria-hidden
          className="pointer-events-none absolute -right-24 -bottom-24 -z-10 h-auto w-[36rem] max-w-none text-primary-foreground/[0.035]"
        />
        <div className="flex flex-col items-center gap-5 text-center">
          <WhiteBankMark className="h-auto w-24 text-primary-foreground" />
          <div className="leading-tight">
            <p className="text-3xl font-extrabold tracking-tight">{ta("name")}</p>
            <p className="mt-1 text-sm text-primary-foreground/60">{ta("product")}</p>
          </div>
        </div>
      </section>

      {/* Form */}
      <section className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-sm space-y-6 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-500">
          {/* Phones and tablets: logo and product name (the brand panel is desktop only). */}
          <div className="flex flex-col items-center gap-3 text-center lg:hidden">
            <WhiteBankMark className="h-auto w-12 text-foreground" />
            <div className="leading-tight">
              <p className="text-base font-extrabold tracking-tight">{ta("name")}</p>
              <p className="text-xs text-muted-foreground">{ta("product")}</p>
            </div>
          </div>

          <div className="space-y-1.5 text-center">
            <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
            <p className="text-sm text-muted-foreground">
              {t(demo ? "description" : "descriptionEmail")}
            </p>
          </div>
          <div className="rounded-2xl border bg-card p-6 shadow-sm">
            <SignInForm mode={demo ? "demo" : "email"} />
          </div>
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
