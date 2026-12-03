---
type: History
title: "Step 3, the forwarding groups: beep app and beep ontology"
description: What step 3 built so that bun run beep is the one door to the app's and the ontology's CLIs, in design order, what was seen run, and what was not checked.
from: goals/root-scripts
---

# Step 3, 2026-12-03

Built from [beep is the one door](../../../explorations/ideal-architecture/decisions/2026-12-03-beep-is-the-one-door-to-every-cli.md).
Benjamin's go-ahead for the goal is recorded in [step 1's note](2026-12-03-step-1-words-proof.md).

## In design order

- **Schema** (`packages/tooling/tool/cli/src/commands/Forward/Forward.schema.ts`): `Forwarded`, the CLIs `beep`
  forwards to (`app`, `ontology`); `ForwardTarget`, where one lives (its package folder, its entry, the line `beep
  --help` gives its group); `ForwardFailed`, a forwarded CLI's exit code other than 0, which the CLI has already
  explained, so `Ending.rules.ts` counts it among the failures already said and `beep` exits with that code.
- **Data** (`Forward.data.ts`): the two targets, `apps/inventory` + `cli/src/bin.main.ts` and `packages/ontology` +
  `src/bin.main.ts`. `@beep/repo-cli` imports neither CLI; it starts them, as the boundaries law requires.
- **Service**: none new. The run uses the services the CLI already has, `Repo` and effect's `ChildProcessSpawner`,
  as `lint fix` and `check run` do.
- **Code** (`Forward.task.ts`, `Forward.command.ts`, `Groups.command.ts`): `forward` runs `bun <entry> <words…>`
  from the CLI's package folder (where its `package.json` lines run), standard input, output and error the terminal's.
  The groups table hands every word after `app` or `ontology` on before effect/cli parses any, so `--help` is the
  forwarded CLI's flag. `Root.command.ts` mounts both as commands for `beep --help` and the commands page.

`docs/standards/commands-only.md`, "Run as", now names `bun run beep app <group> <command>` and `bun run beep ontology
<command>` beside each package's own lines. `docs/commands.md` gained the two rows, written from the commands. The
CLI's test inputs (`@beep/repo-cli#test` in `turbo.json`) name both CLIs' sources, which `test/Forward.test.ts` starts.

## What was seen

Run in this worktree:

- `bun run beep --help` lists `app` ("The app's own CLI (apps/inventory/cli): …") and `ontology`.
- `bun run beep app db reset --help` printed the app's own help: "Delete the local database and migrate an empty
  one", usage `inventory db reset [flags]`.
- `bun run beep ontology write --help` printed the ontology's: "Write the generated Turtle files into the package from
  the kernel's vocabulary", usage `ontology write [flags]`.
- `bun run beep app nosuch` printed the app CLI's `Unknown subcommand "nosuch" for "inventory"` once and exited 1.
- `bun run beep app --version` printed `inventory v0.6.1`.

`test/Forward.test.ts` holds the four starts and that `ForwardFailed` adds no words; `test/Startup.test.ts` passes
(the groups table loads the forwarding code only for those two groups).

## Not checked

A long-running forwarded command (`beep app dev https`) and its Ctrl-C were not run here; the child shares the
terminal's input, output and process group, as `check run`'s turbo does. No root name was changed: the root's
`auth:schema`, `ontology:write` and `telemetry` lines stay until step 8's cut.
