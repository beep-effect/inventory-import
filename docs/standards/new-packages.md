---
type: Standard
title: A new package is made by the command
description: A package of an offered family (context, drivers, foundation, tooling, ui-system) is made with `bun run beep create-package`, never by copying a sibling; a foundation package of the kind `browser` gets a DOM project with no Node types and the browser lint; a package with module folders (a context's web layer, a review package) is made with its first module (`--module`), listed in `beep.modules`, its data file `src/<Module>/<Module>.data.ts` holding the module's name and its first test in `test/<Module>/`, which reads that name. No shell needs an edit by hand, and the command's slow test holds every family to the 35 laws it lists.
tags: [engineering]
status: draft
reach: offered to beep-effect
---

A new package is made by `bun run beep create-package`, never by copying a sibling's folder and editing it. A copy
brings the sibling's code, its ledgers' lines and its scripts with it, and misses a list it is not in: the workspaces,
fallow's projects, the app's two screen lists, the root's tsconfig references and syncpack's sources. The command
writes the empty shell its family has and puts it in each list, so the new package passes `bun run check` before it
holds a line of its own. A package with module folders (a context's web layer, a review package) is made with its
first module: the command takes its name, the package lists it, the module's folder holds its data file and its first
test sits in that module's test folder (goals/create-package; the decisions are rounds one to four in
[the ideal-architecture decisions](../../explorations/ideal-architecture/decisions/),
[create-package names a new module package's first module](../../explorations/ideal-architecture/decisions/2026-11-30-create-package-names-a-new-module-packages-first-module.md)
and [a new module's first file is its data file](../../explorations/ideal-architecture/decisions/2026-11-30-a-new-modules-first-file-is-its-data-file.md)).

In a fresh clone, run `bun install --frozen-lockfile` from the repository root before the first
`bun run beep create-package` invocation. The dry run also loads the repository CLI and needs its dependencies.

## Find a public import

For a task or symbol, check the public path against the workspace that will use it. For example,
`JsonCodec.data.ts` has the public name `@beep/config-file/JsonCodec`. The file suffix alone cannot tell
you which path a consumer can import.

```sh
bun run beep docs lookup "config loading events" --package @beep/config-file --caller @beep/xdg
bun run beep docs lookup ConfigEventPayload --package @beep/config-file --caller @beep/xdg --json
```

Both queries should lead to `import { ConfigEventPayload } from "@beep/config-file/ConfigEvent"`.
The purpose comes from the module lead when there is no separate use case. The command reads source and
package declarations without executing the module. It leaves dependencies unchanged.

Use `--from` with a file in the caller workspace when the rule depends on where the import appears.
The app can load the access host on the server. Its browser entry gets an explanation and no import path.

```sh
bun run beep docs lookup AccessLive --package @inventory/access-host --caller @inventory/app --from apps/inventory/src/server/App.layer.ts --limit 1
bun run beep docs lookup AccessLive --package @inventory/access-host --caller @inventory/app --from apps/inventory/src/web/web.main.tsx --limit 1
```

The default is five matches. Use `--limit N` or `--all` to see more. Check the match kind and export list
before importing. Prose can mention a name that the module does not export. A member belongs to its
parent, and a type-only name requires `import type`. If a dependency is missing, check for a cycle before
adding it. An omitted or unrecognized caller gives no assurance that an import is allowed.

## Create or adopt a public module in an existing package

Give the registered workspace name and a file path relative to `src/`, including its extension. Preview first.
These examples assume the first file is missing and the second already exists.

```sh
bun run beep create-package @beep/config-file --public-module ConfigSnapshot.ts --dry-run
bun run beep create-package @beep/config-file --public-module ConfigSnapshot.ts
bun run beep create-package @inventory/access-domain --public-module People/Invite.rules.ts --adopt --dry-run
bun run beep create-package @inventory/access-domain --public-module People/Invite.rules.ts --adopt
```

Creation writes an empty TypeScript module and adds `"./ConfigSnapshot": "./src/ConfigSnapshot.ts"`.
Adoption leaves the source bytes alone. The existing `./*.rules` pattern already exposes
`@inventory/access-domain/People/Invite.rules`, so adopting it again leaves the tree unchanged.
Use `--module` only when creating a package with its first module folder.

The preview shows the proposed import, source and manifest change. If a new kind pattern opens other files,
review every path listed. To approve them, repeat the command without `--dry-run` and add
`--accept-exposure <digest>` using the value printed by that preview. A changed set or changed contents requires a
new preview. Consent cannot open an internal file or forbidden kind. A new UI pattern needs a concrete import
from another workspace. Resolve stale exports and ambiguous aliases before trying again.

A successful write prints the verified import and source. The command checks TypeScript resolution and usage
from a simulated server app, including that a private sibling stays private. A failed verification restores the
original manifest and removes files and directories created by that run. It does not run module code or install
dependencies. Follow the [public surface rules](internals.md) when filling in the new module.

## Check and repair workspace manifests

The creator sets the Git repository, the workspace directory relative to its root and the MIT license.
Write a description that tells a caller when to use the package. Check it again when adding the first
public module or runnable entry. Leave out `homepage` unless you have a product or documentation page.
Open any link you propose and check its destination. The local check validates the URL without fetching it.

```sh
bun run beep manifests
bun run beep manifests --inventory
bun run beep manifests --preview --workspace packages/drivers/d1
bun run beep manifests --write --workspace packages/drivers/d1
bun run beep config-sync --check
bun run beep manifests
```

The first command checks all root workspaces. Inventory lists ownership and concrete export paths, including
files a pattern opens. Review it after adding or moving source files even when the manifest stayed the same.
Preview lists proposed fields and findings that need review. Only `--write` changes files. Give it an exact
workspace directory, repeat `--workspace` for a batch or name a parent such as `packages/drivers` to include
its workspaces. Review the diff and run the check again. Vendor findings belong to the upstream refresh.

A rename, move or removal needs a review of imports and dependency declarations in the affected consumers.
Use [public module creation](#create-or-adopt-a-public-module-in-an-existing-package) to expose a new path.
Config sync still owns derived scripts. The [release procedure](../releasing.md) owns the inventory app
version. Manifest repair leaves versions, dependencies, executable entries and export conditions alone.

## Write the guide with the package

Supply `--description` with one sentence saying when to use the package. The command uses it for both the
manifest description and the opening paragraph of `README.md`. For example, from the repository root run
`bun run beep create-package money --family foundation --kind modeling --description "Represent amounts with their currency." --dry-run`.

Each workspace starts with its exact manifest name as the only H1 and a short purpose paragraph. Keep these
H2 headings once each, in order. Add detail where the reader needs it, including trust assumptions or provenance.

- **Use** shows an import from a public entry, a binary invocation or the app's launch command. Until a package
  exports more than metadata or provides a binary, say it has no public API and show its local `bun run test`.
- **Boundaries** says what belongs elsewhere and what callers must supply or trust.
- **Verify** gives a local check and what it proves. Run commands in the workspace unless the guide specifies
  the repository root with `--cwd`.
- **Related docs** links to the most useful next source, standard or guide.

The root opens with the product outcome and a preview. Its ordered H2 tasks are **Run it**, **Find your workspace**,
**Verify a change** and **Help and security**. Keep operating rules in the agent instructions.

Run `bun run beep docs check` at the root. It checks structure, placeholders, local destinations, example
presence, workspace import paths and Bun script names without running examples. Review meaning, safety and
accuracy in the rendered diff. A script can exist and still be the wrong command for the task.

## Which package it makes

| Family | Command | Package | Folder |
| --- | --- | --- | --- |
| A context's layer | `create-package pricing --family context --layer contract\|domain\|host --description "Define pricing rules."` | `@inventory/pricing-<layer>` | `packages/pricing/<layer>` |
| A context's optional browser store | `create-package catalog --family context --layer local --description "Keep private drafts in a browser worker."` | `@inventory/catalog-local` | `packages/catalog/local` |
| A context's web layer | `create-package pricing --family context --layer web --module Prices --description "Edit prices in the browser."` | `@inventory/pricing-web` | `packages/pricing/web` |
| A driver | `create-package stripe --family drivers --description "Charge cards through Stripe."` | `@beep/stripe` | `packages/drivers/stripe` |
| A foundation library | `create-package money --family foundation --kind browser\|capability\|modeling\|primitive\|testing\|typing --description "Represent amounts with currency."` | `@beep/money` | `packages/foundation/<kind>/money` |
| A tool | `create-package release-notes --family tooling --description "Prepare release notes."` | `@beep/release-notes` | `packages/tooling/tool/release-notes` |
| A review package | `create-package charts --family ui-system --layer review --module Charts --description "Review data as charts."` | `@inventory/charts` | `packages/foundation/ui-system/charts` |
| A design-system library | `create-package gauges --family ui-system --layer library --description "Show measurements."` | `@inventory/gauges` | `packages/foundation/ui-system/gauges` |

The optional `local` layer and the `pglite` driver use the browser project with DOM types and no Node globals in
source. Neither takes `--module`. Existing contexts need no local package. Only the two owners listed in
[TB-4](tables.md#tb-4-drizzle-stays-out-of-contract-domain-kernel-and-web) receive browser database permissions.

A name starts with a letter and is small letters and digits in words joined by single hyphens, at most 40 characters.
The kernel, infra, ontology and web-kit have one package each, and the command makes no second; an app is a design of
its own, and the command makes none. Each is refused with the reason, as are a name or folder already taken, a missing
or foreign `--layer` or `--kind`, and a context named as a package or a family's folder. `--module` is asked of a
package with module folders and refused for any other, as is a name `laws module-folders` refuses in `beep.modules` (no
slash, dot or space, never `values` or `internal`; the law asks the same code which packages have module folders,
`hasModuleFolders`, and which names are folder names, `isModuleName`), and so is one too long to name its data file
(`<Module>.data.ts` in at most 255 bytes). The law reads no case rule, so neither does the command: a lower-case or odd
name is written as given. A refused run writes nothing.

## What it writes and what it leaves to you

- **The shell:** the licence, `package.json`, `tsconfig.json` and `tsconfig.test.json`, `vitest.config.ts`, the
  identity composer `src/internal/identity.ts` and one test that `$I.id("Smoke")` produces the package-qualified name; in a UI package it is the one file
  `internal/` holds (`bun run beep laws block-files`). The test is `test/Identity.test.ts`; a package with module folders
  lists its first module in `package.json` (`"beep": { …, "modules": ["<Module>"] }`), writes the module's data
  file `src/<Module>/<Module>.data.ts` (a header and one constant, `export const moduleName = "<Module>"`, the
  module's name under a name that is an identifier whatever the module is called) and puts the test at
  `test/<Module>/Identity.test.ts`, which also reads `moduleName` from the data file, so fallow's audit reaches the
  file from a test and does not count it as dead code. A package with screens (a context's web layer, every ui-system
  package) adds `.oxlintrc.json`. A foundation package of the kind `browser` runs in the browser
  and has no screens: its `tsconfig.json` has the DOM's types and no Node's (`"types": []`), so its source cannot reach
  a Node global, its `tsconfig.test.json` adds Node's for the tests, its `.oxlintrc.json` is the client's (the browser
  lint and the atoms rule), and it is in neither of the app's screen lists. A foundation package of the kind
  `capability` is a technical capability with behaviour at run time, made under `packages/foundation/capability/`
  with the shell of a package that runs on Node. It may run in any runtime, the Worker included (`@beep/same-origin`
  is one); one whose code uses Node is never imported by Worker or browser code. No law reads that line: a goal that
  ports Node capability packages checks it with its acceptance grep
  ([the decision](../../explorations/ideal-architecture/decisions/2026-12-09-a-capability-package-may-run-anywhere-node-ones-stay-out-of-the-worker.md)).
  A package that runs on Node has two
  projects with the same options, so its `check` type-checks `tsconfig.test.json` alone, one program holding the source
  and its tests; `bun run beep laws boundaries` holds what the source's own program proved (nothing under `src`
  reaches `test`, and no test declares a global or a module the source would see). A browser or screens package keeps
  both programs. A domain adds the three-project vitest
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
  - a public example in the README when the first entry is added;
  - a domain's proof scripts;
  - in a package with module folders, its module's first screen or component in `src/<Module>/`, beside the data
    file, and each further module as a folder of its own listed in `beep.modules`.

`--dry-run` prints the files (the module's data file among them), the root edits and the steps after them, and leaves `git status` clean. A package of a
family the command does not offer is a design question for Benjamin, not a copy.

## The check

- `bun run --cwd packages/tooling/tool/cli test:slow` runs `test/CreatePackage.slow.test.ts`. It makes one package of
  every family and layer or kind (fourteen packages) in a temporary repository, through the command's own task, and
  runs the 35 laws it lists, the UI grammar's laws among them (`atom-builds`, `atom-names`, `block-files`,
  `component-names`, `event-props`, `module-folders`, `pattern-keys`, `props-types`, `words`; a law of it that lands
  later joins the list), `config-sync --check`, the formatter's check, and each package's `check`, `lint` and `test`
  over them. It does not run every task of `bun run check`, nor fallow.
- A fast test (`test/CreatePackageParity.test.ts`) holds each family's file list and manifest keys (the top-level
  keys, the scripts and the `beep` keys, `beep.modules` among them) equal to a real sibling's, every allowed
  difference named with its reason. Sources are not compared, the first module's data file among them: what a
  sibling's modules hold changes as its screens are built, so the data file is held by `test/CreatePackage.test.ts`
  and by the slow test's laws, not by a sibling.
- `test/CreatePackage.test.ts` and `test/CreatePackageCommand.test.ts` prove each refusal from a planted case,
  writing nothing.

A package with module folders lists its modules and every test sits in a module's test folder, so the command names
the first module of a web or review package and puts its test there (`bun run beep laws module-folders`). The law also
refuses a listed module whose `src/<Module>/` holds no file, so the shell writes the module's data file there, the
smallest file of a kind both the web and the review layer hold, which invents no UI. There is no exception: no shell
the command makes needs an edit by hand, and the slow test runs its laws over the web and review shells with nothing
set aside.

What no check sees: a package made by copying. Its laws still run on it, but nothing says it was copied.

## Verifying a domain

When a package changes business records, give the next agent a way to reproduce a bad outcome.
Start with a real example and run the existing suite against the fault first. Record the revision,
what caught it and what passed despite it. If the fault survives, add a test that fails on the
broken behavior and passes on the unchanged implementation.

1. Make the shell with `bun run beep create-package pricing --family context --layer domain --description "Calculate prices before tax."`.
   Add the rules and their tests. Use examples for known failures, properties for families of inputs
   and proofs for invariants the prover can read. A proof of one aggregate leaves the storage adapter
   and its recovery behavior to integration tests.
2. In the package's `test/verification.json`, supply `invariant`, `refusal`, `recovery` and `mutant` as in
   [workflow](../../packages/foundation/modeling/workflow/test/verification.json) or
   [catalog](../../packages/catalog/domain/test/verification.json). Each of the three cases needs a
   failing `example`, the repository-relative `test` file, its exact Vitest `title` without suite
   prefixes and nonempty `inputs` naming source or fixture files. Check the stored result after a
   refusal. Interrupt a write, retry, and count the side effects after recovery. The host test can
   live in a different workspace.
3. Set `mutant` to a key in the package's `mutants/mutants.json`. The
   [workflow example](../../packages/foundation/modeling/workflow/mutants/mutants.json) changes one
   expression and names a test that should catch it. Run `bun run beep mutants packages/pricing/domain --only <key>`.
   The original must pass in a clean copy. A survived mutation, an edit that no longer applies,
   a timeout alone or a test file that cannot load needs repair.
4. From the root run `bun run beep check verification --enroll packages/pricing/domain`. Commit the
   package files and the resulting change to [the registry](../../verification/domains.json).
   The command adds the folder only after the tests and control pass. Recheck all packages with
   `bun run beep check verification`.

The command prints the package, requirement, example, command and title before running the cases.
The test workspace must provide `test`, `prove` for a `.prove.test.ts` file, or `test:slow` for a
`.slow.test.ts` file. An absent case or a skipped one cannot pass on the strength of another test
in that file. The title must appear exactly once across all suites in the file. If you rename a
case, update its declaration too.

For a pull request, CI passes `--base HEAD^1` on the prospective merge. It inventories every
package, rejects lost enrollment, and selects cases when their package, test workspace, dependency,
declared input or checker changes. Unknown files outside a workspace trigger the full run unless
the repository recognizes them as documents. Merge groups and pushes check every enrollment unless
documents alone changed, and the nightly run always does. The ordinary suites and proof jobs still run under their existing selection rules.
