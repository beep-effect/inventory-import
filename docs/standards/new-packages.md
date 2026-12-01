---
type: Standard
title: A new package is made by the command
description: A package of an offered family (context, drivers, foundation, tooling, ui-system) is made with `bun run beep create-package`, never by copying a sibling; a package with module folders (a context's web layer, a review package) is made with its first module (`--module`), listed in `beep.modules` with its first test in `test/<Module>/`. Every shell passes `bun run check` with no edit by hand, except that a web or review shell fails `laws module-folders` until its module's first file is written. The command's slow test holds every family to the laws, setting aside that one sentence.
tags: [engineering]
status: draft
---

A new package is made by `bun run beep create-package`, never by copying a sibling's folder and editing it. A copy
brings the sibling's code, its ledgers' lines and its scripts with it, and misses a list it is not in: the workspaces,
fallow's projects, the app's two screen lists, the root's tsconfig references and syncpack's sources. The command
writes the empty shell its family has and puts it in each list, so the new package passes `bun run check` before it
holds a line of its own, a web or review shell excepted until its module's first file is written. A package with
module folders (a context's web layer, a review package) is made with its first module: the command takes its name,
the package lists it and its first test sits in that module's test folder, and the module's first file is the
person's to write (see the end of this standard; goals/create-package; the decisions are rounds one to four in
[the ideal-architecture decisions](../../explorations/ideal-architecture/decisions/), and
[create-package names a new module package's first module](../../explorations/ideal-architecture/decisions/2026-11-30-create-package-names-a-new-module-packages-first-module.md)).

## Which package it makes

| Family | Command | Package | Folder |
| --- | --- | --- | --- |
| A context's layer | `create-package pricing --family context --layer contract\|domain\|host` | `@inventory/pricing-<layer>` | `packages/pricing/<layer>` |
| A context's web layer | `create-package pricing --family context --layer web --module Prices` | `@inventory/pricing-web` | `packages/pricing/web` |
| A driver | `create-package stripe --family drivers` | `@beep/stripe` | `packages/drivers/stripe` |
| A foundation library | `create-package money --family foundation --kind modeling\|primitive\|testing\|typing` | `@beep/money` | `packages/foundation/<kind>/money` |
| A tool | `create-package release-notes --family tooling` | `@beep/release-notes` | `packages/tooling/tool/release-notes` |
| A review package | `create-package charts --family ui-system --layer review --module Charts` | `@inventory/charts` | `packages/foundation/ui-system/charts` |
| A design-system library | `create-package gauges --family ui-system --layer library` | `@inventory/gauges` | `packages/foundation/ui-system/gauges` |

A name is small letters and digits, at most four words joined by hyphens and at most 40 characters. The kernel,
infra, ontology and web-kit have one package each, and the command makes no second; an app is a design of its own,
and the command makes none. Each is refused with the reason, as are a name or folder already taken, a missing or
foreign `--layer` or `--kind`, and a context named as a package or a family's folder. `--module` is asked of a
package with module folders and refused for any other, as is a name `laws module-folders` refuses in `beep.modules`
(no slash, dot or space, never `values` or `internal`; the law asks the same code which packages have module
folders, `hasModuleFolders`, and which names are folder names, `isModuleName`). A refused run writes nothing.

## What it writes and what it leaves to you

- **The shell:** the licence, `package.json`, `tsconfig.json` and `tsconfig.test.json`, `vitest.config.ts`, the
  identity composer `src/internal/identity.ts` and one test that it composes; in a UI package it is the one file
  `internal/` holds (`bun run block-files:check`). The test is `test/Identity.test.ts`; a package with module folders
  lists its first module in `package.json` (`"beep": { …, "modules": ["<Module>"] }`) and puts the test at
  `test/<Module>/Identity.test.ts`. A package with screens (a context's web layer, every ui-system package) adds
  `components.json` and `.oxlintrc.json`. A domain adds the three-project vitest config and a `turbo.json` naming the
  prove and verify inputs, and has no `prove` or `verify` script until its first proof: vitest fails a project that
  matches no file (round four).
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
  - a domain's proof scripts;
  - in a package with module folders, the first file of its module in `src/<Module>/`.

`--dry-run` prints the files, the root edits and the steps after them, and leaves `git status` clean. A package of a
family the command does not offer is a design question for Benjamin, not a copy.

## The check

- `bun run --cwd packages/tooling/tool/cli test:slow` runs `test/CreatePackage.slow.test.ts`. It makes one package of
  every family and layer or kind in a temporary repository, through the command's own task, and runs 28 laws,
  `laws module-folders` among them, `config-sync --check`, the formatter's check, and each package's `check`, `lint`
  and `test` over them.
- A fast test (`test/CreatePackageParity.test.ts`) holds each family's file list and manifest keys (the top-level
  keys, the scripts and the `beep` keys, `beep.modules` among them) equal to a real sibling's, every allowed
  difference named with its reason.
- `test/CreatePackage.test.ts` and `test/CreatePackageCommand.test.ts` prove each refusal from a planted case,
  writing nothing.

A package with module folders lists its modules and every test sits in a module's test folder, so the command names
the first module of a web or review package and puts its test there (`bun run module-folders:check`). The law also
refuses a listed module whose `src/<Module>/` holds no file, and the shell writes none there: which file a new module
starts with is open (goals/ui-grammar, step 6's history of create-package-module), so a web or review shell passes
`bun run check` once the person writes its module's first file, as the command's next steps say. The slow test sets
aside exactly that one sentence for each of the two shells, and fails once a shell writes a file there.

What no check sees: a package made by copying. Its laws still run on it, but nothing says it was copied.
