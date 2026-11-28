import { timingSafeEqual } from "node:crypto";

import type { ThrottlerOptions } from "@nestjs/throttler";

import { isUsableSecret } from "./auth-secret";

/**
 * Sign-in rate limits (ADR-003 R3). Two limits apply to every POST /auth/login:
 * - `loginAccount`: per account (submitted email) across all addresses, so rotating or forging
 *   addresses cannot get unlimited guesses at one account (LOGIN_ACCOUNT_RATE_LIMIT, default 20).
 * - `login`: per account and client address (LOGIN_RATE_LIMIT, default 10).
 * The client address comes from X-Forwarded-For only when the request carries the backoffice's
 * shared secret (X-Internal-Proxy = INTERNAL_PROXY_SECRET); otherwise it is the connection's own
 * address, which a direct caller cannot forge. A short or placeholder secret is ignored.
 */
type RequestLike = {
  ip?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
};

const header = (req: RequestLike, name: string) => {
  const value = req.headers?.[name];
  return Array.isArray(value) ? value[0] : value;
};

function isTrustedProxy(req: RequestLike): boolean {
  const secret = process.env.INTERNAL_PROXY_SECRET;
  const given = header(req, "x-internal-proxy");
  // A missing, short or placeholder secret (e.g. copied from .env.example) trusts nobody.
  if (!isUsableSecret(secret) || !given) return false;
  const a = Buffer.from(secret);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The client address: forwarded by the trusted backoffice, else the connection address. */
export function clientAddress(req: RequestLike): string {
  if (isTrustedProxy(req)) {
    const forwarded = header(req, "x-forwarded-for")?.split(",")[0]?.trim();
    if (forwarded) return forwarded;
  }
  return req.ip ?? "unknown";
}

/** The submitted email, normalized. Empty when missing (validation rejects it later). */
export function accountKey(req: RequestLike): string {
  const email = (req.body as { email?: unknown } | undefined)?.email;
  return typeof email === "string" ? email.trim().toLowerCase() : "";
}

export function loginThrottlers(): ThrottlerOptions[] {
  const minute = 60_000;
  // Account limit first, so every attempt counts toward it, including ones the
  // per-client limit then blocks.
  return [
    {
      name: "loginAccount",
      ttl: minute,
      limit: Number(process.env.LOGIN_ACCOUNT_RATE_LIMIT ?? 20),
      getTracker: (req) => accountKey(req),
    },
    {
      name: "login",
      ttl: minute,
      limit: Number(process.env.LOGIN_RATE_LIMIT ?? 10),
      getTracker: (req) => `${accountKey(req)}|${clientAddress(req)}`,
    },
  ];
}
