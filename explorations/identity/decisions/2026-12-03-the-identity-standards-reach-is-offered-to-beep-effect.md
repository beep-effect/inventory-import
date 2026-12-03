---
type: Decision
title: "the identity standard's reach is offered to beep-effect"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "offered to beep-effect"
  - "own"
  - "offered to the kit"
recommended: "offered to beep-effect"
answer: "offered to beep-effect"
---

Raised by step 1 of [goals/identity](../../../goals/identity/SPEC.md). While the step was built, `main` began to
require a reach on every standard, one of four words
([a reach is one of four words](../../ideal-architecture/decisions/2026-12-03-a-reach-is-kit-offered-to-the-kit-beep-effect-or-own.md)),
and `docs:check` refused `docs/standards/identity.md` with none. The agent sorted it `offered to beep-effect`. He was
asked by dialog, with the recommended option first, and chose it.

- Question: which reach does the identity standard take?
- Answer: "offered to beep-effect (Recommended)". One composer per package, three verbs and a PascalCase literal
  under the npm name is a rule for every Effect codebase, as the new-packages standard is sorted.
- Rationale: the word says where the rule fits, and claims no port: the goal still lists porting the design to
  beep-effect as a non-goal. Rejected: "own" (the package was redesigned here with no upstream, but the rule is not
  about this app) and "offered to the kit" (the kit carries no identity package).
- Reverse: change the one word in the standard's frontmatter and regenerate `docs/map.md`.
- Lands with: step 1 of [goals/identity](../../../goals/identity/PLAN.md).
