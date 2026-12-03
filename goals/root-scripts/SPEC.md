---
type: Goal
title: "root-scripts"
description: The root package.json keeps 16 script names; the laws' turbo tasks move to the tooling package, every other command is reached through bun run beep, whose --help carries a description and an example for each command, and a law keeps the list closed.
status: active
from: explorations/ideal-architecture
---

# `root-scripts`

Opened by Benjamin's request of 2026-12-03 and [its decision](../../explorations/ideal-architecture/decisions/2026-12-03-the-root-names-go-in-one-cut-and-the-hook-redirects.md),
without a brief. It follows [`commands-only`](../commands-only/SPEC.md): that goal made every runnable thing a
command; this one stops naming each command a second time at the root.

## Objective

The root `package.json` holds 16 scripts, down from 113: `beep`, `build`, `check`, `check:changed`, `check:full`,
`config-sync`, `db:migrate`, `db:reset`, `dev`, `format`, `lint`, `lint:fix`, `prepare`, `start`, `test`,
`version-sync`. Every other command is reached as `bun run beep <group> <command>`, found by `--help` one level at a
time, and each command's `--help` says what it does and shows one example. `bun run check` runs the same laws, each
with its own turbo cache entry, and refuses a 17th root script.

## Non-goals

- No change to what a command does or what a law refuses. No law is added but the closed list and the help rule.
- No deploy script, and no `db:make-migrations` (no generator exists; building one is its own exploration).
- No skill for the commands.
- The vendored skills under `.agents/skills/`, frozen `DECISIONS.md` files and the packets of goals that are `done` or
  `dropped` keep the old names: they are records.
- The app's and ontology's commands stay in their own CLIs; beep forwards and implements nothing twice.

## Constraints

- `bun run check`, `check:changed` and `check:full` pass at every commit; the laws run are the same set before and
  after each step, shown by the law names each tier prints.
- A cacheable law replays when its inputs are unchanged. A law with caching explicitly disabled runs each time.
- `beep laws --help` stays inside its start-up budget (`test/Startup.test.ts`).
- The names leave the root in one step, the last but one, after nothing live names them.
- Design order holds for new code: schema, then the service, then the implementation.

## Acceptance

- [ ] `jq '.scripts | keys' package.json` prints the 16 names and no other.
- [ ] `bun run check` twice with nothing changed: the second run replays every cacheable law from turbo's cache and executes
      every explicitly uncached law. Changing a tracked file a cacheable law reads re-runs that law.
- [ ] `turbo.json` at the root declares no `//#` law task; `bun run config-sync --check` and `bun run beep docs check`
      pass.
- [ ] A 17th script in the root `package.json` fails `bun run check` with a sentence naming it and the decision file
      it needs (a test adds one and expects the refusal).
- [ ] `bun run beep --help` lists `app` and `ontology`; `bun run beep app db reset --help` and `bun run beep ontology
      write --help` print those CLIs' own help.
- [ ] Every command, flag and argument of the three CLIs has a description, and every command one example; `bun run
      beep docs check` refuses a command without (a test removes one and expects the refusal).
- [ ] `docs/commands.md` is generated from the help text, its paths derived from the tree; no `command:` cell is
      typed by hand.
- [ ] `rg 'bun run <removed name>'` over `CLAUDE.md`, `AGENTS.md`, `README.md`, `docs/`, `.claude/agents/`,
      `.github/`, the non-test source and the packets of `active` goals finds none.
- [ ] In a Claude session, `bun run docs:check` is answered by the Bash hook with "`bun run beep docs check`".
- [ ] `bun run start` serves the production build on localhost:4173, seen in the headless browser: the sample file
      through to the review.

## Decisions

In `explorations/ideal-architecture/decisions/`, all of 2026-12-03:

- [The laws' turbo tasks move to the tooling package](../../explorations/ideal-architecture/decisions/2026-12-03-the-laws-turbo-tasks-move-to-the-tooling-package.md)
- [The root's scripts are a short named list](../../explorations/ideal-architecture/decisions/2026-12-03-the-roots-scripts-are-a-short-named-list.md)
- [No deploy script at the root](../../explorations/ideal-architecture/decisions/2026-12-03-no-deploy-script-at-the-root.md)
- [beep is the one door](../../explorations/ideal-architecture/decisions/2026-12-03-beep-is-the-one-door-to-every-cli.md)
- [--help is the source, and no skill](../../explorations/ideal-architecture/decisions/2026-12-03-help-is-the-source-of-the-commands-documentation.md)
- [The list is closed by a law](../../explorations/ideal-architecture/decisions/2026-12-03-the-roots-script-list-is-closed-by-a-law.md)
- [One cut, and the hook redirects](../../explorations/ideal-architecture/decisions/2026-12-03-the-root-names-go-in-one-cut-and-the-hook-redirects.md)
- [Preserve the existing cache exceptions](../../explorations/ideal-architecture/decisions/2026-12-03-preserve-the-existing-cache-exceptions.md)
