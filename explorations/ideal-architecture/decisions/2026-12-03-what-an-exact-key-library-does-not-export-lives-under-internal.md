---
type: Decision
title: "what an exact-key library does not export lives under internal/"
date: 2026-12-03
state: answered
---

Raised by [goals/public-surface](../../../goals/public-surface/SPEC.md), step 4, from
[the census](../research/06-public-surface-census.md). He was asked by dialog, with the recommended option first,
and chose it.

286 files sit outside `internal/` with no key opening them: the CLI 223 and ontology 19 (run as programs),
catalog-domain 36 and usage-domain 4 (pattern-key packages), and 2 in libraries whose keys are exact:
`packages/drivers/openrouter/src/OpenRouter.metrics.ts` and `packages/infra/src/InventoryLocal.stack.ts`.

- Question: is "a file a package does not export lives under `internal/`" a rule outside the UI packages?
- Answer: "Only exact-key libraries (Recommended)". In a library whose keys are exact, a file with no key moves
  under `internal/`. A program (the CLI, ontology, an app) and a pattern-key package are left out of the rule.
- Rationale: in an exact-key library "no key" can only mean private, so the folder should say so; in a program or
  under pattern keys it means something else, and 284 files would move for nothing. Rejected: "Everywhere outside
  UI" and "No rule".
- Lands with: [goals/public-surface](../../../goals/public-surface/PLAN.md): the two files in their families' fix
  lanes (`InventoryLocal.stack.ts` is run by the root's `package.json` by its path, which changes with it), step 13
  for the refusal (`laws internals`, rule `unexported-public`, read only for an exact-key library).
- Reverse: let the law list the files and refuse nothing.
