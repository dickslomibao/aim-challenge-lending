import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "../../../../..");
const css = readFileSync(join(root, "packages/ui/src/styles/globals.css"), "utf8");
const layout = readFileSync(join(root, "apps/backoffice/src/app/layout.tsx"), "utf8");
/** The value of a custom property inside the first block whose selector is `selector`. */
const token = (selector: string, name: string) => {
  const block = css.slice(css.indexOf(`${selector} {`));
  return block.slice(0, block.indexOf("}")).match(new RegExp(`${name}:\\s*([^;]+);`))?.[1];
};

describe("Sidebar colours follow the theme (spec backoffice-theme)", () => {
  it("is white in the light theme and ink in the dark theme", () => {
    expect(token(":root", "--sidebar")).toBe("#ffffff");
    expect(token(".dark", "--sidebar")).toBe("var(--wb-ink-900)");
  });

  it("does not force the ink sidebar on the whole app", () => {
    expect(layout).not.toContain("sidebar-ink");
  });
});
