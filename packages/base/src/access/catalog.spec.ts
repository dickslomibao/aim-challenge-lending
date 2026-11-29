import { describe, expect, it } from "@jest/globals";

import { P, PERMISSIONS } from "./catalog";
import { SEED_ROLES } from "./seed";

const catalog = new Set<string>(PERMISSIONS.map((p) => p.key));

describe("permission catalog", () => {
  it("has unique keys with a title and description", () => {
    expect(catalog.size).toBe(PERMISSIONS.length);
    for (const p of PERMISSIONS) {
      expect(p.title.length).toBeGreaterThan(0);
      expect(p.description.length).toBeGreaterThan(0);
    }
  });

  it("puts .view keys at the view level and everything else at manage", () => {
    for (const p of PERMISSIONS) expect(p.level).toBe(p.key.endsWith(".view") ? "view" : "manage");
  });

  it("defines every key the access module checks", () => {
    for (const key of Object.values(P)) expect(catalog.has(key)).toBe(true);
  });
});

describe("seeded roles", () => {
  it("give the Compliance / audit role audit.view and only view permissions; the admin too", () => {
    expect(catalog.has("audit.view")).toBe(true);
    const compliance = SEED_ROLES.find((r) => r.key === "complianceAuditor")!;
    expect(compliance.permissions).toContain("audit.view");
    expect(compliance.permissions.every((k) => k.endsWith(".view"))).toBe(true);
    const admin = SEED_ROLES.find((r) => r.key === "tenantAdmin")!;
    expect(admin.permissions).toContain("audit.view");
  });

  it("only grant catalog permissions", () => {
    for (const role of SEED_ROLES)
      for (const key of role.permissions) expect(catalog.has(key)).toBe(true);
  });

  it("can view every area they can manage (rule E6)", () => {
    for (const role of SEED_ROLES) {
      const keys = new Set<string>(role.permissions);
      for (const key of keys) {
        const [area, action] = key.split(".");
        if (action === "manage" && catalog.has(`${area}.view`))
          expect(keys.has(`${area}.view`)).toBe(true);
      }
    }
  });

  it("never let one role both make and check a booking", () => {
    for (const role of SEED_ROLES) {
      const keys = new Set<string>(role.permissions);
      expect(keys.has("booking.create") && keys.has("booking.check")).toBe(false);
    }
  });

  it("keep at least one role that can manage users", () => {
    expect(
      SEED_ROLES.some((r) => (r.permissions as readonly string[]).includes(P.usersManage)),
    ).toBe(true);
  });
});
