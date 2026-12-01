---
type: Decision
title: "Invariant moves to @beep/schema"
date: 2026-12-01
state: answered
---

The audit of [the kernel holds shared language only](2026-12-01-the-kernel-holds-shared-language-only.md), file 1.
`packages/kernel/src/Invariant.errors.ts` is the defect of a broken invariant. It names nothing of the business. 50
files in 13 packages import it. Asked by dialog on 2026-12-01. He chose the option the agent recommended.

- Question: where does `Invariant` go?
- Answer: "@beep/schema, local file (Recommended)". The import lines change. Its log tag `Invariant` does not
  change. Its schema name changes root.
- Rejected: `@beep/utils` as a local file. Stays in the kernel.
- Reverse: move the file back and restore the import lines.
