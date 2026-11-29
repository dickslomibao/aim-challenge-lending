import { vi } from "vitest";

import type { PermissionDto, RoleDto, UserDto } from "./api";
import { mockPermissions, mockRoles, mockUsers } from "./mock-data";

type Problem = { status: number; code: string; errors?: { field: string; code: string }[] };

/**
 * In-memory stand-in for the `/api/*` proxy, so component tests run the real queries,
 * mutations and error mapping. `failNext` makes the next write return a problem.
 */
export function installFakeApi() {
  const users: UserDto[] = mockUsers.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    roleKey: u.role,
    approvalLimit: u.approvalLimit,
    status: u.status,
  }));
  const roles: RoleDto[] = mockRoles.map((r) => ({
    key: r.key,
    name: r.key,
    description: "",
    isTemplate: true,
    permissions: r.permissions,
  }));
  const permissions: PermissionDto[] = mockPermissions.map((p) => ({
    ...p,
    title: p.key,
    description: "",
  }));
  let failNext: Problem | null = null;
  const calls: { method: string; path: string; body?: unknown }[] = [];

  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": status >= 400 ? "application/problem+json" : "application/json" },
    });

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input).replace(/^\/api/, "");
    const method = (init?.method ?? "GET").toUpperCase();
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path, body });

    if (method !== "GET" && failNext) {
      const problem = failNext;
      failNext = null;
      return json(problem.status, { type: "x", title: "x", ...problem });
    }
    if (method === "GET" && path === "/users") return json(200, users);
    // The paged form (the users table): filtered and paged like the API.
    if (method === "GET" && path.startsWith("/users?")) {
      const p = new URL(path, "http://test").searchParams;
      const q = p.get("q")?.toLowerCase();
      const page = Number(p.get("page") ?? 1);
      const pageSize = Number(p.get("pageSize") ?? 10);
      const matching = users.filter(
        (u) =>
          (!q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)) &&
          (!p.get("role") || u.roleKey === p.get("role")) &&
          (!p.get("status") || u.status === p.get("status")),
      );
      return json(200, {
        items: matching.slice((page - 1) * pageSize, page * pageSize),
        total: matching.length,
        page,
        pageSize,
      });
    }
    if (method === "GET" && path === "/roles") return json(200, roles);
    if (method === "GET" && path === "/permissions") return json(200, permissions);
    if (method === "POST" && path === "/users") {
      const created: UserDto = { id: `u-${users.length + 1}`, status: "active", ...body };
      users.push(created);
      return json(201, created);
    }
    const match = path.match(/^\/users\/([^/]+)(\/status)?$/);
    if (method === "PATCH" && match) {
      const user = users.find((u) => u.id === match[1]);
      if (!user) return json(404, { status: 404, code: "not_found" });
      Object.assign(user, body);
      return json(200, user);
    }
    return json(404, { status: 404, code: "not_found" });
  });

  vi.stubGlobal("fetch", fetchMock);
  return {
    users,
    calls,
    fetchMock,
    failNext: (problem: Problem) => {
      failNext = problem;
    },
  };
}
