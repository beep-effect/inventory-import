---
type: Decision
title: "each UI package opens the kinds other packages read of it, counted at its own step"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/uiPackages.ts
  - packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts
  - packages/tooling/tool/cli/test/Kinds.test.ts
---

[A slice's web package opens the kinds the app reads](2026-11-30-a-slices-web-package-opens-the-kinds-the-app-reads.md):
seven. The other UI packages were left open. Counted on 2026-11-30 for step 6 of
[goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), as import lines from other packages: the client, atoms 89,
browser 52, rules 27, runtime 11; the review region, values 44 and rules 13; the kit, component 53, atoms 35 and 27
lines to files with no ending yet. The app's web folder exports nothing. Asked by dialog, the recommended option
first. He chose the recommended option.

- Question: which kinds do the review region, the client, the kit, the form package and the app's web folder open
  by pattern keys?
- Answer: "What others read, per package (Recommended)": the rule of a slice: each package opens the kinds another
  package reads of it, counted again at that package's own step (8 the kit and the form package, 9 the client, 10
  the review region), where the count becomes its row of `exportedBy`. The app opens nothing. Until its step, a
  package's exact keys stay in the pattern-keys ledger.
- Rationale: one rule for every UI package, and no key opened that nobody reads. Rejected: "The slice's seven only"
  (the review region's 44 value lines and the client's 52 browser lines need re-exports or moves); "Every kind the
  layer holds" (everything of an opened kind is public, and nothing is asked again).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), steps 8, 9 and 10.
- Reverse: fix one set of kinds for every UI package in the registry.
