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

  it("points every shortcut at a page that is also in the menu", () => {
    const hrefs = new Set(allItems.map((item) => item.href));
    for (const shortcut of shortcuts) expect(hrefs.has(shortcut.href)).toBe(true);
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
