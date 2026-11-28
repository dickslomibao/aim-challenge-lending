import { ValidationError } from "@nestjs/common";

import { problems, type ProblemFieldError } from "./problem";

/**
 * ValidationPipe exceptionFactory: turns class-validator errors into a 400 problem with
 * `errors: [{ field, code }]`. The code is the constraint's context code when set, else its name.
 */
export function validationProblemFactory(errors: ValidationError[]) {
  const out: ProblemFieldError[] = [];
  const walk = (list: ValidationError[], prefix = "") => {
    for (const error of list) {
      const field = prefix ? `${prefix}.${error.property}` : error.property;
      for (const name of Object.keys(error.constraints ?? {})) {
        const context = error.contexts?.[name] as { code?: string } | undefined;
        out.push({ field, code: context?.code ?? name });
      }
      if (error.children?.length) walk(error.children, field);
    }
  };
  walk(errors);
  return problems.validation(out);
}
