import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import playwright from "eslint-plugin-playwright";
import prettier from "eslint-config-prettier/flat";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Underscore marks a parameter that is intentionally unused (e.g. not-connected stubs).
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
  // Browser tests (Playwright).
  {
    ...playwright.configs["flat/recommended"],
    files: ["e2e/**/*.ts"],
    // guards.test.ts runs on Node's test runner, not Playwright.
    ignores: ["e2e/guards.test.ts"],
  },
  {
    files: ["e2e/**/*.ts"],
    ignores: ["e2e/guards.test.ts"],
    // auth.setup.ts imports Playwright's test as `setup`.
    settings: { playwright: { globalAliases: { test: ["setup"] } } },
    rules: {
      // Playwright fixtures call `use()`, which is not React's hook.
      "react-hooks/rules-of-hooks": "off",
      // These helpers assert on the test's behalf.
      "playwright/expect-expect": [
        "warn",
        { assertFunctionNames: ["expectSidebar", "expectStatus"] },
      ],
    },
  },
  // Last: turn off rules that conflict with Prettier.
  prettier,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".next-e2e/**",
    "test-results/**",
    "playwright-report/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
