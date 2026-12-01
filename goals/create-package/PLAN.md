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
| 2 | The file plan as data, one family at a time, with the fast parity test against a sibling | agent | done |
| 3 | The empty-shell proof: a slow test generates each family and layer and runs the laws and the type-check on it | agent | done |
| 4 | Registration: workspaces, `.fallowrc.jsonc`, the two screen lists, then `config-sync` and the install; `--dry-run` | agent | done |
| 5 | The command on `Root.command.ts`; a real run in a scratch worktree, then `bun run check` | agent | done |
| 6 | The standard, `CLAUDE.md`, `docs/commands.md`; the pull request | agent | done |

Not a step, and Benjamin's: merging the pull requests.

## Current blocker

None.

## Closing note

2026-11-29. `bun run beep create-package <name> --family <family>` is on `main`, in pull request 260 (`75746408`),
after the goal's packet in pull request 228. Every acceptance line in SPEC.md is checked, with the real run written
up below.

What changed. A package is made by the command, never by copying a sibling: its files are a plan read from data, its
registration is the root's lists, `config-sync` and the install, and a refused run writes nothing. The standard is
`docs/standards/new-packages.md`.

What was learned. The laws accept an empty shell of every family and layer, so no template works around one; a
domain's `prove` and `verify` scripts wait for its first proof, since vitest fails on a project with no file.

## The real run (step 5, 2026-11-29)

In this worktree at `84f941b7`, three runs, each exiting 0, then `bun run check` and the cleanup:

```sh
bun run beep create-package pricing --family context --layer domain
bun run beep create-package pricing --family context --layer web
bun run beep create-package stripe --family drivers
bun run check
```

- The domain run wrote 8 files in `packages/pricing/domain` (`package.json`, `LICENSE`, `tsconfig.json`,
  `tsconfig.test.json`, `vitest.config.ts`, `turbo.json`, `src/internal/identity.ts`, `test/Identity.test.ts`). It
  edited `package.json` (adds `"packages/pricing/*"` to workspaces) and `.fallowrc.jsonc` (the two tsconfig paths).
  It formatted 9 files. config-sync wrote 2 places: `.syncpackrc.json` `source` gained
  `packages/pricing/*/package.json`, and the root `tsconfig.json` `references` gained the test project. The install
  ran, and six next steps were printed, the prove and verify scripts among them.
- The web run wrote 9 files, adding `components.json` and `.oxlintrc.json`. It edited `.fallowrc.jsonc`,
  `apps/inventory/vite.config.ts` (`screenPackages`) and `apps/inventory/src/web/index.css` (`@source`), but not the
  workspaces, which `packages/pricing/*` already covered. It formatted 10 files; config-sync wrote 1 place and the
  install ran.
- The drivers run wrote 7 files, edited `.fallowrc.jsonc` only, formatted 7 files; config-sync wrote 1 place and
  the install ran.
- `bun run check` exited 0: 149 of 149 tasks passed, 0 cached, in 9 min 6 s. Each new package ran its `check`, `lint`
  and `test` (1 test each, passed). `fallow-projects` counted 71 projects, each named, and `screens` passed with 4
  packages with screens: the empty web package holds no `.tsx`, so it is not one of them.
- The cleanup removed `packages/pricing` and `packages/drivers/stripe` and checked out the 7 root files the runs had
  changed (`.fallowrc.jsonc`, `.syncpackrc.json`, `apps/inventory/src/web/index.css`,
  `apps/inventory/vite.config.ts`, `bun.lock`, `package.json`, `tsconfig.json`). It then ran `bun install` ("no
  changes") and removed the three workspace links that install left dangling in `node_modules`. After it,
  `git status` was clean.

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
  sit at `packages/ui` and `packages/review` (Benjamin chose this folder: [round four](../../explorations/ideal-architecture/decisions/2026-11-29-create-package-round-four.md)).
- A domain's shell has the three-project vitest config and a `turbo.json` naming the `prove` and `verify` inputs, but
  no `prove` or `verify` script: vitest exits 1 when a project matches no file, so an empty domain with either script
  would fail `bun run check`. Each script comes with the package's first proof, and the command says so as a next step (Benjamin: [round four](../../explorations/ideal-architecture/decisions/2026-11-29-create-package-round-four.md)).
- A web or ui-system shell's `vitest.config.ts` takes the shared `limits`. Tests run once, and tests that wait
  on our clock use `TestClock`.
- The parity test (`test/CreatePackageParity.test.ts`) holds each family to the siblings SPEC names and, where a plain
  one exists, to a second that matches exactly: the drivers to `d1` and `openrouter`, foundation to `csv` and
  `vocabulary`. Each difference it allows is named with its reason, and a named difference that is not one fails it.
- Step 4 was built before step 3: the slow test generates each package through the command's own task, so the
  registration it proves is the one a person gets.
- The command runs the root's formatter (`node_modules/.bin/oxfmt`, what `bun run format` runs) on every file it
  wrote or edited that the formatter reads, so the generated text never has to match the formatter's line breaks by
  hand. The licence and the stylesheet are not passed to it.
- A refusal is a `RepoError` with its sentence, raised before the first write: the request (`targetOf`), a name a
  workspace has, a folder that is there, a context named as a package (`packages/ui`) or as a family's folder
  (`packages/drivers`), and a root file or list it must add to and cannot find. A `--layer`, `--kind` or `--family`
  outside its closed list is refused by `effect/cli` itself, with the values there are.
- The install runs once: `config-sync` runs it when it wrote a `package.json`, and the command runs it otherwise.
- The `.fallowrc.jsonc` edit puts each new path before the first that sorts after it and rewrites only that list, so
  the comments around it stay; the list holds no comment of its own today.
- The slow test (`test/CreatePackage.slow.test.ts`) makes the twelve packages (thirteen since goals/ui-grammar step 7
  added the foundation kind `browser`) in a temporary repository through the
  task, with a stand-in install (a real one would write through the linked `node_modules` into this repository), and
  runs 35 laws (28 until goals/ui-grammar step 6 added the seven UI-grammar laws it did not run, with the web and review
  shells' data file), `config-sync --check`, the formatter's check and each package's `check`, `lint` and `test`. The
  temporary root carries what those laws read of this repository that no new package brings: empty ledgers, the
  assertion ban's settings without this repository's listed files, the unsafe assertion's package, the app's browser
  script and its project, and a stand-in for the client's `perKey`, where `laws atom-builds` lets `Atom.family` be
  called. The `defaults` law's exemptions name this repository's files, so a line saying one is not
  there is set aside, and only that line. A `new Map` planted in the identity template failed it on `laws
  collections`, so it fails on what it should.
- goals/ui-grammar step 7 (2026-11-30) added a fifth foundation kind, `browser`
  ([the decision](../../explorations/ideal-architecture/decisions/2026-11-29-create-package-offers-a-foundation-kind-browser.md)):
  where a package runs is `PackageRuns` (`node`, `browser`, `screens`), read by `runsOf`, in place of the two cases
  of `hasScreens`, which still decides the app's two screen lists. A browser shell has the client's DOM tsconfig
  without `jsx` and with no Node types in its source, and the client's `.oxlintrc.json`; the slow test makes
  `clipboard` of it, so its name does not meet `@beep/browser`'s.
- The standard is `docs/standards/new-packages.md`, listed under "Look up when the task touches it" beside
  "Commands only"; `CLAUDE.md` names the command in "Use what exists before building", and `docs/commands.md` lists it
  after `config-sync`.
