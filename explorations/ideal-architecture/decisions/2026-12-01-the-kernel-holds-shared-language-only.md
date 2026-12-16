---
type: Decision
title: "the kernel holds shared language only"
date: 2026-12-01
state: answered
superseded_by:
  - "explorations/alchemy-domain/decisions/2026-12-16-the-projections-shared-code-splits-by-the-kernel-test#The kernel holds only names of the business, or of who acts, that two or more contexts both use"
---

Benjamin said on 2026-12-01: "`kernel` is a `shared kernel` in DDD terms. Not a place that utilities, helpers or
generic modules would go." He named `Wire.schema.ts`, `Text.schema.ts` and `SameOrigin.middleware.ts` as files that do
not belong, and asked that the rule go into the architecture documentation. Asked by dialog on 2026-12-01. He chose
the option the agent recommended.

- Question: what is the test a file must pass to be in `@inventory/kernel`?
- Answer: "Shared language, then audit (Recommended)". The kernel holds only names of the business, or of who acts,
  that two or more contexts both use: ids, `Role`, `Member`, the actor, the agent run, the activity line, access
  refusals, the ERP terms. A technique that reads the same in another product is foundation.
- The audit: each of the other 13 kernel files is checked against the test. Where the answer is not plain, the file
  is one question to Benjamin.
- Rejected: the same sentence with no audit (the document would state a rule that files contradict). "Data only" (no
  middleware, context or port in the kernel), which reverses his answer of 2026-11-18, "Keep it, names unchanged".
- Lands in: `docs/architecture.md`, the row of `packages/kernel/`, and the description in the kernel's
  `package.json`.
- Reverse: delete the test from the document. No file moves back by itself.
