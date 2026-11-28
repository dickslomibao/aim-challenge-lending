import { describe, expect, it } from "@jest/globals";
import { CoreUnavailableError, type CoreProductCatalog } from "@whitebank/contracts";
import type { DataSource } from "typeorm";

import { ProductsService, readCoreTimeoutMs, withDeadline } from "./products.service";

describe("withDeadline", () => {
  it("returns the answer when it arrives in time", async () => {
    await expect(withDeadline(Promise.resolve("core"), 50)).resolves.toBe("core");
  });

  it("rejects with a core timeout when the answer never comes", async () => {
    const hung = new Promise<never>(() => {});
    await expect(withDeadline(hung, 20)).rejects.toEqual(new CoreUnavailableError("timeout"));
  });

  it("passes the core's own error through", async () => {
    const down = Promise.reject(new CoreUnavailableError("outage"));
    await expect(withDeadline(down, 50)).rejects.toMatchObject({ reason: "outage" });
  });
});

describe("readCoreTimeoutMs", () => {
  it("reads a positive whole number of milliseconds, defaulting to 3000", () => {
    expect(readCoreTimeoutMs("250")).toBe(250);
    for (const raw of [undefined, "", "0", "-5", "1.5", "abc"])
      expect(readCoreTimeoutMs(raw)).toBe(3000);
  });
});

describe("ProductsService core lookup", () => {
  const row = {
    code: "PL",
    name: "Personal loan",
    core_product_code: "CORE-PL-01",
    secured: false,
    min_amount: "20000.00",
    max_amount: "500000.00",
    min_tenor_months: 6,
    max_tenor_months: 36,
    channels: ["web"],
    version: 6,
    effective_from: new Date("2026-10-31T16:00:00Z"),
    rates: { A: "1.20" },
  };
  const db = { query: () => Promise.resolve([row]) } as unknown as DataSource;
  const service = (getProduct: CoreProductCatalog["getProduct"]) =>
    new ProductsService(db, { getProduct });

  it("still returns the product when an adapter throws an untranslated error", async () => {
    const product = await service(() => Promise.reject(new TypeError("fetch failed"))).get(
      "tenant",
      "PL",
    );
    expect(product).toMatchObject({
      code: "PL",
      coreProduct: { code: "CORE-PL-01", name: null },
      coreAvailable: false,
      minAmount: "20000.00",
    });
  });

  it("uses the core's name when it answers", async () => {
    const product = await service(() =>
      Promise.resolve({ code: "CORE-PL-01", name: "Core PL" }),
    ).get("tenant", "PL");
    expect(product.coreProduct).toEqual({ code: "CORE-PL-01", name: "Core PL" });
    expect(product.coreAvailable).toBe(true);
  });
});

describe("ProductsService code check", () => {
  it("answers not_found for a code the database cannot hold, without querying", async () => {
    let queried = false;
    const db = {
      query: () => {
        queried = true;
        return Promise.resolve([]);
      },
    } as unknown as DataSource;
    const products = new ProductsService(db, { getProduct: () => Promise.resolve(null) });
    for (const code of ["P\u0000L", "pl", "PERSONAL", "P"])
      await expect(products.get("tenant", code)).rejects.toMatchObject({ code: "not_found" });
    expect(queried).toBe(false);
  });
});
