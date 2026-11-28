---
name: code-review
description: Review the branch diff for conventions, architecture, security and project rules. Use after spec review and manual testing are clean.
---
# Code review

Diff: `git diff main...HEAD`. Cite the rule behind every finding.

- Conventions: ESLint + Prettier configs in each app; strict TypeScript.
- Placement: code sits where AGENTS.md "Where to edit" says, and imports follow
  AGENTS.md "Dependency direction".
- UI: shared components come from shadcn/ui in packages/ui; no other UI library.
- Decisions: nothing breaks an accepted rule in docs/adr/.
- Security: input validated, access checked on the backend, no secrets in logs.
- Errors: RFC 9457 problem details per ADR-003 (stable `code`, field `errors`)
- Tests: real assertions, nothing skipped or weakened.
- Git: branch name, commit messages (`git log main..HEAD`) and PR title follow AGENTS.md
  "Branches, commits and PRs".
- Rules from AGENTS.md.

Output: findings ranked most severe first, each with file:line,
the rule, and a suggested fix. Or "Clean."
