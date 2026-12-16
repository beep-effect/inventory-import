---
type: Decision
title: "The form reads TanStack's store by an override in its own lint config, not a comment"
date: 2026-12-01
state: answered
governs:
  - packages/tooling/tool/cli/test/LintOverrides.test.ts
---

Step 7 of [reference-grade](../../../goals/reference-grade/PLAN.md) removes every comment of ours that turns a check
off. One of them let `@inventory/form`'s `Form.component.tsx` import `useSelector` from `@tanstack/react-form`, the
one exception the atoms rule (`.oxlintrc.atoms.jsonc`) names. Benjamin delegated this decision to the orchestrator
(night of 2026-12-01); the orchestrator chose the recommendation. Benjamin can supersede it.

- Question: where does the form's one exception to the atoms rule live, once no comment may turn a rule off?
- Answer: "Override in the form's config (Recommended)". `packages/foundation/ui-system/form/.oxlintrc.json` has an
  `overrides` entry for `src/Form.component.tsx` that restates the atoms rule's `no-restricted-imports` without its
  `@tanstack/react-form` entry. oxlint replaces a rule's options rather than merging them, so the entry keeps every
  other restriction on that file only because it restates them; `packages/tooling/tool/cli/test/LintOverrides.test.ts`
  holds the restated list equal to the atoms rule's but for that one entry.
- Applied the same way: `@inventory/review`'s tests import `@tanstack/store` to drive the table's store as the table
  does; `packages/review/.oxlintrc.json` restates the rule for `test/**` without `@tanstack/store`, held by the same
  test.
- Rejected: a named exception inside the law that reads the comments (the law would carry one file's lint rule, and a
  second exception would mean editing the law); moving the entry out of the shared atoms rule into every package but
  the form (each package's config would have to remember it).
- Where: `packages/foundation/ui-system/form/.oxlintrc.json`, `packages/review/.oxlintrc.json`,
  `packages/tooling/tool/cli/test/LintOverrides.test.ts`, `silenced:check` (`Laws/Silenced.check.ts`).
- Reverse: put the comment back and name `Form.component.tsx` as an exception in `silenced:check`.
