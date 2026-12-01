---
type: History
title: "Step 6, create-package-module: create-package names the first module of a new web or review package"
description: How bun run beep create-package takes --module for a package with module folders, asking the code laws module-folders asks; what the shell writes and why; the one sentence of the law the shell still draws, because which file a new module starts with is open; what was proven by breaking it, and what was not checked.
from: goals/ui-grammar
---

# create-package names a first module, 2026-11-30

Benjamin's decision:
[create-package names a new module package's first module](../../../explorations/ideal-architecture/decisions/2026-11-30-create-package-names-a-new-module-packages-first-module.md).
It follows `laws module-folders` ([its history](2026-11-30-step-6-module-folders.md)), which left the question open:
a web or review shell listed no `beep.modules` and put its one test at `test/Identity.test.ts`, which the law
refuses. This change adds no law. It changes the command (`packages/tooling/tool/cli/src/commands/CreatePackage/`)
and moves two small answers of the law into `Laws/internal/moduleFoldersCode.ts` so both ask one place.

## Which packages take a module

The command asks what the law asks, not a list of its own:

- `hasModuleFolders(ui)` in `moduleFoldersCode.ts` (the layers `web`, `review` and `app`, until now a private list in
  `ModuleFolders.check.ts`, which now calls it), of the UI package `uiPackageOf` makes from the new package's folder
  and the `beep` block its `package.json` will hold (`beepOf`, moved from `CreatePackage.data.ts` to
  `CreatePackage.rules.ts`; `takesModules` there).
- Read that way, of the shells the command offers exactly two have module folders: `--family context --layer web`
  (layer `web`) and `--family ui-system --layer review` (layer `review`, at `packages/foundation/ui-system/<name>`;
  the review region itself sits at `packages/review`, which the command does not make). The other context layers,
  drivers, foundation, tooling and the ui-system library do not. The command makes no app, but `layerOf` reads any
  folder with an `apps/` in its path as an app's (`packages/drivers/apps`, `packages/apps/domain`), and `uiPackages`
  keeps an app only where it has a `src/web/`, which no shell writes. So `takesModules` answers no for layer `app`, as
  the law does for such a package (a review finding, fixed with a test of four `apps` packages).

## The argument

`--module <Module>`, an `effect/cli` option declared as `--layer` and `--kind` are (`Flag.String`, optional).
Schema first: `PackageRequest` gained `module` (an `Option`, its `Encoded` written out), `ContextPackage` and
`UiSystemPackage` gained `module` (a `ModuleName`, an `Option`: none for the other layers), and `BeepMeta` gained
`modules`. `ModuleName` is `S.String.check(S.isPattern(moduleNamePattern), S.makeFilter(isModuleName))` (the pattern, the
law's own, steers generation: a test holds that it generates only names the law accepts), and `isModuleName` is the law's own test of
a name in `beep.modules`, taken out of `listFaults`, which now calls it: one name, no slash, dot or space, never
`values` or `internal`. Each refusal is a sentence, from `targetOf`, before anything is read or written:

- a web or review package with no `--module`: "`--family context --layer web` makes a package with module folders, so
  it needs --module: the folder name of its first module, named for what the person sees there (Notices, Items) ...";
- a name the law refuses: "`--module "values"` cannot name a module's folder, and laws module-folders would refuse it
  in beep.modules: write one name with no slash, dot or space, never values or internal (Notices, Items)";
- any other package with `--module`: "`--family drivers` takes no --module (Stripe): only a package with module
  folders does, a context's web layer and a ui-system review package. Take --module off".

The brief named PascalCase (`Notices`) as a form the law refuses. The law reads no case rule (its history says the
decisions name none), so the command refuses none either; the examples in its sentences are PascalCase.

## What the shell writes

For a web or review package, the files it wrote before, with two changes: its `package.json` writes
`"beep": { …, "modules": ["<Module>"] }` (after `layer`, the order catalog-web and review write), and the identity
test is `test/<Module>/Identity.test.ts`, its import climbing one folder more (`../../src/internal/identity.ts`).
Every other family is unchanged, its test at `test/Identity.test.ts`. `--dry-run` prints the new path, and the
steps after it gain one for these two packages: write the first file of the module in `src/<Module>/`, its tests in
`test/<Module>/`.

**What the shell does not write, and why.** The law refuses a listed module whose `src/<Module>/` holds no file
(`listFaults`), and `src/internal/identity.ts` is not read by it (block-files owns `internal/`). So a shell with only
the identity composer and the test draws one sentence of the law: "`packages/pricing/web/package.json` lists the
module "Prices", but `packages/pricing/web/src/Prices/` holds no file". To pass, the shell must write a source file
into the module's folder. Which kind of file a new module starts with (a table of constants, a component, a screen)
is a product and architecture choice that no decision settles: the decision of 2026-11-29 says a module "holds its
screen, components, atoms, rules and values", not which comes first. It is left for Benjamin. Tried once and undone:
a `src/<Module>/<Module>.data.ts` holding the module's name as a constant passed all 28 laws and the packages'
`check`, `lint` and `test` in the slow test.

## The slow test

`test/CreatePackage.slow.test.ts` runs 28 laws, `module-folders` added (27 before; the five other step-6 laws
already in the base, `atom-names`, `event-props`, `pattern-keys`, `props-types` and `words`, are not in its list,
as they were not before). The web and review packages are made with `--module Prices` and `--module Charts`, and the
temporary repository's app lists `"modules": []`, as the real app does. Its module-folders run sets aside exactly the
one sentence above for each of the two shells and nothing else: any other line fails the test, and a run where the
law passes fails it too, saying the set-aside is no longer needed.

`bun run --cwd packages/tooling/tool/cli test:slow -- test/CreatePackage.slow.test.ts` passed: "Tests 1 passed (1)",
about 21 s on this machine.

## Parity

`test/CreatePackageParity.test.ts` compared top-level keys and script names. It now also compares the `beep` keys
(`beep.family`, `beep.context`, `beep.layer`, `beep.kind`, `beep.modules`), so `modules` is a key the web and review
shells and their siblings (catalog-web `["Notices"]`, review `[]`) both have. No allowed difference was added: every
sibling's `beep` keys equal its shell's.

## Laws before and after

Run on this branch before the change and after it, each the same: `module-folders` 170 files listed, `block-files`
96 files in 34 packages, `pattern-keys` 82 lines of 6 UI packages, `registry-order` OK. No ledger changes and no
source file of a UI package changes.

## What was proven

Each by breaking it once, seeing the tests fail, and restoring it:

- `takesModules` answering false for every package: 13 tests of `CreatePackage.test.ts`, `CreatePackageCommand.test.ts`
  and `CreatePackageParity.test.ts` failed;
- the identity test kept at `test/Identity.test.ts` for a web or review package: 2 fast tests failed, and the slow
  test failed on module-folders' "is a test outside the test folder of a listed module" for both shells;
- `ModuleName` without the law's check: 3 tests failed (the refused names);
- `beep.modules` left out of the manifest: 4 tests failed, the parity of the web and review shells among them;
- `isModuleName` accepting every name: 3 tests of `ModuleFolders.test.ts` and `CreatePackage.test.ts` failed;
- `hasModuleFolders` answering only for `web`: 8 tests failed (the review region in the law's tests, the review
  shell in the command's).

## What was not checked

- Nothing a person sees changes; nothing was looked at on screen.
- `bun run beep create-package` was run only with `--dry-run` in this repository (it printed the paths above and
  left `git status` clean); a real run was made only in the slow test's temporary repository.
- Which file a new module starts with: open, for Benjamin. Until it is answered, a web or review package made by the
  command fails `bun run check` on that one sentence until its module's first file is written.
