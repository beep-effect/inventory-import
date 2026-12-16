---
type: Decision
title: Where should typed Effect checks run?
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
answer: Repository checks with upstream adoption
options:
  - Repository checks with upstream adoption
  - Native Oxlint diagnostics from day one
  - Upstream releases only
recommended: Repository checks with upstream adoption
---

## Question

Must each new typed diagnostic be available through Oxlint before it can ship here?

## Answer

Benjamin chose repository checks with upstream adoption. Run local checks through `beep laws`. Retire each duplicate when the pinned upstream diagnostic passes the same fixtures.

## Rationale

Repository checks with upstream adoption let the CLI report a proven defect while a general rule waits for upstream support. That costs a local semantic analysis pass. Native Oxlint diagnostics from day one would give one editor and CI interface but may require maintaining a patched backend. Upstream releases only avoid that maintenance while leaving project-specific coverage dependent on upstream acceptance.

## Revisit

Recheck when the pinned Oxlint plugin API offers type information or a pinned upstream rule passes our positive and negative fixtures.
