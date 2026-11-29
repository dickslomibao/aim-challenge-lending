import { describe, expect, it } from "vitest";

import messages from "../../messages/en.json";
import { dashboard, navigation, shortcuts } from "./navigation";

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
    });
  });
});
