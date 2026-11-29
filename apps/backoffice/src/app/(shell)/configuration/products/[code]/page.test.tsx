// Server page: runs in node, like Next's server (TanStack's isServer is true, so no retries).
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/errors";
import { sessions } from "@/test/render";

const mocks = vi.hoisted(() => ({
  session: { current: null as unknown },
  getProduct: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));
vi.mock("next/navigation", () => ({ notFound: mocks.notFound }));
vi.mock("@/lib/session/server", () => ({
  getSession: async () => mocks.session.current,
  can: (session: { permissions: string[] } | null, permission: string) =>
    !!session?.permissions.includes(permission),
}));
vi.mock("@/features/products/data", () => ({ getProduct: mocks.getProduct }));

import ProductPage from "./page";

const params = (code: string) => ({ params: Promise.resolve({ code }) });

beforeEach(() => {
  mocks.getProduct.mockReset();
  mocks.notFound.mockClear();
  mocks.session.current = sessions.leo;
});

describe("Product page (server)", () => {
  it("renders Next's not-found for a code the API answers 404 to", async () => {
    mocks.getProduct.mockRejectedValue(new ApiError(404, "not_found"));
    await expect(ProductPage(params("XX"))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mocks.getProduct).toHaveBeenCalledWith("XX");
    expect(mocks.notFound).toHaveBeenCalled();
  });

  it("does not call not-found for other API failures (the view shows its error state)", async () => {
    mocks.getProduct.mockRejectedValue(new ApiError(500, "internal"));
    await expect(ProductPage(params("PL"))).resolves.toBeTruthy();
    expect(mocks.notFound).not.toHaveBeenCalled();
  });

  it("loads nothing without products.view", async () => {
    mocks.session.current = sessions.viewer;
    await ProductPage(params("PL"));
    expect(mocks.getProduct).not.toHaveBeenCalled();
  });
});
