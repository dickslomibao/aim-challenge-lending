import { describe, expect, it } from "@jest/globals";

import { validationProblemFactory } from "./validation";

describe("validationProblemFactory", () => {
  it("maps constraints to field errors, preferring the context code", () => {
    const problem = validationProblemFactory([
      {
        property: "email",
        constraints: { isEmail: "email must be an email" },
        contexts: { isEmail: { code: "email_invalid" } },
        children: [],
      },
      {
        property: "name",
        constraints: { isNotEmpty: "required" },
        children: [],
      },
    ]);
    expect(problem.getStatus()).toBe(400);
    expect(problem.code).toBe("validation");
    expect(problem.errors).toEqual([
      { field: "email", code: "email_invalid" },
      { field: "name", code: "isNotEmpty" },
    ]);
  });
});
