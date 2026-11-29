import { describe, expect, it } from "vitest";

import messages from "../../messages/en.json";
import { sessions } from "../test/render";
import {
  breadcrumbFor,
  dashboard,
  navigation,
  shortcuts,
  visibleNavigation,
  visibleShortcuts,
} from "./navigation";

const allItems = [dashboard, ...navigation.flatMap((g) => g.sections.flatMap((s) => s.items))];

describe("navigation config", () => {
  it("has an English label for every group, section, item and shortcut", () => {
    for (const group of navigation) {
      expect(messages.nav.groups[group.key]).toBeTruthy();
      for (const section of group.sections) {
        expect(messages.nav.sections[section.key]).toBeTruthy();
        for (const item of section.items) expect(messages.nav.items[item.key]).toBeTruthy();
      }
    }
    expect(messages.nav.items[dashboard.key]).toBeTruthy();
    for (const shortcut of shortcuts) expect(messages.nav.shortcuts[shortcut.key]).toBeTruthy();
  });

  it("uses unique, absolute hrefs for menu items", () => {
    const hrefs = allItems.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const href of hrefs) expect(href.startsWith("/")).toBe(true);
  });

  it("points every shortcut at a menu page or a page under one", () => {
    const hrefs = allItems.map((item) => item.href).filter((href) => href !== "/");
    for (const shortcut of shortcuts) {
      const path = shortcut.href.split("?")[0]!;
      expect(hrefs.some((href) => path === href || path.startsWith(`${href}/`))).toBe(true);
    }
  });

  it("opens the New application sheet from the shortcut", () => {
    expect(shortcuts.find((s) => s.key === "newApplication")?.href).toBe("/applications?new=1");
  });

  it("lists Applications under My work, with no separate Applications section", () => {
    const sections = navigation.flatMap((g) => g.sections);
    expect(sections.find((s) => s.key === "myWork")?.items[0]).toEqual({
      key: "applications",
      href: "/applications",
      permission: "application.view",
    });
    expect(sections.map((s) => s.key)).not.toContain("applications");
    expect(allItems.map((item) => item.href)).not.toContain("/applications/new");
  });

  it("lists Users and roles under Configuration", () => {
    const configuration = navigation
      .flatMap((g) => g.sections)
      .find((section) => section.key === "configuration");
    expect(configuration?.items).toContainEqual({
      key: "usersRoles",
      href: "/configuration/users-roles",
      permission: "users.view",
    });
  });
});

/** The visible tree as "group > section: items", for readable expectations. */
const seen = (permissions: readonly string[]) =>
  visibleNavigation(permissions).flatMap((g) =>
    g.sections.map((s) => `${g.key} > ${s.key}: ${s.items.map((i) => i.key).join(", ")}`),
  );

describe("navigation by permission (spec backoffice-navigation)", () => {
  it("Loan officer: Operations and Configuration › Products only, no Oversight", () => {
    expect(seen(sessions.paolo.permissions)).toEqual([
      "operations > myWork: applications, workQueues, approvals",
      "operations > closing: booking, disbursements, bookingExceptions",
      "administration > configuration: products",
    ]);
  });

  it("Tenant admin: Reports, Compliance and Configuration, no Operations", () => {
    expect(seen(sessions.leo.permissions)).toEqual([
      "oversight > reports: originationFunnel",
      "oversight > compliance: auditLog",
      "administration > configuration: products, decisioning, usersRoles, simulatedServices",
    ]);
  });

  it("Operations staff: Marco sees the Operations group only", () => {
    expect(seen(sessions.marco.permissions)).toEqual([
      "operations > myWork: applications, workQueues, approvals",
      "operations > closing: booking, disbursements, bookingExceptions",
    ]);
  });

  it("Configuration links: no Approval matrix or Tenant settings, for anyone", () => {
    const keys = navigation.flatMap((g) => g.sections.flatMap((s) => s.items.map((i) => i.key)));
    expect(keys).not.toContain("approvalMatrix");
    expect(keys).not.toContain("tenantSettings");
    const hrefs = allItems.map((i) => i.href);
    expect(hrefs).not.toContain("/configuration/approval-matrix");
    expect(hrefs).not.toContain("/configuration/tenant-settings");
  });

  it("Link permissions: each link needs the permission the spec names", () => {
    const permissionOf = Object.fromEntries(
      navigation.flatMap((g) =>
        g.sections.flatMap((s) => s.items.map((i) => [i.key, i.permission])),
      ),
    );
    expect(permissionOf).toEqual({
      applications: "application.view",
      workQueues: "application.view",
      approvals: "application.view",
      booking: "application.view",
      disbursements: "application.view",
      bookingExceptions: "application.view",
      originationFunnel: "reports.view",
      auditLog: "audit.view",
      products: "products.view",
      decisioning: "decisioning.view",
      usersRoles: "users.view",
      simulatedServices: "simulators.manage",
    });
    expect(Object.fromEntries(shortcuts.map((s) => [s.key, s.permission]))).toEqual({
      newApplication: "application.create",
      myQueue: "referral.review",
      pendingApprovals: "application.approve",
    });
  });

  it("shows nothing but the Dashboard (kept separately) to a user with no link permission", () => {
    expect(visibleNavigation([])).toEqual([]);
  });

  it("Approver shortcuts: Rina has My queue and Pending approvals, not New application", () => {
    expect(visibleShortcuts(sessions.rina.permissions).map((s) => s.key)).toEqual([
      "myQueue",
      "pendingApprovals",
    ]);
  });

  it("No shortcuts: Leo holds none of their permissions", () => {
    expect(visibleShortcuts(sessions.leo.permissions)).toEqual([]);
  });
});

describe("breadcrumbFor (spec Breadcrumbs)", () => {
  it("Dashboard for the home page", () => {
    expect(breadcrumbFor("/")).toEqual({ kind: "dashboard" });
  });

  it("section and page for a menu page", () => {
    expect(breadcrumbFor("/configuration/users-roles")).toMatchObject({
      kind: "page",
      section: "configuration",
      item: { key: "usersRoles" },
      detail: false,
    });
  });

  it("adds Details for a page under a menu page (a case, a product)", () => {
    expect(breadcrumbFor("/applications/3e5c8527")).toMatchObject({
      section: "myWork",
      item: { key: "applications" },
      detail: true,
    });
    expect(breadcrumbFor("/configuration/products/PL")).toMatchObject({
      item: { key: "products" },
      detail: true,
    });
  });

  it("nothing for a path outside the menu", () => {
    expect(breadcrumbFor("/somewhere-else")).toBeNull();
  });
});
