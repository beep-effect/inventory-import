---
type: Standard
title: A new package is made by the command
description: A package of an offered family (context, drivers, foundation, tooling, ui-system) is made with `bun run beep create-package`, never by copying a sibling, and passes `bun run check` with no edit by hand, except for now a context's web layer and a review package, which `laws module-folders` refuses until they list their modules; the command's slow test holds every family to the laws.
tags: [engineering]
status: draft
---

A new package is made by `bun run beep create-package`, never by copying a sibling's folder and editing it. A copy
brings the sibling's code, its ledgers' lines and its scripts with it, and misses a list it is not in: the workspaces,
fallow's projects, the app's two screen lists, the root's tsconfig references and syncpack's sources. The command
writes the empty shell its family has and puts it in each list, so the new package passes `bun run check` before it
holds a line of its own, a web or review shell excepted for now (see the end of this standard; goals/create-package; the decisions are rounds one to four in
[the ideal-architecture decisions](../../explorations/ideal-architecture/decisions/)).

## Which package it makes

| Family | Command | Package | Folder |
| --- | --- | --- | --- |
| A context's layer | `create-package pricing --family context --layer contract\|domain\|host\|web` | `@inventory/pricing-<layer>` | `packages/pricing/<layer>` |
| A driver | `create-package stripe --family drivers` | `@beep/stripe` | `packages/drivers/stripe` |
| A foundation library | `create-package money --family foundation --kind modeling\|primitive\|testing\|typing` | `@beep/money` | `packages/foundation/<kind>/money` |
| A tool | `create-package release-notes --family tooling` | `@beep/release-notes` | `packages/tooling/tool/release-notes` |
| A design-system package | `create-package charts --family ui-system --layer review\|library` | `@inventory/charts` | `packages/foundation/ui-system/charts` |

A name is small letters and digits, at most four words joined by hyphens and at most 40 characters. The kernel,
infra, ontology and web-kit have one package each, and the command makes no second; an app is a design of its own,
and the command makes none. Each is refused with the reason, as are a name or folder already taken, a missing or
foreign `--layer` or `--kind`, and a context named as a package or a family's folder. A refused run writes nothing.

## What it writes and what it leaves to you

- **The shell:** the licence, `package.json`, `tsconfig.json` and `tsconfig.test.json`, `vitest.config.ts`, the
  identity composer `src/internal/identity.ts` and one test that it composes; in a UI package it is the one file
  `internal/` holds (`bun run block-files:check`). A package with screens (a context's web
  layer, every ui-system package) adds `components.json` and `.oxlintrc.json`. A domain adds the three-project vitest
  config and a `turbo.json` naming the prove and verify inputs, and has no `prove` or `verify` script until its first
  proof: vitest fails a project that matches no file (round four).
- **The registration:**
  - a `workspaces` pattern, only when none covers the folder;
  - the two projects in `.fallowrc.jsonc`, in order, the comments kept;
  - for a package with screens, `screenPackages` in `apps/inventory/vite.config.ts` and an `@source` line in
    `apps/inventory/src/web/index.css`;
  - then the formatter on what it wrote, `config-sync` and `bun install`.
- **Next steps, printed and not edited:**
  - the dependency of each package that imports it;
  - a context's wiring in the app;
  - a CI `--filter` line, only for a job of its own;
  - the `docs/architecture.md` Layout block and the family's table;
  - the description;
  - a domain's proof scripts.

`--dry-run` prints the files, the root edits and the steps after them, and leaves `git status` clean. A package of a
family the command does not offer is a design question for Benjamin, not a copy.

## The check

- `bun run --cwd packages/tooling/tool/cli test:slow` runs `test/CreatePackage.slow.test.ts`. It makes one package of
  every family and layer or kind in a temporary repository, through the command's own task, and runs 27 laws,
  `config-sync --check`, the formatter's check, and each package's `check`, `lint` and `test` over them.
- A fast test (`test/CreatePackageParity.test.ts`) holds each family's file list and manifest keys equal to a real
  sibling's, every allowed difference named with its reason.
- `test/CreatePackage.test.ts` and `test/CreatePackageCommand.test.ts` prove each refusal from a planted case,
  writing nothing.

Not yet true of two shells: a context's web layer and a review package have module folders, and `laws
module-folders` (not among the slow test's laws) refuses the shell's `package.json`, which lists no
`beep.modules`, and would refuse its `test/Identity.test.ts`, a test outside `test/<Module>/`. How the command
writes those two is open (goals/ui-grammar, step 6's history of module-folders).

What no check sees: a package made by copying. Its laws still run on it, but nothing says it was copied.
