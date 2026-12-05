---
type: Decision
title: "lint:fix repairs the Effect and path imports of the changed files"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes, changed files only"
  - "Yes, plus identity --write"
recommended: "Yes, changed files only"
answer: "Yes, changed files only"
---

Should `lint:fix` run the imports law's mechanical repair, `laws imports --write`, as a step?

I chose yes, over the files it is given: the changed files, or every file with `--full`. It runs first, then oxlint's fixes, then oxfmt, so the format has the last word. An alias such as `import * as Equal from "effect/Equal"` becomes `import * as Eq from "effect/Equal"`, as `docs/standards/effect-imports.md` writes it.

The identity law's `--write` renames declarations, which is too much to do silently on every commit.

To change this rule, record a superseding decision.
