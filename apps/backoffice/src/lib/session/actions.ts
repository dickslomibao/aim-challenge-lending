"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { SESSION_COOKIE } from "@/lib/api/identity";
import { API_URL } from "@/lib/api/server";

export type SignInResult =
  | { ok: true }
  | { ok: false; code: "invalid_credentials" | "user_inactive" | "too_many_requests" | "unknown" };

/**
 * The browser's address as reported by the proxy in front of this server: the last
 * X-Forwarded-For hop (the one our nearest proxy added; earlier hops are client-supplied).
 * X-Real-IP is used only with TRUST_X_REAL_IP=true, because many proxies append
 * X-Forwarded-For but pass a client-sent X-Real-IP through untouched. Without a proxy in front
 * the address can be forged, which is why the API also caps each account.
 */
async function clientAddress(): Promise<string | undefined> {
  const h = await headers();
  if (process.env.TRUST_X_REAL_IP === "true") {
    const real = h.get("x-real-ip")?.trim();
    if (real) return real;
  }
  const hops = h
    .get("x-forwarded-for")
    ?.split(",")
    .map((hop) => hop.trim())
    .filter(Boolean);
  return hops?.at(-1);
}

/** Email + password → session cookie (ADR-003 R3). The token never reaches browser code. */
export async function signIn(email: string, password: string): Promise<SignInResult> {
  // Forward the browser's address so the API's login limit is per client, not one bucket for
  // every request from this server. The API trusts it only with the shared secret.
  const client = await clientAddress();
  const secret = process.env.INTERNAL_PROXY_SECRET;
  let res: Response;
  try {
    res = await fetch(`${API_URL}/auth/login`, {
      method: "POST",
      cache: "no-store",
      headers: {
        "content-type": "application/json",
        ...(client && secret ? { "X-Forwarded-For": client, "X-Internal-Proxy": secret } : {}),
      },
      body: JSON.stringify({ email, password }),
    });
  } catch {
    return { ok: false, code: "unknown" };
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { code?: string };
    const known = ["invalid_credentials", "user_inactive", "too_many_requests"] as const;
    const code =
      known.find((c) => c === body.code) ??
      (res.status === 400 ? "invalid_credentials" : "unknown");
    return { ok: false, code };
  }
  const { token, expiresAt } = (await res.json()) as { token: string; expiresAt: string };
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    expires: new Date(expiresAt),
  });
  return { ok: true };
}

/**
 * Demo mode is on unless DEMO_LOGIN=off. On: account dropdown + "Test login" line.
 * Off: work email field, no password hint.
 */
export async function isDemoLoginEnabled(): Promise<boolean> {
  return process.env.DEMO_LOGIN !== "off";
}

/** Ends the session and returns to the sign-in page. */
export async function signOut(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
