import path from "node:path";
import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    // Logic tests run in node; component tests opt in with `// @vitest-environment jsdom`.
    environment: "node",
    setupFiles: ["./src/test/setup.ts"],
    // Browser tests run with Playwright (pnpm test:ui), never with Vitest.
    exclude: [...configDefaults.exclude, "e2e/**", ".next/**", ".next-e2e/**"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "@whitebank/ui": path.resolve(__dirname, "../../packages/ui/src"),
    },
  },
});
