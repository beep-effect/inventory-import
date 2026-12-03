---
type: Research
title: "Lane 05: how a rule is enforced here, and what un-vendoring @beep/identity means"
description: "The anatomy of one law end to end, the identity rules a law could check with the existing machinery, what create-package writes today, and the mechanical cost of taking @beep/identity off beep-effect's vendor sync, measured by running the laws over an owned copy."
from: explorations/identity
---

# Lane 05: enforcement machinery and un-vendoring

Measured on branch `identity/exploration` at `5cb68a62` on 2026-12-03. Every count says how it was made. "Owned code"
means `apps/` and `packages/` without the four hash-locked kit packages (`packages/foundation/primitive/types`,
`packages/foundation/modeling/{identity,schema,utils}`), `node_modules`, `.claude/worktrees` and `.scratch`. Two
throwaway censuses were run from outside the repository with the repository's own `oxc-parser` 0.161.0; they are
described where their numbers are used and were not committed.

## Summary

- A law is one `*.check.ts` file plus, for syntax, one `internal/*Code.ts` reader on `oxc-parser`. It is registered
  in three places (a `Command` in `Laws.command.ts`, a turbo task, a script line) and found by `bun run check` and
  `check:changed` through `rootLaws()`; no registry lists laws. The cheapest template is a `ListedSpec`
  (`Laws/internal/listed.ts:64`): a per-file `offsets` function, an optional ledger and named exceptions.
- No identity rule exists today. `laws internals` reports `no-identity` (16 workspaces) but refuses nothing, and
  Benjamin decided on 2026-12-03 that no law requires `identity.ts`.
- The Effect language service's `deterministicKeys` is on as an error, but it checks only a `Context.Service` (or
  tag) whose key is a **string literal**. A key built by the composer (`$I\`AuditTrailStore\``) is invisible to it.
  The configured `keyPatterns` have no `error` or `taggedClass` target, so errors and tagged classes are not checked.
- The composer's root and the package name disagree by construction: `@inventory/access-domain` composes
  `@beep/inventory/access/domain/...`. A rule "root equals `package.json` name" fails in every product package today.
- Un-vendoring is mechanically small in the sync tooling (one `KitPackage`, one entry, one test list, an
  `allowedOutside` change) but large in the laws: run over an owned copy, `@beep/identity` meets about 264 places in
  13 laws, all of which refuse new places with no ledger room for a newly read file. The two other vendored
  packages that import it, `@beep/schema` and `@beep/utils`, need 4 modules and 6 members kept exactly.

## Part A. Laws

### The anatomy of one law: `waits`

`waits:check` is a mid-sized syntax law with a ledger, named exceptions and the hashed-kit exemption, so it shows
every part a new identity law would have.

| Part | Where | What it holds |
| --- | --- | --- |
| The law | `packages/tooling/tool/cli/src/commands/Laws/Waits.check.ts` | Header stating what is refused and what is not read (lines 1-24); `waitsLedger` (58); `waitsExceptions`, each Benjamin's (76); the finding union `WaitsFinding` as an `S.TaggedUnion` annotated through the composer (90); `waitsSentence`, one line a finding with "what to write instead" (163); the runner `waits` (239), which reads `hashedKitFiles()` (246) to leave the kit out |
| The reader | `Laws/internal/waitsCode.ts` | `readWaits` (144): `parsedAs` from `tryCode.ts` (oxc-parser `parseSync`, `tryCode.ts:568`), `nodesOf` to walk, `linesOf` to turn an offset into a line, `LawRead.Read` or `LawRead.Stopped` when the file cannot be parsed |
| The kit exemption | `Laws/internal/kit.ts:29` | `hashedKitFiles`: every `files[].path` of each `vendor.json` under `packages/foundation/` |
| The ledger | `Laws/internal/ledger.ts` | `ledgers/<law>.json` in each package, a number a file, compared with the ledger where the branch left main; only falls |
| Registration | `Laws.command.ts:1107` and `:1271` | `waitsCommand` with `Command.withDescription` and a `CommandsRow` annotation (the row of the generated `docs/commands.md:162`); the subcommand list is in name order |
| Script | `package.json:129` | `"waits:check": "bun packages/tooling/tool/cli/src/bin.main.ts laws waits"` |
| Turbo task | `turbo.json:1164` | `//#waits:check` with its inputs; after root-scripts step 2 it moves to `packages/tooling/tool/cli/turbo.json` and `packages/tooling/tool/cli/package.json`, as `words:check` already has (`packages/tooling/tool/cli/package.json:22`) |
| Found by the check | `Check/CheckLaws.command.ts:39` | `rootLaws()` reads every `//#` task of the root `turbo.json` and every own task of the tooling package's `turbo.json`; `check run --tier` and `check changed` (`CheckChanged.command.ts:57`) run all of them, always whole |
| Test | `packages/tooling/tool/cli/test/Waits.test.ts` | 14 cases (`rg -cE '^\s+it(\.[a-z]+)?\(' test/Waits.test.ts`); a git tree per case from `test/support/tree.ts` (`inTree`, `onMain`), exact sentences asserted |
| Laws page | `docs/laws.md:219` | One bullet: rule, decision, check name, what it does not see, ledger state |
| Standard | `docs/standards/engineering.md:70` | The rule with its check named |

Two lighter templates exist. A `ListedSpec` (`Laws/internal/listed.ts:64`, used by `LoopLaws.check.ts:37` and
`:52`, `Shapes`, `ShapeRules`, `Failures`, `IdiomRules`, `Collections`) is only `check`, `rule`, `instead`, `ledger`,
`leftOut`, `leavesHashedKit`, `offsets(program, { file, source })` and `exceptions`; the runner, sentences and ledger
handling are shared. A package-level law (`Internals.check.ts`, `Boundaries.check.ts`) reads each workspace's
`package.json` and file list, which a rule about `identity.ts` versus `package.json` needs.

In-session feedback has a precedent: `bun run beep hook shapes`, `hook defaults` and `hook idioms` run a law on the
file just edited from `.claude/settings.json` (`docs/laws.md:76-86`).

### Identity-related enforcement that exists today

- `laws internals`, rule `no-identity` (`Laws/internal/internalsCode.ts:567-580`): a workspace with code under `src/`
  and no `src/internal/identity.ts`. It is a report only until public-surface step 13 (`Internals.check.ts:1-8`), and
  the decision `explorations/ideal-architecture/decisions/2026-12-03-identity-ts-is-the-generators-and-no-law-requires-it.md`
  says step 13 drops the rule. Run (`bun packages/tooling/tool/cli/src/bin.main.ts laws internals --rule no-identity`):
  "no-identity: 16 (4 vendored)". The 12 owned ones are `apps/inventory`, `apps/model`, the four `packages/catalog/*`,
  `packages/client`, `test-throw`, `unsafe-assert`, `packages/foundation/ui-system/ui`, `packages/tooling/tool/cli`
  and `packages/usage/domain`.
- `block-files:check`: in a UI package `src/internal/` holds `identity.ts` and nothing else (`Kinds.schema.ts:1001`,
  `isUiIdentity`; decision `2026-11-29-identity-ts-is-the-one-file-internal-holds-in-a-ui-package.md`).
- Nothing checks that an identifier, a service key or a domain block comes from a composer.

A correction for the decision of 2026-12-03: it says `packages/catalog/domain` "takes its composer from
`@beep/identity/packages` directly". It does not. `rg -l '@beep/identity|internal/identity|\$I\b' packages/catalog/domain/src`
finds no file, and the same holds for the other 11 owned workspaces without `identity.ts`: they use no composer at all.

### The Effect language service: what `deterministicKeys` can enforce

`tsconfig.base.json:42-124` loads `@effect/language-service` (here `@effect/tsgo` 0.74.1, run by `tsrs`) with
`"deterministicKeys": "error"` (line 124), `keyPatterns` with two entries, `service` and `custom`, both
`"pattern": "default"`, `"skipLeadingPath": ["src/"]` (lines 82-93), and `"extendedKeyDetection": false` (line 95).
From the rule's source (`effect-tsgo:internal/rules/deterministic_keys.go`, `internal/keybuilder/keybuilder.go`, read
at `b095f822`):

- It visits class declarations that extend `Context.Service`, `Context.Tag`, `Effect.Service` (service target),
  `Data.TaggedError` or `Schema.TaggedError` (error target), `Schema.TaggedClass`, `Data.TaggedClass`,
  `Schema.TaggedRequest` (taggedClass target; for Schema the checked literal is the tag). The custom target needs
  `extendedKeyDetection`.
- It acts only when the key argument is a string literal (`KeyStringLiteral`); anything else returns no match.
- The expected key is `<package.json name>/<directory under the package, less src/>/<file stem>`, plus
  `/<ClassName>` when the stem differs from the class name. A target with no pattern yields an empty key and no check.
- Patterns offered: `default`, `package-identifier`, `default-hashed`, `identifier`. No pattern can express "the
  module's composer", and none reads a template call.

So the rule is live and holds the 29 source and 31 test `Context.Service` classes whose key is a literal (census
below), for example `apps/inventory/cli/src/App.service.ts:215`,
`"@inventory/app/cli/src/App.service/App"`, which is exactly the default formula for package `@inventory/app`. It
cannot see the 30 source services keyed `$I\`Name\``, and those keys do not follow its formula:
`packages/access/domain/src/Activity/AuditTrailStore.port.ts:25,46` composes
`@beep/inventory/access/domain/Activity/AuditTrailStore/AuditTrailStore`, where the formula would give
`@inventory/access-domain/Activity/AuditTrailStore.port/AuditTrailStore`. Turning on the `error` and `taggedClass`
targets would check literal tags of the 53 source `S.TaggedError` calls written with a literal, not the composer
forms. `extendedKeyDetection` matches a string literal argument whose parameter carries an `@effect-identifier` JSDoc
tag; a redesigned composer whose methods take the name as such a parameter (`$I.service("Name")`) could be checked by
it, but the expected key would still be the deterministic formula, not the composer's output.

### A census of identity positions in owned code

Census 1 (an oxc walk of every `.ts`/`.tsx` git lists under `apps/` and `packages/`, classifying the name argument of
each builder; "TaggedTemplate" is a composer call `$I\`Name\``):

| Position | Source: composer | Source: string literal | Tests: composer | Tests: literal |
| --- | --- | --- | --- | --- |
| `Context.Service<…>()(key)` | 30 | 29 | 8 | 31 (+1 member) |
| `Context.Reference(key)` | 1 | 9 | 0 | 0 |
| `S.Class<…>(identifier)` | 60 | 2 | 0 | 1 |
| `S.TaggedError<…>(…)` | 59 | 53 (literal tag, mostly with `()` and no identifier) | 2 | 35 |
| `@alchemy.run/domain` blocks (`Domain.Model`, `Aggregate`, `Command`, `Event`, `Rejection`, `Api`, `View`, `Query`, `Projection`, `Saga`, `Policy`, `Stream`) | 0 | 102 | 0 | 108 |
| `S.annotate({ identifier })` | | 43 | | 6 |

The composer's own calls in owned and vendored-consumer code (`rg -o --no-filename '\$[A-Za-z]*I[d]?\.(annote|annoteSchema|annoteError|annoteKey|create|compose|make)\b'`
over `apps packages`, the identity package excluded): `annoteSchema` 1,284, `create` 458, `annote` 92, `annoteError`
65, `compose` 30, `annoteKey` 17, `make` 9.

The domain blocks: 79 non-test files declare one (`rg -l 'Domain\.(Model|Aggregate|…)\('`), 69 in
`packages/catalog/domain`, 8 in `packages/usage/domain`, 2 in tooling; none of the 77 in the two domains imports a
composer, and neither domain has `identity.ts`. `Domain.Model`'s last argument is `Annotations`
(`@alchemy.run/domain/src/Annotations.ts`): `description` and `httpApiCacheControl`, an interface "you can augment".
It has no identifier key, so a composer annotation for a block needs a module augmentation or a composer method that
returns `{ description }` and records the identity elsewhere.

Census 2 (an oxc walk of owned non-test source, `packages/patches` excluded, comparing each name with the nearest
enclosing `const` or `class`):

| Name | Equals the declaration | Last segment equals | Differs |
| --- | --- | --- | --- |
| `identifier: "…"` literal | 331 | 12 | 47 |
| `$I.annoteSchema("…")` | 1,192 | | 14 |
| `$I.annote("…")` | 77 | | 6 |
| `$I.annoteError("…")` | 53 | | 0 |
| `$I\`…\`` | 152 | | 0 |

Hand-written `identifier:` keys per workspace (`rg -c '\bidentifier: '`, source and tests): `packages/catalog/domain`
174, `packages/catalog/contract` 149, `packages/patches` 28, `packages/catalog/web` 16, `packages/catalog/host` 13,
every other workspace 10 or fewer. Some literals already imitate the composer by hand:
`packages/catalog/host/src/internal/importLists.ts:47` writes `@beep/inventory/catalog/host/internal/importLists/ListName`.
Many of the "differs" rows are checks named for what they check (`packages/foundation/modeling/xlsx/src/XlsxCell.schema.ts:87`,
`"XmlSafe"` in `xmlSafe`; `packages/access/host/src/Auth.config.ts:60`, `"NonBlankSecret"` in `nonBlankCheck`), so
"the name equals the declaration" cannot be a blanket rule.

The local composer's segment against its file: of the 386 `const $I = $X.create("…")` lines in owned code
(`rg '^const \$I = \$[A-Za-z]+\.create\("([^"]+)"\)'`), 25 are in tests; of the 361 in source, 107 equal the path
under `src/` with its kind ending (`internal/plan`), 65 equal it without the ending
(`packages/ontology/src/ReasonMachine.service.ts`, `"ReasonMachine"`), 17 share only the last segment
(`packages/access/contract/src/People/values/Person.value.ts`, `"People/Person"`) and 172 differ, many of them in the
CLI, whose segments name an older file (`Laws/Waits.check.ts:56`, `"commands/Laws/Waits.rules"`).

### Candidate rules and their cost with the existing machinery

| # | Rule | Reader needed | Difficulty | Today's places (from the censuses) | Autofix |
| --- | --- | --- | --- | --- | --- |
| 1 | Every `S.Class`, `S.TaggedError`, `S.Opaque`'s struct and `.annotate` identifier comes from the module's composer | Syntax, per file (`ListedSpec`) | Low: match the builder's name argument, accept a tagged template or `$X.annote*` whose object is a composer binding | 2 `S.Class` literals, about 390 `identifier:` literals, the `S.TaggedError` literal tags (53) if a composer identifier is required there | Yes for literal identifiers when the module has a composer: replace `"X"` with `$I\`X\`` or move to `$I.annote("X", …)`; needs a decided spelling. Not for the 12 workspaces without a composer until they have one |
| 2 | Every `Context.Service` and `Context.Reference` key comes from the composer | Syntax, per file | Low | 29 + 9 in source, 31 in tests | Yes, mechanical, but every key string changes unless the composer reproduces it; `deterministicKeys` then stops checking those classes |
| 3 | The local composer's segment equals the file's module name | Syntax plus the file path, per file | Low once the mapping is decided (with or without the kind ending, folders) | 172 of 361 differ, 17 more by folder only | Yes: rewrite the `create("…")` argument from the path; every identifier under it changes |
| 4 | Every package has `src/internal/identity.ts` whose root equals its `package.json` name | Package level, like `Internals.check.ts`; evaluating the composer chain needs a fixed syntactic form or the type checker (the composer's type carries the string, `IdentityComposer<"@beep/repo-cli">`, `packages.ts:685`) | Medium | 12 owned workspaces lack the file; every product package's root is `@beep/inventory/<context>/<layer>` against `@inventory/<context>-<layer>` (`CreatePackage.rules.ts:284` and `:359`) | Partly: `create-package` already writes the file; a fix can write it for a workspace without one. Changing roots changes every identity string |
| 5 | No hand-written `"@inventory/…"` or `"@beep/…"` identity literal outside `identity.ts` | Syntax, per file, restricted to identity positions | Low if scoped to positions; a raw-string ban is noisy: 207 `@inventory/` and 137 `@beep/` non-import literals exist (`rg '"@inventory/[A-Za-z0-9/_.-]+"' apps packages`, imports filtered), many of them package names in tooling | The `identifier:` and key literals above | Same as 1 and 2 |
| 6 | Every `@alchemy.run/domain` block carries a composer annotation | Syntax, per file, over the block builders `blocksCode.ts` already reads | Low to read; the annotation itself does not exist yet | 102 source blocks in 77 files, none annotated | Yes once the method exists: wrap the third argument |
| 7 | A name is not written twice disagreeing (class name, tag, identifier) | Syntax, per file | Medium: the census shows legitimate differences (checks, `XData` shapes, `Instant` vs `InstantYear`) | 47 + 14 + 6 + 1 | No: which name wins is a person's choice |

Ledger or not: every ledger "only falls" and is compared with main's (`docs/laws.md:261-310`); a law of several rules
can rise once for a rule added later, by that rule's places only (`.reads.json`). Benjamin rejected "required in new
packages only" for `identity.ts` as "one more ledger" (decision of 2026-12-03). Several laws carry no ledger by
decision (`collections`, the idiom rules, shape rules after their sweep, `docs/laws.md:101,153,195`). A ledgered law
is ledgered per package (`explorations/merge-conflicts/decisions/2026-11-29-ledgers-per-package.md`). The tracked
ledgers today (`git ls-files | grep /ledgers/`): 17 kinds in 66 files, `test-asserts` the largest at 25 packages.

Autofix precedent: `bun run imports:fix` is `laws imports --write` (`Laws.command.ts:500`); `EffectImports.check.ts:190`
calls `repairCode` (`internal/effectImportsCode.ts:272`), which parses with oxc, plans each declaration and splices
text by span, leaving what it cannot plan to the person. `lint:fix` (`Lint/LintFix.task.ts:88`) runs oxlint's fixes
and oxfmt over changed files. An `identity:fix` fits the first pattern: a `--write` flag on the identity law.

## Part B. The generator

`bun run beep create-package` writes `src/internal/identity.ts` for every family (`CreatePackage.data.ts:400-421`):

- `composerOf` (`CreatePackage.rules.ts:344`): `$<Context><Layer>Id` for a context layer, `$<Name>Id` otherwise.
- `composeLine` (`CreatePackage.data.ts:383`): for `context` and `ui-system`,
  `Id.make("inventory").$InventoryId.compose("<context>").$<Context>Id.compose("<layer>").$<Layer>Id` (with
  `import * as Id from "@beep/identity/Id"`); for `drivers`, `foundation` and `tooling`,
  `$I.compose("<name>").$<Name>Id` (with `import { $I } from "@beep/identity/packages"`).
- `packageNameOf` (`CreatePackage.rules.ts:284`) gives `@inventory/<context>-<layer>` or `@beep/<name>`;
  `identifierRootOf` (`:359`) gives `@beep/inventory/<context>/<layer>`. The two differ for every product package.
- The smoke test asserts the root: `expect($PricingWebId.make("Smoke")).toBe("@beep/inventory/pricing/web/Smoke")`
  (`test/CreatePackage.test.ts:366`), and the written line is pinned verbatim at `test/CreatePackage.test.ts:896`.
  Tests touching identity: `CreatePackage.test.ts` (roots at lines 76, 84, 130; accessor spelling at 135), plus
  `CreatePackageParity.test.ts`, `CreatePackageCommand.test.ts` and `CreatePackage.slow.test.ts`.
- `docs/standards/new-packages.md:44-50` describes the file and its test.

A redesign changes `composeLine`, the two imports, the dependency `"@beep/identity": "workspace:*"`
(`CreatePackage.data.ts:121`) and these tests; `pascal` (`CreatePackage.rules.ts:334`) exists only to predict the
composer's accessor name, and goes away if the accessor does.

## Part C. Un-vendoring

### What vendoring is here

- `packages/foundation/modeling/identity/vendor.json`: source `beep-effect` at `27cb31276e38`, 24 hashed files
  (15 source, 9 tests), no patches, `local: ["test/support/fcRuns.ts"]`, and 14 pinned export keys.
- `README.md` of the package: "Do not edit `src/` or the copied tests", and the fix goes upstream.
- `Vendor/VendorSubset.data.ts`: the four `packages` (27), the `entries` whose import closure is copied (35;
  `"@beep/identity/packages"` is the first), the copied `tests` per package (47), test rewrites, `sourcePatches`
  (125; six today, all in schema and utils) and `allowedOutside` (276; `["type-fest"]`).
- `VendorSync.task.ts:241-279` walks the closure and stops with "the closure reaches X, which is not vendored" for a
  specifier outside the four packages that `allowedOutside` does not name.
- `VendorCheck.check.ts:1-15`: every package with a `vendor.json` is held byte for byte, its `src/` and `test/` hold
  nothing unlisted, and its exports equal the record.
- Decisions: the kit's findings are fixed in beep-effect, one PR per package, and synced back (2026-12-01; identity
  has 39 findings, 29 blocking, in `goals/package-quality-loop/beep-effect.md`); the internal/ breaks go upstream as a
  note only, "no vendored file is edited here" (2026-12-03); the throw law reads the kit but `Defect.ts`
  (2026-11-29, `Throw.check.ts:54`).

### What the other vendored packages import from `@beep/identity`

`rg -n '^import .*from "@beep/identity[^"]*"' packages/foundation/modeling/{schema,utils} packages/foundation/primitive/types`:

| Module | Member | Importers | Files |
| --- | --- | --- | --- |
| `@beep/identity/Defect` | `defect` | 7 | schema: `LiteralKit/LiteralKit.schema.ts`, `LiteralKit/internal/builders.ts`, `SchemaUtils/internal/staticDescriptors.ts`; utils: `NodeUrl.ts`, `Number.ts`, `Path.ts`, `Struct.ts` |
| `@beep/identity/packages` | `$UtilsId` | 5 | utils: `FileSystem.ts`, `internal/StructPath.ts`, `NodeUrl.ts`, `Path.ts`, `Struct.ts` |
| `@beep/identity` | `$RepoUtilsId` | 2 | utils: `HostProcess.ts`, `Random.ts` |
| `@beep/identity/Root` | `$BeepId` | 1 | schema: `internal/SchemaId.ts` (`$BeepId.create("schema")`) |

`@beep/types` imports nothing from it. Both `@beep/schema` and `@beep/utils` declare `"@beep/identity": "workspace:*"`.
On those composers the vendored code calls `.create` (14), `.annoteSchema` (9), `.annoteError` (9), `.make` (4)
(`rg -o '\$[A-Za-z]+Id\.[a-zA-Z]+|\$I\.[a-zA-Z]+'`, doc examples included), and the tagged-template call
`$I\`Name\`` for two `Context.Reference` keys and one `Context.Service` key
(`utils/src/HostProcess.ts:99,123`, `utils/src/Random.ts:31`). `defect` is called with a tagged error and must throw
at module definition time. The vendored tests of schema and utils pin no identity string (`rg 'identifier|@beep/[a-z-]+/[A-Z]'`
over their `test/` finds one unrelated annotation). These four modules and six members are the compatibility surface
any replacement must offer while schema and utils stay hash-locked; `packages.ts` alone is 4,272 lines, of which the
two consumers use two composers.

The owned code's imports of `@beep/identity`, for scale (`rg -o --no-filename 'from "@beep/identity[^"]*"'`, the four
kit packages excluded): `/packages` 176 (159 of them `$RepoCliId` in the CLI), `/Id` 10, `/Vocab` 6 (`Curie`,
`VocabShape` types, in kernel, ontology and vocabulary), `/Defect` 7, `/Root` 2, `.` 2.

### What "no upstream" requires mechanically

1. **Leave the sync.** In `VendorSubset.data.ts` remove the `@beep/identity` `KitPackage`, the
   `"@beep/identity/packages"` entry and its `tests` list and test rewrite; delete `vendor.json`, the README's
   vendoring text and the provenance line of 15 source files. `vendor check` then skips the package (it checks only
   folders with a `vendor.json`).
2. **Keep the closure computable.** The next `vendor sync` walks schema's and utils' upstream imports and reaches
   `@beep/identity/{Defect,packages,Root}` and `@beep/identity`. Either list those four specifiers in
   `allowedOutside` (it matches by specifier) or teach the sync that a workspace package here provides them.
3. **Give the vendored consumers something to import.** Options:
   - Keep a thin `@beep/identity` workspace with exactly the four subpaths and six members above, each producing the
     same strings, built on the new package. Smallest change; the name `@beep/identity` stays, owned here.
   - Patch the 13 importing files through `sourcePatches` to import the new package. Each patch is recorded with its
     reason and fails loudly when upstream moves; 13 patches more than doubles today's six.
   - Un-vendor `@beep/schema` and `@beep/utils` as well. That multiplies the law cost below (their 61 hashed files).
4. **Rename, if wanted.** `@inventory/identity` would put it beside the product's names; the CLI writes `@beep/<name>`
   for every foundation package (`CreatePackage.rules.ts:284`), so either the rename is a special case or the
   foundation naming changes. A rename also touches `namespaceImportPackages: ["effect", "@effect/*", "@beep/*"]`
   (`tsconfig.base.json:45`) and the import groups of `.oxfmtrc.json` (`@beep/**` and `@inventory/**` are separate
   groups), so `imports:fix` and the formatter reorder every importing file.
5. **Configuration that names the package** (`rg 'modeling/identity|modeling/\{identity'` over the JSON and JSONC
   files): `turbo.json:192` and `:1115` (inputs of `config-sync:check` and `version-sync`),
   `packages/tooling/tool/cli/turbo.json:48` (`throw:check` leaves it out), `.oxlintrc.sort-imports.jsonc:25` and
   `.oxlintrc.type-imports.jsonc:25` (ignored), `.oxfmtrc.json:74` (ignored by the formatter; `config-sync` requires
   the formatter to ignore every vendored package and no owned one, `docs/sync-commands.md:156`), the seven-file
   override of `.oxlintrc.assertions.jsonc:38-44` with its ledger `identity/ledgers/assertions.json` (39 places, 22 in
   `Id.ts`), and `.fallowrc.jsonc:80-81`. `config-sync` also expects a `lint` script of an owned package
   (`docs/sync-commands.md:154`); the package has only `check` and `test`.
6. **Formatting.** The vendored style ends 1,907 lines with `;` (`rg -c ';\s*$' src test`); `.oxfmtrc.json` sets
   `"semi": false`, so taking it out of `ignorePatterns` reformats most of its 13,778 lines.

### The laws that exempt vendored code, and what an owned copy would meet

How each law leaves the kit out:

- `hashedKitFiles()` directly: `assertions`, `encoded`, `or-die`, `sweep`, `unchecked`, `unions`, `waits`.
- `leavesHashedKit: true` on a `ListedSpec` (27 specs): `collections`; `squash`, `cause-string`, `swallow`,
  `reporting`, `die`, `runs`, `loggers`, `span-keys`, `metrics`, `scopes`; `empty-checks`, `module-headers`,
  `native-arrays`; `test-asserts`, `option-identity`, `literal-aliases`, `test-bodies`; `service-shape`,
  `fn-return`, `dual`, `schema-types`, `opaque-structs`; `readonly`.
- The `vendor.json` folders or the provenance line: `imports` (`EffectImports.check.ts:57`), `tags`, `defaults`
  (`listedWithVendor`), `block-files` and `internals` (`isVendored`, `Kinds.schema.ts:902`), `ontology-terms`.
- By name: `throw` reads the kit but `Defect.ts` (`Throw.check.ts:54`).
- Not exempt: the type-check. The package extends the root profile with no override (`identity/tsconfig.json`), so
  every Effect diagnostic, `preferEffectArray` included, already holds it.

To measure the cost rather than estimate it, the repository was cloned into the session's scratch folder at
`5cb68a62`, `identity/vendor.json` was deleted and the provenance line stripped from its files, and 41 laws were run
there (`bun packages/tooling/tool/cli/src/bin.main.ts laws <law>`). Places attributed to
`packages/foundation/modeling/identity/` (`grep -o 'packages/foundation/modeling/identity/[^ :]*:[0-9]*' | sort -u`):

| Law | Places | Files | Example |
| --- | --- | --- | --- |
| `dual` | 80 | 9 | `src/Iri.ts:80`, a helper not dual (Iri 26, Id 21, Term 15) |
| `defaults` | 76 counted (68 lines listed) | 11 | `src/Fibered.ts:169`, `input.annotationKey ?? "fiberedSection"`; `src/Iri.ts` holds 32 comparisons with null or undefined |
| `schema-types` | 52 | 6 | |
| `tags` | 17 | 5 | `src/Fibered.ts:148`, a `_tag` handed to a call |
| `fn-return` | 8 | 3 | `src/IdentityRegistry.ts:338`, a generator with no stated return type |
| `module-headers` | 8 | 8 | `src/Iri.ts:6`, `src/packages.ts:29` |
| `literal-aliases` | 6 | 1 | `src/Id.ts:196`, a union of string literals as a type alias |
| `imports` | 5 | 5 | `src/Id.ts:35`, `"effect/Function" as Fn`; `src/Term.ts:27`, `"effect/Equal" as Equal` |
| `opaque-structs` | 5 | 4 | `src/Term.ts:1311`, a named `S.Struct` |
| `test-asserts` | 3 | 2 | `test/Fibered.test.ts:68` |
| `unions` | 2 | 2 | `src/Term.ts:238`, an `S.Union` of structs with no `S.toTaggedUnion` |
| `assertions` | 1 | 1 | `src/Id.ts:2112`, `Fn.cast` |
| `readonly` | 1 | 1 | `src/Id.ts:2114` |

About 264 places in 13 laws. These found none: `block-files`, `cause-string`, `collections`, `deprecated-apis`, `die`,
`empty-checks`, `loggers`, `metrics`, `native-arrays`, `option-identity`, `or-die`, `promises`, `reporting`, `runs`,
`scopes`, `service-shape`, `silenced`, `span-keys`, `squash`, `swallow`, `test-bodies`, `throw` (still leaves
`Defect.ts` out by path), `try`, `unchecked`, `waits`, `words`. A newly read file has no ledger line, and a ledger
cannot grow for it, so each of the 264 is fixed in the un-vendoring change or given a named exception by Benjamin.
`Id.ts` alone carries 21 dual, 17 defaults, 6 literal-alias, 1 assertion and 1 readonly place, and the 39 places of
`identity/ledgers/assertions.json` move to the owned `unsafe-asserts` accounting. A redesign that replaces `Id.ts`
rather than porting it does not pay these; whatever of `Iri.ts`, `Term.ts`, `PnLocal.ts` and `Fibered.ts` is kept
does. `docs:check` and `oxlint` with the owned packages' `lint` script were not run.

## What this means for the redesign

1. **Enforcement can be one new law, built as a `ListedSpec`.** Rules 1, 2, 5 and 6 are per-file syntax checks on
   positions oxc already reaches (`Context.Service`'s key, a schema builder's identifier, a domain block's third
   argument). They share the runner, sentences, exceptions and ledger handling in `listed.ts`, need one turbo task in
   the tooling package's `turbo.json` and one script there (after root-scripts step 2), and `rootLaws()` picks them up.
   A `--write` flag on the same command is `identity:fix`, modelled on `repairCode`. Rule 3 needs only the file path.
   Rule 4 needs a package-level reader and, to evaluate a composer chain, either a fixed syntactic form for
   `identity.ts` (one call with string arguments) or the type checker. A redesign that makes `identity.ts` a single
   literal call (`Id.package("@inventory/access-web")` or similar) turns rule 4 into a syntax check.
2. **Decide the key formula before the law.** `deterministicKeys` already enforces a formula on literal keys, and it is
   not the composer's. Options: (a) composer keys everywhere and leave `deterministicKeys` to literal keys only,
   which then means none; (b) make the composer's output equal the deterministic formula (package name, path under
   `src/`, file stem with its kind ending, class name), so both agree and the language service checks any literal
   that remains; (c) set `keyPatterns` to `identifier` or add `error` and `taggedClass` targets for the tag classes.
   Option (b) moves every composed string (the root from `@beep/inventory/…` to `@inventory/…`, the segment to the
   file stem), which the decision of 2026-11-29 says stored data and telemetry names are built from: the redesign
   needs an inventory of where identity strings are persisted before any root moves.
3. **The root mismatch is the generator's.** `identifierRootOf` and `packageNameOf` differ on purpose today. Fixing
   it is a change to `CreatePackage.rules.ts:284,359`, two tests and every composed identifier of 12 packages.
4. **The 12 composer-less workspaces are where the bare annotations are.** The capture's example,
   `packages/catalog/domain/src/Catalog.model.ts:147`, is in a package with no composer, and the catalog packages hold
   352 of the hand-written `identifier:` keys. Requiring composers in identity positions contradicts the
   decision that no law requires `identity.ts`, unless the composer can be had another way (from the package name)
   or that decision is reopened.
5. **Domain blocks need an API first.** `Annotations` has no identifier. A composer method for blocks (returning
   `{ description, … }` and perhaps registering the identity) plus a module augmentation is a design item before any
   law can ask for it.
6. **Un-vendoring: smallest safe path.** Keep a `@beep/identity` workspace as a thin compatibility surface (`Defect`,
   `Root.$BeepId`, `packages.$UtilsId`, root `$RepoUtilsId`, with `.create`, `.annoteSchema`, `.annoteError`,
   `.make` and the template call producing today's strings), owned and under every law, and put the new design in a
   new package (`@inventory/identity` or another name). The vendored schema and utils keep compiling with no patch,
   `allowedOutside` gains four specifiers, and the 4,272-line `packages.ts` and the ontology modules (`Iri`, `Term`,
   `PnLocal`, `Vocab`, `Fibered`) can be dropped or moved according to what owned code uses (`/Vocab` 6 imports,
   `/Fibered` none outside the package by the import census). The alternatives are 13 `sourcePatches`, or
   un-vendoring schema and utils too.
7. **Budget the laws.** Porting the current files as they are costs about 264 places across 13 laws, with no ledger to
   absorb them; writing the new package to the house rules from the start costs nothing at the laws, and its tests
   join the same profile.

## Not checked

- `oxlint` (the owned packages' `lint` script) and `docs:check` over an owned identity package.
- `laws boundaries`, `exports`, `pattern-keys`, `internals` (beyond `no-identity`), `ontology-terms`, `keys`,
  `fast-refresh` and the `vendor check` result in the simulated clone.
- Whether `tsrs` reports `deterministicKeys` on a test file through the test tsconfig; only the source rule and one
  matching key were read, no failing probe was compiled.
- Where composed identity strings are persisted (stored rows, telemetry, OpenAPI documents); the decision of
  2026-11-29 asserts it, and this lane did not trace it.
- The `S.TaggedError` literal column mixes an identifier argument and a tag argument written after an empty
  identifier call; the census did not separate them.
- The "differs" counts of census 2 were not read one by one; examples only.
- beep-effect itself was not read.
