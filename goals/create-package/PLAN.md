---
type: Plan
title: create-package, plan
description: The order of the create-package work, each step's owner and where it stands.
from: explorations/ideal-architecture
---

# Plan

[SPEC](SPEC.md) holds the objective and the acceptance. Status is one of `todo`, `doing`, `done`.

## Order

| # | Step | Owner | Status |
| --- | --- | --- | --- |
| 0 | Three rounds answered and recorded; this packet | Benjamin, agent | done |
| 1 | The input schema (name, family, layer, kind) and the name and folder it derives; the refusals, with tests | agent | done |
| 2 | The file plan as data, one family at a time, with the fast parity test against a sibling | agent | doing |
| 3 | The empty-shell proof: a slow test generates each family and layer and runs the laws and the type-check on it | agent | todo |
| 4 | Registration: workspaces, `.fallowrc.jsonc`, the two screen lists, then `config-sync` and the install; `--dry-run` | agent | todo |
| 5 | The command on `Root.command.ts`; a real run in a scratch worktree, then `bun run check` | agent | todo |
| 6 | The standard, `CLAUDE.md`, `docs/commands.md`; the pull request | agent | todo |

Not a step, and Benjamin's: merging the pull requests.

## Current blocker

None.

## What the design left unchecked

- Whether `block-files`, `boundaries` and the other laws accept a package holding only `src/internal/identity.ts` and
  one test. Step 3 proves it; a law that refuses is a question for Benjamin, not a template worked around it.
- Where a tooling package goes: `packages/tooling` holds one package today (`tool/cli`), so there is no second
  sibling to copy. Step 2 reads the kind registry and beep-effect's layout and, if they leave a choice, asks.
- The layers a ui-system package may have, read from the existing ones in step 1.
- Whether a new context needs app wiring beyond the dependency (`apps/inventory/src/api/v1`, `App.handlers.ts`): it
  is printed as a next step either way.

## Choices made along the way

- A request is checked whole before anything is read from the tree (`targetOf` in `CreatePackage.rules.ts`): the
  name (small letters and digits, at most four words joined by hyphens, at most 40 characters, so `@beep/identity`
  can spell its accessor), then the family, then its layer or kind. A layer or kind given to a family that takes none
  is refused, not ignored.
- A ui-system package's layers are the two the existing ones carry in `beep.layer`: `review` (`packages/review`) and
  `library` (`packages/ui`).
- A tooling package goes to `packages/tooling/tool/<name>` with `beep.kind` `tool`: the kind registry has only that
  layer for tooling, the one sibling sits there, and beep-effect's layout uses `tooling/tool/` too.
- A ui-system package goes to `packages/foundation/ui-system/<name>`, as SPEC's table says, though the two that exist
  sit at `packages/ui` and `packages/review` (asked under Needs Benjamin in the hand-back).
