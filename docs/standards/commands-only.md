---
type: Standard
title: Commands only
description: Every runnable thing is a command on a CLI's one bin.main.ts, never a .mjs, .sh or .py script, a scripts folder, a .ts file run directly or inline code in a package.json or a workflow; a check refuses every one outside two named exceptions, and an edit hook refuses a new script as it is written.
tags: [effect, engineering]
status: draft
reach: offered to beep-effect
---

Nothing here is run as a loose script. My rule, 2026-11-29: "As we do in beep-effect I want no `.mjs` or `.sh`
scripts to be used where a proper effect/cli tooling module can stand in its place." A script has no typed
arguments, no `--help`, no typed error and no test, the type-check reads it under a profile of its own or not at
all, and the laws that hold the packages apart cannot see what it imports.

It holds for everything we write: the app's tooling, the repository's, a package's, the agent hooks and the steps of
a workflow.

## What to write instead

A command: one `*.command.ts` file made with `effect/cli/Command`, its arguments and flags typed
(`effect/cli/Argument`, `effect/cli/Flag`), its failures tagged errors with a sentence a person can act on, mounted
on the one `bin.main.ts` of the CLI that owns its meaning.

| The command is about | Its CLI | Run as |
| --- | --- | --- |
| The app: its database, its dev server, its build, its browser journeys | `apps/inventory/cli/src/bin.main.ts` | `bun run beep app <group> <command>` from the root, or the app's `package.json` line by its name (`bun run dev:https` in `apps/inventory`) |
| The repository: a rule, a vendored library, a pull request, a workflow's step, an agent hook | `packages/tooling/tool/cli/src/bin.main.ts` (`@beep/repo-cli`) | `bun run beep <group> <command>` |
| One package and nothing else (the ontology's `write` and `reason`) | that package's own `src/bin.main.ts` | `bun run beep ontology <command>` from the root, or the package's `package.json` line |

`beep` is the one door (Benjamin, 2026-12-03:
[beep is the one door](../../explorations/ideal-architecture/decisions/2026-12-03-beep-is-the-one-door-to-every-cli.md)):
`beep app` and `beep ontology` hand every word after the group to those CLIs, unread, so `bun run beep --help` is
the one place to start and `bun run beep app db reset --help` prints the app's own help. Each CLI keeps its
commands; `beep` implements none of them twice.

`@beep/repo-cli` imports no product package for a command; the app's CLI and a package's own may import what a
package exports, never its `internal/` or `test/` folder by a relative path.

A `package.json` line names a command and nothing more: `bun <path>/bin.main.ts <command>`, another line
(`bun run <name>`), or a tool's own binary (`vite build`, `turbo run check`). Lines are joined with `&&` at most.

[The Commands page](../commands.md) is written from the three CLIs' own help and the `package.json` lines, never by
hand: a command's row is its line from the CLI's door with its `--help` description, a `package.json` line's row says
what the command it runs does, and a law's row says what the command its line runs holds. A command's words change
beside the command (`Command.withDescription`, `Command.withShortDescription` for the listing's one line, and an
example from the CLI's `Door.data.ts`); what a line that runs a tool does, and the page's own prose, are in
`packages/tooling/tool/cli/src/commands/Docs/CommandsPage.data.ts`. Then `bun run beep docs commands --write` writes
the page; `bun run beep docs check` refuses a page that is out of date, a law whose line runs no command of a CLI, and a
command, flag or argument with no description or a command with no example (Benjamin, 2026-12-01:
[the page is generated](../../explorations/merge-conflicts/decisions/2026-12-01-commands-page-generated.md); 2026-12-03:
[from the help](../../explorations/ideal-architecture/decisions/2026-12-03-help-is-the-source-of-the-commands-documentation.md)).

A module that other code imports is not a command: what `vite.config.ts` or a test reads is an ordinary `.ts`
module in `src/`, with its role in its filename.

A workflow's step calls a command. Glue of up to 5 lines (a `cd`, a variable, the command) is shell; more than
that, or any JavaScript or Python, is a `beep ci <step>` command, so the step also runs on a workstation.

## The check

`bun run beep laws scripts`, part of `bun run check`, `bun run check:full` and CI. It
refuses four kinds of place:

1. **A script file**, among the files git would commit: a name ending `.mjs`, `.cjs`, `.js`, `.sh`, `.bash`, `.zsh`,
   `.py`, `.d.mts` or `.d.cts`, and any file under a folder named `scripts`.
2. **A `package.json` line that runs a file or inline code through an interpreter**: `node`, `bash`, `sh`, `zsh`,
   `python` or `python3` as a command, `bun` on a `.ts`, `.mjs` or `.js` file that is not a `bin.main.ts`, and
   `node -e` or `bun -e`.
3. **Inline script in a workflow** (`.github/workflows/`): a step that uses `actions/github-script`, a `run:` with
   `node -e`, `bun -e` or `python -c`, and a `run:` block of more than 5 lines, blank lines and comments not counted.
4. **An unlisted script in the root `package.json`**: the root keeps 18 names (`beep`, `build`, `check`, `check:changed`,
   `check:full`, `config-sync`, `db:make-migrations`, `db:migrate`, `db:reset`, `dev`, `format`, `lint`, `lint:fix`, `prepare`, `purge`, `start`,
   `test`, `version-sync`), and every other command is reached as `bun run beep <group> <command>`. A new name needs
   my decision first, as [the list is closed by a law](../../explorations/ideal-architecture/decisions/2026-12-03-the-roots-script-list-is-closed-by-a-law.md) says. A package's own
   `package.json` keeps the names it wants.

**No ledger.** The law opened on 2026-11-29 with a ledger of the places then in the tree, 64 in 35 files; each was
ported to a command (`goals/commands-only`), and the ledger was deleted empty. Every place outside the exceptions
below is refused, in any file.

**The exceptions** are in the law's source, each with its reason, and each is my decision, written in
[the decision log](../../explorations/ideal-architecture/DECISIONS.md) with its date:

| Path | Why it stays |
| --- | --- |
| `.agents/skills/` | Vendored skills, kept as published |
| `apps/inventory/public/theme-init.js` | The browser runs it before the bundle; it cannot be a command |

An agent that believes it needs a script asks me through the dialog; it does not add an exception.

## The hooks

Claude Code's hook on `Write` refuses a new script file before it exists and says what to write: the command file
and the CLI it belongs on. It calls the repository CLI directly; no shell file stands between.

Its hook on Bash (`bun run beep hook bash`) answers a root script that has left `package.json` with the command to run
instead: `bun run docs:check` at the root is refused with exit 2 and the line `bun run beep docs check`
([one cut, and the hook redirects](../../explorations/ideal-architecture/decisions/2026-12-03-the-root-names-go-in-one-cut-and-the-hook-redirects.md)). It answers only at the
root; a package's own script by the same name, run from its folder, passes, and so does a command that changes its
folder first.

## What it does not read

Shell inside a `run:` block of 5 lines or fewer, a `Dockerfile`, and a command typed into a terminal. A file with
none of the endings above that is still a script (a `#!` line and no ending) is not caught.
