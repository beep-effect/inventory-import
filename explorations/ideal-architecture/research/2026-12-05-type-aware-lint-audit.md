---
type: Research
title: "Type-aware oxlint, audited rule by rule"
description: "One type-aware oxlint run over apps/ and packages/ with each package's own config, warnings included, beside the same run untyped: 971 findings in 20 rules, 924 of them in the 8 rules that need types."
---

# Type-aware oxlint, audited rule by rule

This is the audit that
[type-aware lint is audited before CI runs it](../decisions/2026-12-05-type-aware-lint-is-audited-before-ci-runs-it.md)
asks for. It counts what each rule finds. It decides nothing and changes no config. Benjamin's answers, one
decision per rule, are the files of `../decisions/` dated 2026-12-06 and 2026-12-08 whose titles name the rule.
The seven answered "on" became errors CI runs in [`goals/type-aware-lint`](../../../goals/type-aware-lint/SPEC.md).

## The run

- **Commit audited:** `main` at `69818ec91` with #1368's head `3fa2f891c` merged in (merge `c267ff513`, branch
  `chore/type-aware-lint-audit`).
- **Versions:** oxlint 1.95.0, oxlint-tsgolint 7.0.2009 (both from the root `package.json`'s catalog).
- **Where:** tbk-worker, 12 threads, December 6, 2026. One command at a time.
- **Commands,** from the repository root:

  ```sh
  node_modules/.bin/oxlint --type-aware -f json apps packages > .scratch/lint-audit/typed.json
  node_modules/.bin/oxlint -f json apps packages > .scratch/lint-audit/untyped.json
  ```

- **Time:** type-aware 28.4 s wall (79 s CPU, 1.66 GB peak memory); untyped 1.4 s. Both read 3,385 files.
- No `--quiet`, so warnings count. No `-A`/`-D` flags, so each file gets oxlint's defaults plus its config.
- **Nested configs are honoured by the root run.** A file under a folder with its own `.oxlintrc.json` gets that
  config; any other file gets the root `.oxlintrc.json`. I checked this for `packages/review` and
  `packages/tooling/tool/cli`: running oxlint inside each package gave the same rules and counts as the root run's
  findings for that package. This is how WebStorm runs it.
- The root run lints every file under `apps/` and `packages/`, not only `src` and `test` as a package's `lint` script
  does. One finding is outside those: `apps/inventory/public/theme-init.js`.
- **Nothing crashed.** Both runs exited 0, stderr was empty, and tsgolint reported no file it could not type (no
  missing tsconfig, no file outside a program).

What ran: the root config enables 110 default rules (all `correctness`, at `warn`) and sets `unbound-method` off.
Fourteen of the 110 need types. 20 rules found something; the other 90 found nothing. The nested configs' own rules
are errors, and none fired. Every finding below is a warning, so a package's `oxlint --quiet` in CI shows none of
them, the untyped ones included.

Out of scope: the laws that already lint with types through their own config (`.oxlintrc.promises.jsonc` with
`no-floating-promises` and `await-thenable` as errors, `.oxlintrc.deprecated-apis.jsonc`) run separately with `-c`.
They are not part of this pass.

## Findings

"Type-aware" and "untyped" are the counts from the two runs. A rule with the same count in both fires either way.

| Rule | Ran at | Type-aware | Untyped | Packages hit | Example |
| --- | --- | ---: | ---: | --- | --- |
| `typescript/no-misused-spread` | warn | 832 | 0 | 29 (catalog/domain 217, catalog/web 127, tool/cli 122, catalog/host 72, review 49, ontology 48, inventory 42, …) | `packages/catalog/web/src/Import/Imports.atoms.ts:115`: Using the spread operator on class instances will lose their class prototype. |
| `typescript/restrict-template-expressions` | warn | 27 | 0 | 9 (tool/cli 14, drivers/d1 3, …) | `packages/catalog/web/src/Items/ItemEdit.form.ts:62`: Invalid type used in template literal expression. |
| `typescript/no-redundant-type-constituents` | warn | 27 | 0 | 7 (inventory 7, ontology 6, infra 5, kernel 5, …) | `packages/infra/src/Stage.schema.ts:206`: "prod" is overridden by string in this union type. |
| `typescript/no-duplicate-type-constituents` | warn | 13 | 0 | 6 (catalog/domain 4, …) | `packages/catalog/domain/src/Item/TakeBackItems.saga.ts:245`: Union type constituent is duplicated with Effect.Error<…>. |
| `unicorn/no-thenable` | warn | 10 | 10 | catalog/domain 8, catalog/web 2 | `packages/catalog/domain/src/Import/Rematch.rules.ts:396`: Do not add `then` to an object. |
| `typescript/no-base-to-string` | warn | 10 | 0 | 7 (tool/app-map 3, access/host 2, ontology 2, …) | `packages/ontology/test/ReasonMachine.test.ts:573`: 'launchRefused' will use Object's default stringification format. |
| `typescript/no-useless-default-assignment` | warn | 9 | 0 | tool/cli 7, tool/agent-record 1, tool/app-map 1 | `packages/tooling/tool/cli/src/commands/Pr/Provenance.schema.ts:587`: Default value is useless because the property has type `string`. |
| `eslint/no-unused-vars` | warn | 7 | 7 | 5 (modeling/utils 3, …) | `packages/foundation/modeling/utils/src/thunk.ts:269`: Parameter '_' is declared but never used. |
| `react/no-children-prop` | warn | 6 | 6 | catalog/web 5, ui-system/form 1 | `packages/catalog/web/test/Result/ResultTable.test.ts:52`: Avoid passing children using a prop. |
| `eslint/no-useless-escape` | warn | 6 | 6 | tool/cli 5, cli-help 1 | `packages/foundation/primitive/cli-help/src/DiagnosticPath.rules.ts:63`: Unnecessary escape character '['. |
| `eslint/no-control-regex` | warn | 6 | 6 | tool/cli 4, catalog/web 1, ontology 1 | `packages/catalog/web/src/Reading/Csv.rules.ts:88`: Unexpected control character. |
| `eslint/require-yield` | warn | 5 | 5 | 5, one each | `packages/drivers/d1/test/D1Boundaries.test.ts:328`: This generator function does not have `yield`. |
| `typescript/no-meaningless-void-operator` | warn | 4 | 0 | 4, one each | `packages/foundation/typing/unsafe-assert/src/unsafeAssert.ts:22`: void operator is useless here. |
| `typescript/no-implied-eval` | warn | 2 | 0 | tool/app-map 2 | `packages/tooling/tool/app-map/test/Shapes.test.ts:62`: Implied eval. Do not use the Function constructor. |
| `unicorn/no-useless-spread` | warn | 2 | 2 | review 1, tool/app-map 1 | `packages/tooling/tool/app-map/src/Scrub.task.ts:65`: Using a spread operator here creates a new array unnecessarily. |
| `eslint/no-loss-of-precision` | warn | 1 | 1 | catalog/domain | `packages/catalog/domain/test/SheetLayout.test.ts:61`: This number literal will lose precision at runtime. |
| `eslint/no-extra-boolean-cast` | warn | 1 | 1 | access/host | `packages/access/host/src/Authenticator.config.ts:149`: Redundant Boolean call. |
| `oxc/number-arg-out-of-range` | warn | 1 | 1 | tool/cli | `packages/tooling/tool/cli/src/commands/Alchemy/AlchemyPin.rules.ts:596`: Radix or precision arguments … should not exceed the limit. |
| `react/refs` | warn | 1 | 1 | catalog/web | `packages/catalog/web/src/Review/ReviewBody.component.tsx:397`: Passing a ref to a function may read its value during render. |
| `unicorn/no-new-array` | warn | 1 | 1 | apps/model | `apps/model/test/RehearsalEnvelope.test.ts:147`: Do not use `new Array(singleArgument)`. |
| **Total** | | **971** | **47** | | |

The eight rules with 0 untyped findings need types and have never run anywhere but the editor. The twelve that fire
either way already run in CI, but at `warn`, so `--quiet` hides them.

## Rule by rule

### Only with types

**`typescript/no-misused-spread` (832).** It flags spreading a class instance (824), an iterable into an object (4), a
string into an array (3) and a function (1). The class-instance cases are false positives of the same kind as
`unbound-method`. The type is a class, but the value is a plain object. `S.Opaque` returns the struct schema it is
given (`node_modules/effect/src/Schema.ts:6699`: `schema as any`), so an `S.Opaque` "instance" has no prototype to
lose. The repository has 1,711 `S.Opaque` classes and 125 `S.Class`. In 11 sampled sites (`Imports.atoms.ts:115`
`{ ...list }` of `OpenImports`, `LevelState.value.ts:263` `{ ...noLevel }`, `importLists.ts:411`
`...Acting.ofMember(actor)`, and others), each spread value was an `S.Opaque`. I did not classify all 824, so a spread
of a real `S.Class` among them is not ruled out. The iterable, string and function cases are tests and ASCII strings,
which are safe. **Recommend off.**

Note, added 2026-12-08: this recommendation came too late. Benjamin had already made `no-misused-spread` a law with
every site fixed and class instances copied with `Struct.assign`
([the decision](../decisions/2026-12-05-the-misused-spread-law-lands-with-every-fix-in-one-pull-request.md), #1369),
so it was not put to him again.

**`typescript/restrict-template-expressions` (27).** It flags `${x}` where `x` is not a string, number or similar:
here an `unknown`, a generic `A`, or a branded value. Example: `ItemEdit.form.ts:62` shows `${held}` for an
`Option<A>`'s value; `Violations.command.ts:40` prints a SQLite count read as `unknown`. Each site I read prints a
value on purpose into a message or a label, and none can produce `[object Object]` with the values that reach it. The
rule asks for a `String(...)` at each site, and that is what `no-base-to-string` then flags. **Recommend off.**

**`typescript/no-redundant-type-constituents` (27).** It flags a union member another member swallows. There are three
kinds. `never` beside other types (8) comes from `Effect.Error<…>` of a step that cannot fail, in error unions written
one step per line. `keyof X & string` (11) appears in `Terms.vocab.ts` and the ontology tests, where the keys are
already strings. A string literal beside `string` (8) is mostly tests (`Ci.test.ts`) and one real smell: `StageName.Encoded` in
`packages/infra/src/Stage.schema.ts:206` lists `"prod"`, `"staging"` and others beside `PreviewStageName.Encoded`,
which is plain `string`. That collapses the whole type to `string`, so the literals guard nothing. Harmless at runtime.
**Recommend off.** The `Stage.schema.ts` smell can be fixed on its own.

**`typescript/no-duplicate-type-constituents` (13).** The cause is the same as the `never` case above. Error unions
name each step's `Effect.Error<ReturnType<…>>`, and two steps share one error type (`TakeBackItems.saga.ts:245`,
`Stack.slow.test.ts:763`). The union is written to follow the code. The duplicate is correct, not a mistake.
**Recommend off.**

**`typescript/no-base-to-string` (10).** It flags `String(x)` where `x`'s type has no `toString` of its own. One is a
real defect. `packages/ontology/test/ReasonMachine.test.ts:573` fakes the spawn defect as a plain object (line 100),
so the test pins the stop reason to the string `"[object Object]"`. The service's
`String(refused)` (`ReasonMachine.service.ts:121`) is typed as an `S.Opaque` struct, though at runtime it is Node's
`Error`. Others are deliberate. `HostSchemas.property.test.ts:165` checks that `String(redacted)` hides the value, and
`SignInCode.slow.test.ts:356` checks a kept message for leaks. The `Har.task.ts` and `EffectSchema.rules.ts` sites
stringify JSON values that are strings in practice. Ten sites are few. The deliberate ones can name their conversion,
since a line comment is refused under `apps/` and `packages/`. **Recommend on.**

**`typescript/no-useless-default-assignment` (9).** It flags `const [root = "", …] = Str.split("/")(path)`, where
the first element of a non-empty array is always there (`Provenance.schema.ts:587`, `Boundaries.check.ts:1000`). These
are real but harmless dead defaults. The fix is to delete `= ""`, and the rule keeps dead defaults from building up.
**Recommend on.**

**`typescript/no-meaningless-void-operator` (4).** It flags `void x` on a non-call. All four are the deliberate "mark as
read" idiom: `void statusMatchesState` after a type-equality check (`Import.state.ts:433`), and `void reason` in
`unsafeAssert`. Removing them makes `no-unused-vars` fire. **Recommend off.**

**`typescript/no-implied-eval` (2).** It flags `new Function(...)`. Both sites are app-map tests that run the schema
code they generate (`Shapes.test.ts:62`, `EffectSchema.test.ts:51`), which is deliberate. The rule guards against eval
reaching `src` (the Worker), and it finds nothing there. **Recommend on.** The two tests need a rewrite or a file
override, and which one is Benjamin's choice.

### Either way (already in CI at `warn`, hidden by `--quiet`)

**`unicorn/no-thenable` (10).** It flags an object with a `then` key. Eight are a schema field named `then` (with
`now`) in `Rematch.rules.ts` and its test. That is data, not a function, and renaming it touches the encoded form. Two
pass a `then` callback in an options object (`Draft.runtime.ts:185`). That object is a thenable, but it only goes
into an `Effect.fn` as its argument and is never awaited or resolved. False positives as used. **Recommend off.**

**`eslint/no-unused-vars` (7).** Six are a `_` placeholder parameter (`thunk.ts`, `SignIn.atoms.ts`, …), and one is
`catch (e)` in `apps/inventory/public/theme-init.js`. They are real unused names, fixed by dropping the parameter or
writing `catch {}`. **Recommend on.**

**`react/no-children-prop` (6).** All six are tests calling `React.createElement(X, { children })`, which React
supports. The rule is aimed at JSX. **Recommend off.**

**`eslint/no-useless-escape` (6).** Unneeded `\[`, `` \` `` and `\/` in regexes and strings (`DiagnosticPath.rules.ts:63`,
`DocLoop.task.ts:260`). These are real and trivial. **Recommend on.**

**`eslint/no-control-regex` (6).** Each site means to match control characters: the non-ASCII test in `Csv.rules.ts:88`,
ANSI escapes in `CheckSummary.task.ts`, NULs in `AlchemyTar.rules.ts`. All are false positives. **Recommend off.**

**`eslint/require-yield` (5).** Each is an `Effect.fn` generator with no `yield` (test stubs returning a value). Effect
asks for a generator there, so the shape is the idiom. **Recommend off.**

**`unicorn/no-useless-spread` (2).** `Scrub.task.ts:65` spreads `url.searchParams.keys()` before setting each key. That
copy is needed, because it stops the loop from iterating the params while it changes them. `ReviewRegion.atoms.test.ts:235`
is the same shape. Both are false positives, and "fixing" the first adds a risk. **Recommend off.**

**`eslint/no-loss-of-precision` (1).** `SheetLayout.test.ts:61` writes `123456789012345678` on purpose to test how an
imprecise number is shown. It can be written `Number("123456789012345678")`. In a repository whose money rules turn on
digits, the rule is worth keeping. **Recommend on.**

**`eslint/no-extra-boolean-cast` (1).** `!Boolean(member.user.twoFactorEnabled)` in `Authenticator.config.ts:149`.
This is real redundancy with a one-word fix. **Recommend on.**

**`oxc/number-arg-out-of-range` (1).** `value.toFixed(70)` in `AlchemyPin.rules.ts:596`. Since ES2018, `toFixed` takes
0 to 100, so the rule's limit is out of date and the code is correct. False positive. **Recommend off.**

**`react/refs` (1).** `ReviewBody.component.tsx:397` passes `importBlocked` to `RegionMode.Standalone(...)` during
render. `importBlocked` reads `waitingAlert.current`, but only when the person presses Import, not during render. False
positive, and it cannot be silenced on the line. **Recommend off.**

**`unicorn/no-new-array` (1).** `RehearsalEnvelope.test.ts:147` builds a sparse `new Array(1)` on purpose, as an input
the encoder must refuse. **Recommend off.**

## What this does not cover

- The 824 class-instance spreads were sampled (11), not all read.
- No fix was tried and no config was changed.
- Type-aware rules that are off by default (outside `correctness`) were not run. This audit is the editor's view only.
