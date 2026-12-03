---
type: History
title: "Step 5, help text: every command, flag and argument of the three CLIs described, every command with an example"
description: The help of the three CLIs is read as data through @beep/cli-help; docs check refuses a command, flag or argument with no description and a command with no example; the check group and its children got their words, and every command its example.
from: goals/root-scripts
---

# Step 5, 2026-12-03

## How beep reads three CLIs' help

`@beep/repo-cli` starts the app's and the ontology's CLIs and never imports them (step 3). Reading their help was a
question for Benjamin, answered by dialog through the orchestrator:
[a CLI's help is read through one shared package](../../../explorations/ideal-architecture/decisions/2026-12-03-a-clis-help-is-read-through-a-shared-package.md).

`@beep/cli-help` (`packages/foundation/primitive/cli-help`, made with `bun run beep create-package cli-help --family
foundation --kind primitive`) holds:

- `HelpTree.schema.ts`: the tree as data (`HelpTree`, `CommandHelp`, `FlagHelp`, `ArgumentHelp`, `ExampleHelp`), the
  example a command's file writes (`CommandExample`), what a tree lacks (`HelpGap`) and its sentence.
- `Walk.rules.ts`: `helpTreeOf`, a pure walk over effect's own `effect/cli/CommandSpec`, the data `--help` renders,
  so no help text is parsed and no CLI is run; `gapsOf`.
- `Mount.command.ts`: the unlisted `help-tree` command, which prints the tree as one line of JSON, and
  `examplesAt(door)`, the `example` and `examples` helpers bound to a CLI's door.

The plan's open question on the example API is settled: `Command.withExamples` takes a function of the command's path,
so an example is written once in the command's file and its line (`bun run beep laws keys`) is made from the CLI's
door and wherever the command is mounted. Each CLI has a `src/Door.data.ts` beside its root: `bun run beep`,
`bun run beep app`, `bun run beep ontology`.

## The law

`docs check` reads `beep`'s tree in its own process and the other two by starting `bun <entry> help-tree` in each
package's folder (`forwardTargets`), decodes them, and refuses each gap with a sentence that names the line and the
call that fills it:

```
docs:check FAIL  `bun run beep keys` has no example: give it one with example from the CLI's Door.data.ts
```

`test/Help.test.ts` holds the refusal (a command without an example, a flag and an argument without a description)
and the whole case; the package's own test holds the walk, the JSON round trip and the gaps. `docs:check`'s inputs
add the app CLI's, the ontology's and the package's source.

## The words

- The `check` group and its eight children had no description, and its eight positional arguments none: each now
  has one, with examples.
- Every command has at least one example.
