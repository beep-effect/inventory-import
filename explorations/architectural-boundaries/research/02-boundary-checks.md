---
type: Research
title: Which boundary violations reach the import line?
description: Side-by-side trials of the repository law, Oxlint rules and Fallow zones on context ownership, dependency declarations, wildcard exports and relative paths.
---

# Which boundary violations reach the import line?

Keep `laws boundaries` as the CI authority. Oxlint can give an author earlier feedback for a named import. Generating the forbidden package names from the workspace manifests kept that feedback correct through a rename and a new workspace. The same rule missed both a cross-package relative path and a forbidden declaration with no import. A handwritten restriction also produced a false alarm after a test dependency moved to production.

## What each check saw

Each row is a separate temporary workspace that starts from the same passing control. “Passed” means the check produced zero findings. The manifest-only case has no forbidden source line for an editor to underline.

| Change to the control | Repository law | Handwritten Oxlint override |
| --- | --- | --- |
| Control. Model Worker imports both domains, catalog imports a local file, web loads a view and imports only the type of a port, test imports its dev dependency | Passed, four workspaces | Passed |
| Catalog domain declares and imports `@x/usage-domain/Item.view` | Flagged the declaration and the import | Flagged the import at line 1 |
| Rename usage to `@x/metering` in its manifest and consumers, keeping its folder and context | Flagged both under the new name | Passed |
| Add a finance domain and have catalog declare and import it | Flagged both for finance | Passed |
| Catalog imports the same usage file by relative path, with no dependency declaration | Flagged the cross-package path and suggested using the public export | Passed |
| Catalog declares usage without importing it | Flagged the declaration | Passed |
| Web source imports `test-kit`, declared only in devDependencies | Flagged the source import and explained where to declare it | Flagged the source import |
| Promote `test-kit` to dependencies, keeping that source import | Passed | Still flagged the source import |
| Web loads the domain's `Store.port` through a wildcard export | Flagged the value import and suggested `import type` | Flagged the value import |

The allowed web view and type-only port import accompanied the failing value import. Both checks left those two lines alone. Oxlint matched the public spelling. The law resolved the export and identified the target file kind.

## How to repeat the comparison

Use the repo's Oxlint 1.95.0 and the [boundary CLI implementation](../../../packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts). The fixture is a reduction of the [boundary tests](../../../packages/tooling/tool/cli/test/Boundaries.test.ts). From each fixture root, run `bun <repo>/packages/tooling/tool/cli/src/bin.main.ts laws boundaries` and `<repo>/node_modules/.bin/oxlint apps packages`.

- The root manifest declares workspaces `packages/*/*` and `apps/*`. Create catalog and usage domain packages at `packages/<context>/domain`, a catalog web package, and `apps/model`. Name them `@x/catalog-domain`, `@x/usage-domain`, `@x/catalog-web` and `@x/model-app`. Context packages carry `beep.family: context`, their context name and their layer. Declare workspace dependencies with `workspace:*`.
- Both domains export `./*.view` to `./src/*.view.ts` and `./*.port` to `./src/*.port.ts`. Give each an `Item.view.ts` and catalog a `Store.port.ts` with both a type and a value. The model declares and imports both domains' views. Catalog's `src/Probe.ts` starts with `import "./Item.view"`. The relative-path variant uses `../../../usage/domain/src/Item.view`.
- Catalog web declares catalog domain and a dev dependency named `test-kit`. Its `src/Items.screen.tsx` imports the view and the type of the port. Its `test/control.ts` imports `test-kit`. For the new workspace, use `packages/finance/domain`, context `finance`, name `@x/finance` and the same view export. Switch the catalog probe to the new target and keep the Worker as an allowed consumer.
- Use a root `.oxlintrc.json` with correctness rules off to isolate `no-restricted-imports`. For `packages/catalog/domain/**/*.ts`, set `patterns` to `["@x/usage-domain", "@x/usage-domain/*"]`. For `packages/catalog/web/src/**`, use two pattern objects, `{"group":["test-kit"]}` and `{"group":["@x/catalog-domain/*.port"],"allowTypeImports":true}`. Both overrides use error severity.

For a second pass, regenerate the domain override before each run. Select manifests whose layer is domain and whose context differs from catalog's. Emit each package name and its `/*` subpath pattern. That pass caught the original, renamed and newly added named imports, passed the control, and returned zero findings for the relative and manifest-only cases. This prototype encoded one selection rule from the law. Shipping it independently would leave two places to change the meaning of a forbidden edge.

## Where the author sees the result

On the named violation, the pinned `oxlint --lsp` published an error on line 1 after opening `Probe.ts` over the language-server protocol. Opening the control and the relative-path variant produced empty diagnostic lists. This exercised the server directly. IDE extension setup and a hosted CI run with a candidate rule remain untested.

From a package directory with no nested Oxlint config, `oxlint --quiet src` reported the named domain violation and the test-only dependency in their respective fixtures. Giving web its own config silenced the dependency error. Extending the root config with its repo-relative override glob also produced zero findings in that package invocation. A web-local override scoped to `src/**` restored the error. This matters for the real [catalog web configuration](../../../packages/catalog/web/.oxlintrc.json), which already extends shared configs.

## What Fallow adds

In the isolated fixtures, Fallow 3.52.0 ran `architecture --boundaries --format json` with source files as entries, two zones matching `packages/catalog/domain/**` and `packages/usage/domain/**`, and a rule with `from: catalog` and `allow: []`. It returned one finding for each of the named, renamed and relative imports. All three identified the resolved usage file and line 1 of the catalog probe. It returned zero findings for the passing control and the new finance domain, which had no zone. This measured two explicit zones. Automatic zone discovery and declaration checks were outside that trial.

The existing law caught every forbidden case in the table and accepted the promoted dependency. The next experiment worth doing is to derive one package-local Oxlint override from the law's actual context-permission logic and run it through a real package's lint command and the language server. Check regeneration after a manifest edit, the time it adds, and whether an author sees duplicate messages. Those results would establish whether editor feedback justifies maintaining the integration.
