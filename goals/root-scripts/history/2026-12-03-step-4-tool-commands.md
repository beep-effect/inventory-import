---
type: History
title: "Step 4, commands for the root lines that ran a tool"
description: Each root package.json line that ran a tool with no command, the beep command that now runs it, the shared piece that runs a tool as its line did, what was seen run, and what was not checked.
from: goals/root-scripts
---

# Step 4, 2026-12-03

Benjamin's go-ahead for the goal is recorded in [step 1's note](2026-12-03-step-1-words-proof.md).

## The commands

Each line now calls its command; the root names stay until step 8's cut.

| Root line | Ran | Now `bun run beep …` |
| --- | --- | --- |
| `typecheck` | `turbo run check` | `check types` |
| `proofs` | `turbo run prove verify fold mutants:sample` | `check proofs` |
| `proofs:nightly` | `turbo run prove verify fold explore mutants --force` | `check proofs --nightly` |
| `format:check` | `oxfmt --check` | `laws format` |
| `sort-imports:check`, `sort-imports:fix` | oxlint with `.oxlintrc.sort-imports.jsonc`; `--fix`, then `oxfmt` | `laws sort-imports`, `laws sort-imports --fix` |
| `type-imports:check`, `type-imports:fix` | the same with `.oxlintrc.type-imports.jsonc` | `laws type-imports`, `laws type-imports --fix` |
| `configs:check` | `tsrs -p tsconfig.config.json --noEmit` | `laws configs` |
| `assertions:check` | oxlint with `.oxlintrc.assertions.jsonc`, then `laws assertions` | `laws assertions`, which runs oxlint first |
| `deps:lint` | `syncpack lint` | `deps lint` |
| `deps:outdated` | `syncpack update --check` | `deps outdated` |
| `dev:alchemy` | `ALCHEMY_TELEMETRY_DISABLED=1 alchemy dev packages/infra/src/InventoryDev.stack.ts` | `infra dev` |
| `scratch:serve` | `bun run --cwd scratchpad serve` | `scratch serve` |

## In design order

- **Schema** (`packages/tooling/tool/cli/src/Tool.schema.ts`): `ToolRun`, a tool, its words, the folder it runs from
  and the variables it is given; `ToolFailed`, its exit code other than 0, which `Ending.rules.ts` counts among the
  failures already said.
- **Data** (`Tools.data.ts`): each line's tool, word for word.
- **Service**: none new; `Repo` and effect's `ChildProcessSpawner`, as `lint fix` uses.
- **Code** (`Tool.task.ts`): `runTool` runs the program installed at the root (`node_modules/.bin`), else the one on
  the path, from its folder, the terminal's input and output its own; `runTools` runs several as `&&` did. The two
  turbo commands go through `checkRun`, the check's own runner, so a failure prints the check's summary.

The four rows of the laws that were tool lines (`format:check`, `sort-imports:check`, `type-imports:check`,
`configs:check`) and `dev:alchemy`'s row moved from `CommandsPage.data.ts` to their commands; the new commands carry
rows of their own, and `docs/commands.md` was written again.

## What was seen

In this worktree: `laws format` ("All matched files use the correct format", exit 0), `laws sort-imports`,
`laws type-imports`, `laws configs` (exit 0 each), `laws assertions` (oxlint, then "assertions:check OK", exit 0),
`laws type-imports --fix` (changed no file), `check types -- --filter=@beep/repo-cli` (3 tasks), and `--help` of
`deps outdated`, `infra dev`, `scratch serve`, `check types` and `check proofs`.

`deps lint` exits 1, as `node_modules/.bin/syncpack lint` does on main: `@types/compression` is `1.8.1` in
`packages/patches` and `^1.8.1` elsewhere. That is main's state, not this step's; `deps:lint` is in no check.

## Not checked

`infra dev`, `scratch serve`, `deps outdated` and `check proofs` were not run past `--help` (a stack, a server, the
registry and minutes of proofs); each runs the line's own words, held by `test/Tool.test.ts` for the tools.
