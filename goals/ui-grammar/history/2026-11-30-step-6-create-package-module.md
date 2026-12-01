---
type: History
title: "Step 6, create-package-module: create-package names the first module of a new web or review package"
description: How bun run beep create-package takes --module for a package with module folders, asking the code laws module-folders asks; what the shell writes and why, the module's data file among it (Benjamin's answer of 2026-11-30); the slow test's 35 laws with nothing set aside; what was proven by breaking it, and what was not checked.
from: goals/ui-grammar
---

# create-package names a first module, 2026-11-30

Benjamin's decisions:
[create-package names a new module package's first module](../../../explorations/ideal-architecture/decisions/2026-11-30-create-package-names-a-new-module-packages-first-module.md),
and, answering the question this lane first left open,
[a new module's first file is its data file](../../../explorations/ideal-architecture/decisions/2026-11-30-a-new-modules-first-file-is-its-data-file.md).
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
  folders does, a context's web layer and a ui-system review package. Take --module off";
- a name too long for the module's data file, whose name `<Module>.data.ts` must fit the 255 bytes of one file name
  (`fitsAFileName`, bytes counted, not characters): "`--module "AAA…"` is too long for the module's first file:
  src/AAA…/AAA….data.ts needs a file name of at most 255 bytes, so write a shorter name (Notices, Items)". Without it
  such a name failed on the file system partway through writing the shell.

The brief named PascalCase (`Notices`) as a form the law refuses. The law reads no case rule (its history says the
decisions name none), so the command refuses none either; the examples in its sentences are PascalCase.

## What the shell writes

For a web or review package, the files it wrote before, with three changes: its `package.json` writes
`"beep": { …, "modules": ["<Module>"] }` (after `layer`, the order catalog-web and review write), the identity
test is `test/<Module>/Identity.test.ts`, its import climbing one folder more (`../../src/internal/identity.ts`), and
the module's folder holds its data file, `src/<Module>/<Module>.data.ts`. Every other family is unchanged, its test at
`test/Identity.test.ts` and no data file. `--dry-run` prints both new paths ("would write
packages/pricing/web/src/Prices/Prices.data.ts", run in this repository and in a test), and the steps after it gain
one for these two packages: "write the Prices module's first screen or component in packages/pricing/web/src/Prices/,
beside its data file Prices.data.ts, its tests in packages/pricing/web/test/Prices/, and each further module as a
folder of its own listed in beep.modules".

**The data file, Benjamin's answer.** `laws module-folders` refuses a listed module whose `src/<Module>/` holds no
file, and `src/internal/identity.ts` is not read by it (block-files owns `internal/`). The first build left the file
open, so the shell drew one sentence of the law until a person wrote one. Benjamin chose (dialog, 2026-11-30, the
recommended option): the shell writes `src/<Module>/<Module>.data.ts` holding the module's name as a constant, and a
new web or review package passes `bun run check` untouched. For `--module Prices` of `pricing`'s web layer it is:

```ts
/**
 * The Prices module of the pricing context's web.
 *
 * What the person sees there is built in this folder: its first screen or component beside this file, and its
 * tests in `test/Prices/`.
 *
 * @packageDocumentation
 */

/** The module's name, as the package's `beep.modules` lists it and its folder is named. */
export const moduleName = "Prices"
```

Each line is there for a reason:

- The file and its ending: a module's folder must hold a file for `module-folders`, and a `.data.ts` ("a table of
  constants", `Kinds.schema.ts`) is a kind both the web and the review layer hold (`heldBy`), so `block-files` passes
  it in either; it invents no UI, so `props-types` and `event-props` (and `component-names`, being built beside this lane) have
  nothing to read. Its stem
  is the module's name, as the pilot's `Notices/Notices.data.ts` is.
- The header: `laws module-headers` refuses a source module with no JSDoc header carrying `@packageDocumentation`. It
  says what the folder is for, the words a person reads first.
- `moduleName`: one exported constant, named as the repository's data files name theirs (camelCase values:
  `keptFor`, `catalogKeys`, `accessKeys`). The name is fixed, never built from the module's name, so it is an
  identifier for every name `--module` accepts: the law reads no case rule, and a module may be `prices`, `1st`,
  `Prices-2` or hold a quote, a backslash, a `$` or a backtick. It does not end `Words` (`laws words` would read a
  `...Words` value that is no table as `value-words`) or `Sentence`.
- Its value: the module's name as written, a string literal with `\` and `"` escaped (`literal`; a name `--module`
  accepts holds no line break, so nothing else needs it). A test parses the file with `oxc-parser` for nine odd names
  and reads back one declaration, `moduleName`, holding the name exactly.

The module's test, `test/<Module>/Identity.test.ts`, also imports `moduleName` from the data file and checks it is
the module's name (a fixer's change, after a reviewer's finding). A file nothing imports is dead code to fallow's
pull-request audit, which fails a pull request that adds any: in a scratch clone, a file of this shape in
`packages/catalog/web/src/Notices/` that nothing imported gave "Unused files (1) ... Files not reachable from any entry
point", and the same file imported by a test under `test/Notices/` gave "No issues in 2 changed files". A test parses
the module's test for the nine odd names and reads its import's path back.

The builder's first trial (before the question) used the same file, a constant holding the module's name, and passed
the 28 laws the slow test ran then; this run's slow test passes 34.

## The slow test

`test/CreatePackage.slow.test.ts` runs 35 laws: the 27 it ran before this lane, `module-folders`, which the lane's
first build added, the six other laws of the UI grammar it did not run (`atom-builds`, `atom-names`, `event-props`,
`pattern-keys`, `props-types`, `words`; `block-files` was there already), a reviewer's finding, and
`component-names`, added when the lane was stacked on its pull request (430). The web and review packages are made with `--module Prices` and `--module Charts`, and the temporary
repository's app lists `"modules": []`, as the real app does. Nothing is set aside for the two shells any more: the
lines that held the "holds no file" sentence and failed a clean pass are gone, and `module-folders` passes them clean.

One of the six refused the temporary repository, not the shell: `laws atom-builds` finds the package where
`Atom.family` may be called as the one workspace whose source exports `perKey`, and the temporary repository had none
("no package's source exports perKey, so the law cannot tell where Atom.family may be called"). This repository's is
`packages/client/src/Api.atoms.ts`, whose imports the temporary one does not hold, so its root now carries a stand-in
`packages/client` (a `package.json` of family `web-kit` depending on `effect`, a `tsconfig.json` listed in its
`.fallowrc.jsonc`, and `src/Api.atoms.ts` declaring `perKey` as the client does). No law and no shell file changed
for it.

`bun run --cwd packages/tooling/tool/cli test:slow -- test/CreatePackage.slow.test.ts` passed: "Test Files 1 passed
(1)", "Tests 1 passed (1)", 73 s on this machine under load (23 s in an earlier run), and again after the
fixer's change to the module's test: "Test Files 1 passed (1)", "Tests 1 passed (1)", 23.44 s.

## Parity

`test/CreatePackageParity.test.ts` compared top-level keys and script names. It now also compares the `beep` keys
(`beep.family`, `beep.context`, `beep.layer`, `beep.kind`, `beep.modules`), so `modules` is a key the web and review
shells and their siblings both have. No allowed difference was added there: every sibling's `beep` keys equal its
shell's.

Sources are not compared, the new data file among them. The builder held the shell's module files to every module the
sibling lists, naming the review region's empty list as a difference; a reviewer found that this pinned a fact of the
real repository another pull request can move (a catalog-web module listed without a data file, or the review
region's first module), so the fixer took that check out. The data file is held by `test/CreatePackage.test.ts` and
by the slow test's laws (`module-folders`, `block-files`), not by a sibling.

## Laws before and after

Run on this branch before the change and after it, each the same: `module-folders` 170 files listed, `block-files`
96 files in 34 packages, `pattern-keys` 82 lines of 6 UI packages, `registry-order` OK. The data-file change ran them
again before and after with the same counts, and `words` too (27 files listed). No ledger changes and no source file
of a UI package changes.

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

And for the data file:

- the shell writing no data file: 7 fast tests failed (then: the parity of the web and review shells, the three data-file
  tests, the web dry run and the web write), and the slow test failed on module-folders' "lists the module "Prices",
  but packages/pricing/web/src/Prices/ holds no file" and the same for Charts;
- the constant named `moduleWords`: the slow test failed on `laws words` ("a ...Words value is not a table in a
  .data.ts"), so the slow test runs the laws it now lists;
- the slow test without the `perKey` stand-in: it failed on `laws atom-builds` (seen on its first run, above);
- `literal` writing the name unescaped: the test of odd names failed;
- `fitsAFileName` accepting every name: 2 tests failed (the refusal, and the command's run that writes nothing);
  counting characters instead of bytes: 1 failed (124 `Ü` are 248 bytes);
- the review case's named difference taken off: its parity test failed; the same difference named on catalog-web,
  where none is: its parity test failed (that check was later taken out, see Parity);
- the module's test without its import of `moduleName`: 2 fast tests failed (the module's test text, and the odd
  names' import path).

## What was not checked

- Nothing a person sees changes; nothing was looked at on screen.
- `bun run beep create-package` was run only with `--dry-run` in this repository (it printed the paths above and
  left `git status` clean); a real run was made only in the slow test's temporary repository, so a real package's
  `bun run check` in this repository, with its fallow audit and CI, was not run.
- A module name beyond the nine odd ones tested was not tried on the file system (control characters, names that
  differ only by case on a file system that ignores it).
