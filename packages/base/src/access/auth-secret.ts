/** Values that must never be trusted as secrets: our placeholders and the old dev default. */
const PLACEHOLDERS = new Set([
  "change-me-to-a-long-random-string",
  "change-me-to-the-same-random-string-in-both-apps",
  "dev-only-auth-secret-change-me",
  "change-me",
  "secret",
]);

/** A secret is usable when it is at least 32 characters and not a known placeholder. */
export function isUsableSecret(value: string | undefined): value is string {
  const secret = value?.trim();
  return !!secret && secret.length >= 32 && !PLACEHOLDERS.has(secret);
}

/** Used only by automated tests (NODE_ENV=test) when AUTH_SECRET is not set. */
const TEST_SECRET = "test-only-auth-secret-0123456789abcdef";

/**
 * The key that signs session tokens (ADR-003 R3). Refuses a missing, placeholder or short
 * (< 32 characters) secret in every environment except automated tests, so a copied
 * .env.example can never produce tokens anyone could forge.
 */
export function readAuthSecret(env: NodeJS.ProcessEnv = process.env): string {
  const secret = env.AUTH_SECRET?.trim();
  if (!secret && env.NODE_ENV === "test") return TEST_SECRET;
  if (!secret) {
    throw new Error("AUTH_SECRET is not set. Generate one with: openssl rand -hex 32");
  }
  if (!isUsableSecret(secret)) {
    throw new Error(
      "AUTH_SECRET is a placeholder or shorter than 32 characters. Generate one with: openssl rand -hex 32",
    );
  }
  return secret;
}
