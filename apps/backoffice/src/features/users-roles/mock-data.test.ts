import { describe, expect, it } from "vitest";

import { mockPermissions, mockRoles } from "./mock-data";
import { permissionKeys } from "./types";

describe("seeded roles and permissions", () => {
  it("catalog matches the permission keys, with view keys at the view level", () => {
    expect(mockPermissions.map((p) => p.key)).toEqual([...permissionKeys]);
    for (const p of mockPermissions) {
      expect(p.level).toBe(p.key.endsWith(".view") ? "view" : "manage");
    }
  });

  it("roles only use catalog permissions", () => {
    const catalog = new Set(mockPermissions.map((p) => p.key));
    for (const role of mockRoles)
      for (const key of role.permissions) expect(catalog.has(key)).toBe(true);
  });

  it("a role that can manage an area can also view it (rule E6)", () => {
    for (const role of mockRoles) {
      for (const key of role.permissions) {
        const [area, action] = key.split(".");
        const viewKey = `${area}.view`;
        if (action === "manage" && permissionKeys.includes(viewKey as never)) {
          expect(role.permissions).toContain(viewKey);
        }
      }
    }
  });
});
