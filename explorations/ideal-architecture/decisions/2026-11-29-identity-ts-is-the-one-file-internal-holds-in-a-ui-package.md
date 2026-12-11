---
type: Decision
title: "in a UI package internal/ holds identity.ts and nothing else"
date: 2026-11-29
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts
  - packages/tooling/tool/cli/test/BlockFiles.test.ts
  - packages/tooling/tool/cli/test/Kinds.test.ts
---

Left open by [internal/ is no exemption in a UI package](2026-11-29-internal-is-no-exemption-in-a-ui-package.md).
`bun run beep create-package` writes `src/internal/identity.ts` into every package: the package's identity strings,
which a person's stored data and the telemetry names are built from. The domain, contract and host packages keep
theirs. Asked by dialog, the recommended option first. He chose the recommended option.

- Question: what happens to `internal/identity.ts` in a UI package?
- Answer: "It stays, the one file allowed there (Recommended)": in a UI package `internal/` may hold exactly the
  file the generator writes, `identity.ts`, and nothing else; the law says so in those words.
- Rationale: every package has its identity at the same path, the generator does not change, and no identity string
  moves, so nothing a person has stored is touched. Rejected: "A new kind, identity" (a new kind and a change to
  the generator and to every package of the repository).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/SPEC.md).
- Reverse: give the file a kind and move it.
