# The identity law over the repository: a census

Run on 2026-12-03 at commit `7adebfed` (branch `identity/exploration`, its working tree as it stood) by the law's own
modules in this folder: `identityCode.ts` reads one file, `identityPackage.ts` one package, `census.ts` sums them and
writes every table below. The runner was a throwaway file outside the repository, in the session's scratch folder,
which only lists and reads files and prints what `censusOf` returns:

```sh
# from the repository root; the runner imports scratchpad/experiments/identity/law/census.ts
bun <session scratch>/run/census.ts > out.md
```

It reads, for each workspace git lists under `apps/` and `packages/` with a `package.json`, every `.ts`, `.tsx`,
`.mts` and `.cts` file git lists under `<workspace>/src/` or `<workspace>/<one folder>/src/` (so `apps/inventory/cli/src`
is read as part of `@inventory/app`, whose `package.json` it shares), and nothing under `test/`, `dist/` or
`node_modules/`. No file under any `src/` is a test, a story or a fixture by name (`git ls-files` checked), so "src
only" needed no further filter. 30 workspaces, 1,501 files, 10.5 MiB; the parser refused none.

Left out, and why:

- `packages/foundation/modeling/identity`, `.../schema`, `.../utils`, `packages/foundation/primitive/types`: each has a
  `vendor.json` (beep-effect's hash-locked kit). Schema and utils are patched in the sync, by decision, not swept.
- `packages/patches`: no `src/`.
- `scratchpad/`, `.claude/worktrees`, every `test/` folder: not owned code, or not `src` (decision "the law reads src
  only").

"Covered" is what R3 requires to be named: every schema class at any depth (`S.Class`, `S.TaggedClass`,
`S.TaggedError`, `S.ErrorClass`, `Model.Class`, `X.extend`, `S.Opaque`), every exported schema const (exported where it
is declared, or by `export { X }` later in the file), every `Context.Service`, `Context.Reference`, middleware
`Service` and `Domain.RequestContext` key, and every `@alchemy.run/domain` block that takes a name and a record. A
module-local schema const, a check and a factory are counted for scale and not covered.

## What the numbers say

- **2,113 covered declarations** in owned `src`, plus **106 blocks**: 1,259 named through the old composer, 379 with a
  literal written by hand, 475 not named at all, none yet through the new verbs. The law, read today over every
  package as if covered, gives 2,528 findings: **2,363 a fix can write** (`identity:fix`, not built) and **165 for a person**.
- **What a person must decide** (part b): 25 names that differ from what they name, 91 declarations with no
  description to give, 1 schema class built in a function, 28 names that would be given twice in a package once every
  declaration takes its own name, and 0 declarations with no name to take one from.
- **R4b finds nothing today**: every step the repository writes after its composer's annotation keeps the
  identifier. `S.toTaggedUnion` and `S.brand` were thought to drop it and do not (afterAnnotate.test.ts holds each).

## Against research 01, 02 and 03

Research 02 read only the `@inventory/*` packages (it called the `@beep/*` ones vendored, but the CLI, csv, xlsx,
vocabulary, observability, infra and the three drivers are owned); the row "research 02's scope" restricts this
census to the same packages. There: **1,149 against 1,137**, of which old composer **313 against 303**, literal **375
against 373**, none **461 against 461**. Every difference, found by reading the files:

| Difference | Who is right | Why |
| --- | --- | --- |
| +8 old composer, exported schemas of `packages/review` | this census | `export const Action = ActionType.toTaggedUnion("type")({ ... }).pipe($I.annoteSchema(...))` and seven more of that shape (`AppliedHow`, `GroupHeading`, `Patch`, `RowView`, `ImportChange`, `ProblemAnswer`, `RowStanding`): a call of a call on a `LiteralKit`'s static, which research's walker did not take for a schema. They are exported schemas named by the composer. |
| +2 old composer, exported schemas of `packages/access/domain` | this census, probably | `SignUpSetting = SignUpCodec.pipe(S.decodeTo(...), $I.annoteSchema(...))` and `SeedAccount = MemoryAccount.pipe(S.toType, S.encodeTo(...), $AccessDomainId.create(...).annoteSchema(...))`. Both are exported schemas named by the composer; why research's walker left these two out and kept `Counts = CountsData.pipe(...)` is not known (its script was not committed). Not verified. |
| +2 literal, service keys; −2 blocks | this census | `class CurrentActor extends Domain.RequestContext<CurrentActor>()("@inventory/catalog-domain/Actor/CurrentActor", Actor)` in catalog/domain and usage/domain: a service key (the library builds `Context.Service<Self>()(key)` from it), not a block that takes a name and a record. |
| −2 blocks (110 against 106) | this census | `Domain.Relation({ over, holds })` in `Catalog.model.ts:108,112`: it takes neither a name nor a record; its name is the key it is written under in the model's `relations`. No `$I.named` can be asked of it. |
| 1,131 files against 1,119 | both, on different trees | Two are `.d.ts` (`apps/inventory/src/server/env.d.ts`, `packages/ontology/src/raw.d.ts`), which research left out; the other ten were added to `src` after research ran (not verified file by file). The literal and none counts still agree exactly. |

Research 02's other totals, held against this census's research-scope numbers: schema classes 618 (614 `S.Opaque`,
3 `S.Class`, 1 `Model.Class`; old 139, literal 207, none 272), errors 75 (33 / 2 / 40), service keys 49 (13 / 36),
all equal; exported schemas 405 against 395, the ten above.

Research 01's measure of names given twice, a leaf name of the old composer or a hand-written identifier in more than
one file of its package, comes out the same: **14**, 13 of them in the CLI and `RowOutcome` in catalog/contract (the
table at the end). The denominator differs, 1,766 distinct names per package against 1,803: this census counts the
names of `annoteSchema`, `annote`, `annoteError`, `make` and the template tag and of hand-written `identifier:`
values, not of `annoteKey` (whose "Struct.field" names no declaration) or `create` (a segment). Not reconciled
further.

Research's "18 deliberate differences" (research 01: 18 of 1,284 `annoteSchema` calls) and this census's 25 count
different things. Research compared every `annoteSchema` call with the nearest const or class around it, nested
members of unions and calls inside functions included; this census compares each declaration's name with the name
its naming gives, over every naming form (old composer 9, hand-written 16; 3 of the 25 are module-local consts and 2
are checks, named and so read by R2 though not covered). The 25 are listed in part (b). Not matched one by one.

Research's "about 61" declarations with no description: in research 02's scope this census finds 60 schema classes
and exported schemas with none (26 classes, 34 exported schemas, against research's 26 and 35; the one export not
traced), plus 22 tagged errors with no record (21 in scope), which decision "a class or error record is plain" now
gives the law to hold, and 9 outside research's scope (8 in the CLI and observability). 91 in all.

## How each rule was sharpened, and why

- **R0** split in two places: `readIdentityFile` holds the file to one `export const $I = Identity.make("<name>")`
  (imports allowed before it) and compares the literal with `package.json`; `readPackage` requires the file where the
  package declares anything covered. The per-file reader refuses `Identity.make` elsewhere and an import of an
  `internal/identity` that does not resolve to this package's (bare `@x/y/internal/identity`, or a relative path that
  leaves the package), so it needs the package's folder as well as its name.
- **R1** also refuses `$I.named(record)("X")`, the pipeable signature `Identity.ts` offers: the name is not in a fixed
  place there. Either the law refuses it (as here) or `Identity.ts` drops that signature; see the report. The
  composer is imported as `{ $I }` under that name, so an alias is refused once, at the import. `pipe($I, f("X"))` is
  refused: the name is inside another call.
- **R2** reads a block's name from its own literal and never compares the class: 40 block files declare
  `class Event extends Domain.Event("GroupDecided", ...)` or `class Command extends Domain.Command(...)`, the
  block-files convention, so "the block's literal equals its class name" would refuse every one of them.
  `$I.named`'s literal must equal the block's literal.
- **R3** covers a `Domain.RequestContext` key as a service key, leaves `Domain.Relation` out, and refuses a
  hand-written `identifier:` wherever it stands in an annotation record (an object with a `description` or `title`,
  or the argument of `annotate`, `annotateKey`, `annotateEncoded`, `declare`, `makeFilter` or `is*`), a local const and
  a check included.
- **R4** is split: R4 (a class's record is plain, a literal description, never `$I.named`) and R4b (the annotation is
  last). R4b's list of steps that keep the identifier was measured, not taken from the sketch: `S.annotate`,
  `S.annotateEncoded`, `S.annotateKey`, `withStatics` (the sketch's two), and `S.toTaggedUnion` (it assigns its
  statics onto the union it is given) and `S.brand` (it keeps the schema's AST), found by the census and then held by
  a test. A check (`.check(...)`, `S.check(...)`) and a wrapper drop it. `.annotate($I.named(...))` is refused under
  R4b with `.pipe($I.annotate(...))` as the line to write.
- **R5** compares the names given through the verbs and factories, file by file in path order, against the names the
  package's earlier files gave (`seen`). A class built in a function is not R5's (one literal, called many times); the
  census lists it for a person.

What a syntax tree could not give: the package's `package.json` name and folder (R0), and the other files' names
(R5). Both are inputs of the pure function; nothing else is read. No rule needs types.

## Cost

One run of the law over the 1,501 files, in process (parse, read, all seven rules, the census sums): **3.8 to 5.1 s**
over four runs, of which **0.28 to 0.32 s** is `oxc-parser` alone, on a 64-core machine whose load average was 140
while other agents ran; the process peaked at about 313 MB resident. The reader's walk, not the parser, is the cost (about 2.7 ms a
file). Not measured on an idle machine, and not tuned: the walk copies arrays at every level.

### (a) As the code is today

Every declaration R3 covers (a schema class at any depth, an exported schema const, a service key, a reference, a
middleware; blocks apart), by how it is named.

| package | src files | covered | old composer | literal | none | new composer | blocks |
| --- | --- | --- | --- | --- | --- | --- | --- |
| apps/inventory | 87 | 40 | 0 | 14 | 26 | 0 | 0 |
| apps/model | 17 | 11 | 0 | 7 | 4 | 0 | 0 |
| packages/access/contract | 15 | 22 | 22 | 0 | 0 | 0 | 0 |
| packages/access/domain | 25 | 28 | 28 | 0 | 0 | 0 | 0 |
| packages/access/host | 16 | 19 | 19 | 0 | 0 | 0 | 0 |
| packages/access/web | 42 | 24 | 23 | 0 | 1 | 0 | 0 |
| packages/catalog/contract | 97 | 190 | 0 | 130 | 60 | 0 | 0 |
| packages/catalog/domain | 289 | 341 | 0 | 185 | 156 | 0 | 96 |
| packages/catalog/host | 37 | 76 | 0 | 4 | 72 | 0 | 0 |
| packages/catalog/web | 92 | 107 | 0 | 13 | 94 | 0 | 0 |
| packages/client | 34 | 30 | 0 | 8 | 22 | 0 | 0 |
| packages/drivers/better-auth | 11 | 26 | 26 | 0 | 0 | 0 | 0 |
| packages/drivers/d1 | 5 | 8 | 8 | 0 | 0 | 0 | 0 |
| packages/drivers/openrouter | 9 | 23 | 23 | 0 | 0 | 0 | 0 |
| packages/foundation/browser/browser | 7 | 0 | 0 | 0 | 0 | 0 | 0 |
| packages/foundation/modeling/csv | 16 | 76 | 76 | 0 | 0 | 0 | 0 |
| packages/foundation/modeling/vocabulary | 5 | 73 | 73 | 0 | 0 | 0 | 0 |
| packages/foundation/modeling/xlsx | 20 | 86 | 85 | 0 | 1 | 0 | 0 |
| packages/foundation/primitive/observability | 6 | 7 | 6 | 0 | 1 | 0 | 0 |
| packages/foundation/testing/test-throw | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| packages/foundation/typing/unsafe-assert | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| packages/foundation/ui-system/form | 13 | 7 | 7 | 0 | 0 | 0 | 0 |
| packages/foundation/ui-system/ui | 160 | 21 | 0 | 10 | 11 | 0 | 0 |
| packages/infra | 13 | 53 | 49 | 4 | 0 | 0 | 0 |
| packages/kernel | 17 | 31 | 30 | 1 | 0 | 0 | 0 |
| packages/ontology | 22 | 77 | 75 | 0 | 2 | 0 | 0 |
| packages/review | 149 | 107 | 100 | 0 | 7 | 0 | 0 |
| packages/tooling/tool/cli | 276 | 612 | 600 | 0 | 12 | 0 | 0 |
| packages/usage/contract | 5 | 9 | 9 | 0 | 0 | 0 | 0 |
| packages/usage/domain | 14 | 9 | 0 | 3 | 6 | 0 | 10 |
| **all** | 1501 | 2113 | 1259 | 379 | 475 | 0 | 106 |
| **research 02's scope** (`@inventory/*`) | 1131 | 1149 | 313 | 375 | 461 | 0 | 106 |

By group, as research 02 groups them (blocks and the two uncovered kinds for scale):

| group | declarations | old-composer | literal | none | composer |
| --- | --- | --- | --- | --- | --- |
| schema classes | 1091 | 600 | 207 | 284 | 0 |
| error classes | 117 | 74 | 2 | 41 | 0 |
| exported schemas | 830 | 552 | 128 | 150 | 0 |
| service keys | 75 | 33 | 42 | 0 | 0 |
| blocks | 106 | 0 | 0 | 106 | 0 |
| local schemas (not covered) | 548 | 124 | 12 | 412 | 0 |
| checks (not covered) | 17 | 2 | 11 | 4 | 0 |

By kind, the whole repository and research 02's scope:

| kind | all | research scope | old-composer | literal | none | composer |
| --- | --- | --- | --- | --- | --- | --- |
| service | 61 | 42 | 30 | 31 | 0 | 0 |
| error | 117 | 75 | 74 | 2 | 41 | 0 |
| schema-local | 548 | 284 | 124 | 12 | 412 | 0 |
| schema-export | 830 | 405 | 552 | 128 | 150 | 0 |
| opaque | 1026 | 614 | 538 | 204 | 284 | 0 |
| reference | 10 | 5 | 1 | 9 | 0 | 0 |
| check | 17 | 12 | 2 | 11 | 4 | 0 |
| class | 65 | 4 | 62 | 3 | 0 | 0 |
| middleware | 4 | 4 | 2 | 2 | 0 | 0 |
| block | 106 | 106 | 0 | 0 | 106 | 0 |

The law's findings as the code is today, every package read as if covered:

| package | R0 | R1 | R2 | R3 | R4 | R4b | R5 | mechanical | a person decides |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| apps/inventory | 1 | 0 | 0 | 41 | 13 | 0 | 0 | 40 | 15 |
| apps/model | 1 | 0 | 0 | 11 | 1 | 0 | 0 | 12 | 1 |
| packages/access/contract | 1 | 13 | 0 | 22 | 0 | 0 | 0 | 36 | 0 |
| packages/access/domain | 1 | 14 | 0 | 29 | 0 | 0 | 0 | 43 | 1 |
| packages/access/host | 1 | 8 | 0 | 21 | 0 | 0 | 0 | 28 | 2 |
| packages/access/web | 1 | 19 | 0 | 25 | 0 | 0 | 0 | 43 | 2 |
| packages/catalog/contract | 1 | 0 | 0 | 210 | 0 | 0 | 0 | 175 | 36 |
| packages/catalog/domain | 1 | 0 | 0 | 446 | 1 | 0 | 0 | 415 | 33 |
| packages/catalog/host | 1 | 0 | 0 | 85 | 1 | 0 | 0 | 63 | 24 |
| packages/catalog/web | 1 | 0 | 0 | 108 | 3 | 0 | 0 | 104 | 8 |
| packages/client | 1 | 0 | 0 | 30 | 0 | 0 | 0 | 26 | 5 |
| packages/drivers/better-auth | 1 | 6 | 0 | 27 | 0 | 0 | 0 | 33 | 1 |
| packages/drivers/d1 | 1 | 4 | 0 | 10 | 0 | 0 | 0 | 13 | 2 |
| packages/drivers/openrouter | 1 | 5 | 0 | 24 | 0 | 0 | 0 | 29 | 1 |
| packages/foundation/browser/browser | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 0 |
| packages/foundation/modeling/csv | 1 | 6 | 0 | 76 | 0 | 0 | 0 | 83 | 0 |
| packages/foundation/modeling/vocabulary | 1 | 3 | 0 | 73 | 0 | 0 | 0 | 77 | 0 |
| packages/foundation/modeling/xlsx | 1 | 8 | 0 | 86 | 1 | 0 | 0 | 95 | 1 |
| packages/foundation/primitive/observability | 1 | 2 | 0 | 7 | 0 | 0 | 0 | 9 | 1 |
| packages/foundation/testing/test-throw | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| packages/foundation/typing/unsafe-assert | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| packages/foundation/ui-system/form | 1 | 6 | 0 | 7 | 0 | 0 | 0 | 14 | 0 |
| packages/foundation/ui-system/ui | 1 | 0 | 0 | 21 | 0 | 0 | 0 | 18 | 4 |
| packages/infra | 1 | 6 | 0 | 53 | 0 | 0 | 0 | 60 | 0 |
| packages/kernel | 1 | 13 | 0 | 31 | 0 | 0 | 0 | 45 | 0 |
| packages/ontology | 1 | 10 | 0 | 80 | 0 | 0 | 0 | 86 | 5 |
| packages/review | 1 | 77 | 0 | 112 | 2 | 0 | 0 | 181 | 11 |
| packages/tooling/tool/cli | 1 | 0 | 0 | 612 | 0 | 0 | 0 | 602 | 11 |
| packages/usage/contract | 1 | 3 | 0 | 9 | 0 | 0 | 0 | 13 | 0 |
| packages/usage/domain | 1 | 0 | 0 | 19 | 0 | 0 | 0 | 19 | 1 |
| **all** | 28 | 203 | 0 | 2275 | 22 | 0 | 0 | 2363 | 165 |

Files the parser could not read: 0.

### (b) What a person must decide

#### name differs: 25

| where | what |
| --- | --- |
| packages/access/host/src/Auth.config.ts:59 | check `NonBlankCheck` named "NonBlankSecret" (literal) |
| packages/catalog/contract/src/Import/values/ReviewOutcome.value.ts:15 | schema-export `ReviewOutcome` named "RowOutcome" (literal) |
| packages/catalog/contract/src/Import/values/RowDecision.value.ts:68 | opaque `RowDecisionFlags` named "RowDecision" (literal) |
| packages/catalog/domain/src/Answer/values/AllowanceAnswer.value.ts:15 | schema-export `AllowanceAnswerKind` named "CatalogAllowanceAnswerKind" (literal) |
| packages/catalog/domain/src/Answer/values/AllowanceAnswer.value.ts:26 | opaque `Taken` named "CatalogAllowanceTaken" (literal) |
| packages/catalog/domain/src/Answer/values/AllowanceAnswer.value.ts:33 | opaque `UsedUp` named "CatalogAllowanceUsedUp" (literal) |
| packages/catalog/domain/src/Answer/values/AllowanceAnswer.value.ts:42 | opaque `Uncounted` named "CatalogAllowanceUncounted" (literal) |
| packages/catalog/domain/src/Answer/values/AllowanceAnswer.value.ts:53 | schema-export `AllowanceAnswer` named "CatalogAllowanceAnswer" (literal) |
| packages/catalog/domain/src/Draft/values/ResultCounts.value.ts:50 | opaque `NotConfirmed` named "ResultNotConfirmed" (literal) |
| packages/catalog/domain/src/Draft/values/ResultCounts.value.ts:57 | opaque `Writing` named "ResultWriting" (literal) |
| packages/catalog/domain/src/Draft/values/ResultCounts.value.ts:66 | opaque `Written` named "ResultWritten" (literal) |
| packages/catalog/domain/src/Import/values/OutcomeWord.value.ts:18 | schema-local `OutcomeWordText` named "OutcomeWord" (literal) |
| packages/catalog/domain/src/Import/values/OutcomeWord.value.ts:50 | schema-export `OutcomeWord` named "OutcomeWordFromText" (literal) |
| packages/catalog/domain/src/Review/internal/context.ts:47 | opaque `FileRowSchema` named "FileRow" (literal) |
| packages/catalog/domain/src/values/SplitPart.value.ts:14 | check `Split` named "SplitPart" (literal) |
| packages/catalog/host/src/Answerer.adapter.ts:31 | opaque `Answer` named "AiAnswer" (literal) |
| packages/foundation/modeling/xlsx/src/internal/workbookPart.ts:85 | schema-local `workbookPropertiesFromXml` named "WorkbookPropertiesFromXml" (old-composer) |
| packages/review/src/Draft/values/FixGroup.value.ts:26 | schema-local `FixGroupData` named "FixGroup" (old-composer) |
| packages/review/src/Region/values/ReviewColumn.value.ts:19 | opaque `ColumnData` named "ReviewColumn" (old-composer) |
| packages/review/src/Row/values/EditText.value.ts:36 | opaque `EditTextShape` named "EditText" (old-composer) |
| packages/tooling/tool/cli/src/commands/Deps/Deps.task.ts:154 | schema-local `versionNumber` named "VersionNumber" (old-composer) |
| packages/tooling/tool/cli/src/commands/Laws/Defaults.check.ts:299 | opaque `Carried` named "DefaultsCarried" (old-composer) |
| packages/tooling/tool/cli/src/commands/Laws/Defaults.check.ts:346 | schema-local `BaselineLine` named "DefaultsLine" (old-composer) |
| packages/tooling/tool/cli/src/commands/Laws/internal/budget.ts:71 | schema-export `Unread` named "UnreadCause" (old-composer) |
| packages/tooling/tool/cli/src/commands/Laws/internal/ledger.ts:120 | opaque `Plain` named "PlainLine" (old-composer) |

#### no description: 91

| where | what |
| --- | --- |
| apps/inventory/cli/src/Cli.errors.ts:18 | error `CommandFailed` (none) |
| apps/inventory/cli/src/Cli.errors.ts:40 | error `ToolExited` (none) |
| apps/inventory/cli/src/Cli.errors.ts:66 | error `ToolUnstarted` (none) |
| apps/inventory/cli/src/Cli.errors.ts:89 | error `CheckFailed` (none) |
| apps/inventory/cli/src/commands/Journey/Journey.errors.ts:111 | error `JourneyFailed` (none) |
| apps/inventory/cli/src/commands/Journey/Journey.errors.ts:16 | error `StepThrew` (none) |
| apps/inventory/cli/src/commands/Journey/Journey.errors.ts:37 | error `BrowserMissing` (none) |
| apps/inventory/cli/src/commands/Journey/Journey.errors.ts:64 | error `ServerStopped` (none) |
| apps/inventory/cli/src/commands/Journey/Journey.errors.ts:88 | error `ServerLate` (none) |
| apps/inventory/src/build/ReachableSources.service.ts:36 | error `SourcesUnreachable` (none) |
| apps/inventory/src/server/AddressLimit.service.ts:36 | error `CounterFailed` (none) |
| apps/inventory/src/server/Models.service.ts:166 | error `ModelsUnreachable` (none) |
| apps/inventory/src/server/Security.rules.ts:162 | schema-export `SafeRedirectPath` (none) |
| apps/inventory/src/server/Security.rules.ts:92 | error `UnreadablePage` (none) |
| apps/model/src/ConfirmPlanSweep.host.ts:45 | error `SweepStepFailed` (none) |
| packages/access/web/src/SignIn/SignIn.form.ts:217 | schema-export `RefusedBox` (none) |
| packages/catalog/contract/src/Import/values/ImportResult.value.ts:107 | opaque `ImportResultSource` (none) |
| packages/catalog/contract/src/Import/values/ImportResult.value.ts:47 | opaque `ImportResultWire` (none) |
| packages/catalog/contract/src/Import/values/ImportStatus.value.ts:10 | schema-export `ImportStatus` (none) |
| packages/catalog/contract/src/Import/values/RowDecision.value.ts:193 | opaque `RowDecisionParts` (none) |
| packages/catalog/contract/src/Import/values/RowDecision.value.ts:211 | opaque `DrawnDecision` (none) |
| packages/catalog/contract/src/Import/values/RowDecision.value.ts:243 | schema-export `RowDecision` (none) |
| packages/catalog/contract/src/Item/ItemQuery.payload.ts:123 | opaque `ItemFacetsWire` (none) |
| packages/catalog/contract/src/Item/values/Count.value.ts:13 | schema-export `Count` (none) |
| packages/catalog/contract/src/Item/values/IsoDate.value.ts:25 | schema-export `IsoDate` (none) |
| packages/catalog/contract/src/Staging/Upload.payload.ts:108 | opaque `UploadStartSource` (none) |
| packages/catalog/contract/src/Staging/Upload.payload.ts:64 | opaque `UploadStartWire` (none) |
| packages/catalog/contract/src/Staging/values/StagedHeadJson.value.ts:16 | schema-export `StagedHeadJson` (none) |
| packages/catalog/contract/src/values/RowId.id.ts:14 | schema-export `rowIdText` (none) |
| packages/catalog/contract/src/values/Uuid.value.ts:13 | schema-export `Uuid` (none) |
| packages/catalog/domain/src/Confirm/values/Sentence.value.ts:11 | schema-export `Sentence` (none) |
| packages/catalog/domain/src/Draft/values/BatchWritten.value.ts:89 | schema-export `BatchPlan` (none) |
| packages/catalog/domain/src/Draft/values/DraftActivityLine.value.ts:51 | schema-export `DraftActivityLine` (none) |
| packages/catalog/domain/src/Draft/values/DraftWrite.value.ts:139 | schema-export `DraftWriteKind` (none) |
| packages/catalog/domain/src/Draft/values/StoredResult.value.ts:143 | schema-export `StoredResult` (none) |
| packages/catalog/domain/src/Import/Imports.handler.ts:281 | error `DraftContention` (none) |
| packages/catalog/domain/src/Import/values/ConfirmPlanHistory.value.ts:122 | schema-export `PlanHistory` (none) |
| packages/catalog/domain/src/Import/values/ConfirmWrite.value.ts:57 | opaque `ConfirmWriteFields` (none) |
| packages/catalog/domain/src/Import/values/ConfirmWrite.value.ts:67 | opaque `ConfirmWriteSource` (none) |
| packages/catalog/domain/src/Review/CellReading.rules.ts:160 | opaque `VendorCell` (none) |
| packages/catalog/domain/src/values/ActStanding.value.ts:83 | schema-export `ActStanding` (none) |
| packages/catalog/domain/src/values/Below.value.ts:144 | schema-export `BelowState` (none) |
| packages/catalog/domain/src/values/LevelState.value.ts:117 | schema-export `LevelState` (none) |
| packages/catalog/domain/src/values/SplitPart.value.ts:26 | schema-export `SplitPart` (none) |
| packages/catalog/host/src/internal/draftJournal.ts:15 | schema-export `JournalKind` (none) |
| packages/catalog/host/src/internal/draftJournal.ts:20 | schema-export `JournalEntry` (none) |
| packages/catalog/host/src/internal/importColumns.ts:51 | error `MatchContention` (none) |
| packages/catalog/host/src/internal/importKit.ts:192 | opaque `UploadScope` (none) |
| packages/catalog/host/src/internal/importKit.ts:199 | opaque `ItemsGuard` (none) |
| packages/catalog/host/src/internal/importKit.ts:220 | opaque `SaveWrite` (none) |
| packages/catalog/host/src/internal/importKit.ts:224 | opaque `ReopenRequest` (none) |
| packages/catalog/host/src/internal/importKit.ts:234 | opaque `RemoveRequest` (none) |
| packages/catalog/host/src/internal/importKit.ts:244 | opaque `MatchRequest` (none) |
| packages/catalog/host/src/internal/importKit.ts:256 | opaque `CommitScope` (none) |
| packages/catalog/host/src/internal/importKit.ts:260 | opaque `TakeBackScope` (none) |
| packages/catalog/host/src/internal/importKit.ts:51 | opaque `ItemRead` (none) |
| packages/catalog/host/src/internal/importKit.ts:55 | opaque `CreatedRead` (none) |
| packages/catalog/host/src/internal/importKit.ts:79 | opaque `DecisionEntry` (none) |
| packages/catalog/web/src/Catalog.runtime.ts:69 | error `CatalogUnbound` (none) |
| packages/catalog/web/src/Dimensions.form.ts:75 | schema-export `DimensionsForm` (none) |
| packages/catalog/web/src/ItemEdit.form.ts:212 | schema-export `ItemEditForm` (none) |
| packages/catalog/web/src/Upload.atoms.ts:74 | error `ReadFailed` (none) |
| packages/catalog/web/src/Upload.atoms.ts:79 | error `LeftBehind` (none) |
| packages/catalog/web/src/internal/QueuedReviewAct.schema.ts:22 | schema-export `QueuedCommand` (none) |
| packages/catalog/web/src/internal/view.ts:129 | schema-export `Patch` (none) |
| packages/client/src/SayError.rules.ts:70 | opaque `ModelTrouble` (none) |
| packages/client/src/SayError.rules.ts:73 | opaque `DraftBusy` (none) |
| packages/client/src/SayError.rules.ts:74 | opaque `FileProblem` (none) |
| packages/client/src/SayError.rules.ts:77 | opaque `ReadFailed` (none) |
| packages/client/src/SayError.rules.ts:92 | opaque `FileNotKept` (none) |
| packages/foundation/modeling/xlsx/src/Xlsx.ts:262 | error `NoDeflate` (none) |
| packages/foundation/primitive/observability/src/Span.rules.ts:149 | opaque `NamedFailure` (none) |
| packages/foundation/ui-system/ui/src/components/data-grid/data-grid-utils.ts:279 | schema-export `ColumnVariants` (none) |
| packages/foundation/ui-system/ui/src/components/data-grid/data-grid-utils.ts:290 | schema-export `NavigationDirections` (none) |
| packages/foundation/ui-system/ui/src/components/data-table/data-table-utils.ts:58 | schema-export `FilterVariants` (none) |
| packages/foundation/ui-system/ui/src/components/data-table/data-table-utils.ts:59 | schema-export `FilterOperators` (none) |
| packages/ontology/src/Pointers.rules.ts:378 | schema-export `ConceptLocal` (none) |
| packages/ontology/src/internal/terms.ts:105 | schema-export `Curie` (none) |
| packages/review/src/Draft/values/Count.value.ts:11 | schema-export `Count` (none) |
| packages/review/src/Region/PhoneDrawer.browser.ts:12 | error `PhoneDrawerChunkNotLoaded` (none) |
| packages/review/src/Region/values/Cells.value.ts:13 | schema-export `Cells` (none) |
| packages/review/src/SavedProgress/SavedFile.browser.ts:27 | error `FileNotKept` (none) |
| packages/tooling/tool/cli/src/commands/Infra/DatabaseDump.task.ts:116 | opaque `ListedTable` (none) |
| packages/tooling/tool/cli/src/commands/Infra/DatabaseDump.task.ts:132 | opaque `ListedTables` (none) |
| packages/tooling/tool/cli/src/commands/Laws/Assertions.check.ts:285 | opaque `Override` (none) |
| packages/tooling/tool/cli/src/commands/Laws/Assertions.check.ts:298 | opaque `KitOverride` (none) |
| packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts:780 | opaque `RootDeclared` (none) |
| packages/tooling/tool/cli/src/commands/Laws/OntologyTerms.check.ts:116 | opaque `Enrolled` (none) |
| packages/tooling/tool/cli/src/commands/Laws/internal/blocksCode.ts:46 | schema-export `BlockKind` (none) |
| packages/tooling/tool/cli/src/commands/Scratch/Scratch.task.ts:653 | opaque `Included` (none) |
| packages/usage/domain/src/Allowance/Allowance.state.ts:33 | schema-export `UtcDay` (none) |

#### no name to take: 0

| where | what |
| --- | --- |

#### built in a function: 1

| where | what |
| --- | --- |
| packages/catalog/host/src/Answerer.adapter.ts:31 | opaque `Answer` (literal) |

#### name given twice: 28

| where | what |
| --- | --- |
| packages/catalog/domain | `TakeBackCounts`: packages/catalog/domain/src/Draft/values/ImportBatch.value.ts:60 (opaque), packages/catalog/domain/src/Import/values/TakeBackCounts.value.ts:10 (opaque) |
| packages/catalog/domain | `Untouched`: packages/catalog/domain/src/Group/Group.state.ts:48 (opaque), packages/catalog/domain/src/Row/Row.state.ts:40 (opaque) |
| packages/catalog/domain | `Decided`: packages/catalog/domain/src/Group/Group.state.ts:94 (opaque), packages/catalog/domain/src/Import/values/Decided.value.ts:69 (schema-export), packages/catalog/domain/src/Row/Row.state.ts:96 (opaque) |
| packages/catalog/domain | `State`: packages/catalog/domain/src/Group/Group.state.ts:146 (schema-export), packages/catalog/domain/src/Import/Import.state.ts:325 (schema-export), packages/catalog/domain/src/Item/Item.state.ts:101 (schema-export), packages/catalog/domain/src/Row/Row.state.ts:137 (schema-export) |
| packages/catalog/domain | `TakenBack`: packages/catalog/domain/src/Import/Import.state.ts:247 (opaque), packages/catalog/domain/src/Import/values/TakenBack.value.ts:27 (opaque), packages/catalog/domain/src/Import/values/TookBack.value.ts:24 (opaque) |
| packages/catalog/domain | `Removed`: packages/catalog/domain/src/Import/Import.state.ts:283 (opaque), packages/catalog/domain/src/Item/Item.state.ts:74 (opaque) |
| packages/catalog/domain | `Outcome`: packages/catalog/domain/src/Import/commands/AuthorizeConfirmPlanExpiry.command.ts:25 (schema-export), packages/catalog/domain/src/Item/commands/CreateItem.command.ts:33 (schema-export), packages/catalog/domain/src/Item/commands/RemoveItem.command.ts:34 (schema-export), packages/catalog/domain/src/Item/commands/RestoreItem.command.ts:34 (schema-export) |
| packages/catalog/domain | `Row`: packages/catalog/domain/src/Reading/values/Row.value.ts:16 (opaque), packages/catalog/domain/src/Row/Row.aggregate.ts:40 (block) |
| packages/catalog/domain | `Patch`: packages/catalog/domain/src/Review/values/Patch.value.ts:26 (schema-export), packages/catalog/domain/src/values/Patch.value.ts:13 (schema-export) |
| packages/catalog/domain | `Undone`: packages/catalog/domain/src/Row/values/Undone.value.ts:21 (opaque), packages/catalog/domain/src/values/ActStanding.value.ts:61 (opaque) |
| packages/catalog/host | `Scope`: packages/catalog/host/src/DraftStore.adapter.ts:69 (opaque), packages/catalog/host/src/internal/importKit.ts:63 (opaque) |
| packages/catalog/host | `OwnerRow`: packages/catalog/host/src/DraftStore.adapter.ts:75 (opaque), packages/catalog/host/src/ImportBatchStore.adapter.ts:62 (opaque) |
| packages/catalog/host | `Asked`: packages/catalog/host/src/ImportBatchStore.adapter.ts:72 (opaque), packages/catalog/host/src/ImportResultStore.adapter.ts:43 (opaque) |
| packages/foundation/ui-system/ui | `SearchText`: packages/foundation/ui-system/ui/src/TableSearch.runtime.ts:28 (class), packages/foundation/ui-system/ui/src/values/SearchText.value.ts:15 (schema-export) |
| packages/tooling/tool/cli | `VersionSpec`: packages/tooling/tool/cli/src/Specifier.schema.ts:372 (opaque), packages/tooling/tool/cli/src/commands/VersionSync/VersionSync.task.ts:95 (schema-export) |
| packages/tooling/tool/cli | `Found`: packages/tooling/tool/cli/src/Sync.rules.ts:94 (opaque), packages/tooling/tool/cli/src/commands/Infra/InfraSetup.schema.ts:536 (opaque) |
| packages/tooling/tool/cli | `TestFile`: packages/tooling/tool/cli/src/Text.schema.ts:367 (schema-export), packages/tooling/tool/cli/src/commands/Mutants/Mutants.schema.ts:286 (class) |
| packages/tooling/tool/cli | `TurboTask`: packages/tooling/tool/cli/src/Turbo.schema.ts:29 (schema-export), packages/tooling/tool/cli/src/commands/Check/CheckSummary.schema.ts:53 (class) |
| packages/tooling/tool/cli | `PackageManifest`: packages/tooling/tool/cli/src/commands/Alchemy/Alchemy.schema.ts:94 (class), packages/tooling/tool/cli/src/commands/ConfigSync/ConfigSync.task.ts:76 (class) |
| packages/tooling/tool/cli | `CommitSha`: packages/tooling/tool/cli/src/commands/Alchemy/Alchemy.schema.ts:308 (schema-export), packages/tooling/tool/cli/src/commands/Release/Release.task.ts:78 (schema-export) |
| packages/tooling/tool/cli | `RunOnWire`: packages/tooling/tool/cli/src/commands/Ci/CiGitHub.service.ts:149 (opaque), packages/tooling/tool/cli/src/commands/Pr/MergeGitHub.service.ts:69 (opaque) |
| packages/tooling/tool/cli | `PackageJson`: packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.schema.ts:344 (opaque), packages/tooling/tool/cli/src/commands/Laws/OntologyTerms.check.ts:329 (opaque) |
| packages/tooling/tool/cli | `Version`: packages/tooling/tool/cli/src/commands/Deps/Deps.task.ts:175 (opaque), packages/tooling/tool/cli/src/commands/Release/ReleaseVersion.rules.ts:41 (opaque) |
| packages/tooling/tool/cli | `EffectPackageManifest`: packages/tooling/tool/cli/src/commands/EffectIdioms/EffectIdioms.schema.ts:286 (opaque), packages/tooling/tool/cli/src/commands/SchemaIdioms/SchemaIndexExtract.task.ts:44 (opaque) |
| packages/tooling/tool/cli | `Role`: packages/tooling/tool/cli/src/commands/Infra/InfraSetup.schema.ts:42 (schema-export), packages/tooling/tool/cli/src/commands/Pr/Provenance.schema.ts:382 (schema-export) |
| packages/tooling/tool/cli | `Carried`: packages/tooling/tool/cli/src/commands/Laws/Defaults.check.ts:299 (opaque), packages/tooling/tool/cli/src/commands/Laws/internal/ledger.ts:139 (opaque) |
| packages/tooling/tool/cli | `Verdict`: packages/tooling/tool/cli/src/commands/Laws/internal/eventPropsCode.ts:136 (schema-local), packages/tooling/tool/cli/src/commands/Laws/internal/refCallbacksCode.ts:334 (schema-export), packages/tooling/tool/cli/src/commands/Mutants/Mutants.schema.ts:474 (schema-export) |
| packages/tooling/tool/cli | `Read`: packages/tooling/tool/cli/src/commands/Laws/internal/ontologyTermsCode.ts:85 (opaque), packages/tooling/tool/cli/src/commands/Mutants/Mutants.task.ts:595 (opaque) |

#### The old measure: a leaf name in more than one file of its package: 14 of 1766

| package | name | files |
| --- | --- | --- |
| packages/catalog/contract | RowOutcome | packages/catalog/contract/src/Import/values/ReviewOutcome.value.ts, packages/catalog/contract/src/Import/values/RowOutcome.value.ts |
| packages/tooling/tool/cli | VersionSpec | packages/tooling/tool/cli/src/Specifier.schema.ts, packages/tooling/tool/cli/src/commands/VersionSync/VersionSync.task.ts |
| packages/tooling/tool/cli | Found | packages/tooling/tool/cli/src/Sync.rules.ts, packages/tooling/tool/cli/src/commands/Infra/InfraSetup.schema.ts |
| packages/tooling/tool/cli | TestFile | packages/tooling/tool/cli/src/Text.schema.ts, packages/tooling/tool/cli/src/commands/Mutants/Mutants.schema.ts |
| packages/tooling/tool/cli | TurboTask | packages/tooling/tool/cli/src/Turbo.schema.ts, packages/tooling/tool/cli/src/commands/Check/CheckSummary.schema.ts |
| packages/tooling/tool/cli | PackageManifest | packages/tooling/tool/cli/src/commands/Alchemy/Alchemy.schema.ts, packages/tooling/tool/cli/src/commands/ConfigSync/ConfigSync.task.ts |
| packages/tooling/tool/cli | CommitSha | packages/tooling/tool/cli/src/commands/Alchemy/Alchemy.schema.ts, packages/tooling/tool/cli/src/commands/Release/Release.task.ts |
| packages/tooling/tool/cli | RunOnWire | packages/tooling/tool/cli/src/commands/Ci/CiGitHub.service.ts, packages/tooling/tool/cli/src/commands/Pr/MergeGitHub.service.ts |
| packages/tooling/tool/cli | PackageJson | packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.schema.ts, packages/tooling/tool/cli/src/commands/Laws/OntologyTerms.check.ts |
| packages/tooling/tool/cli | Version | packages/tooling/tool/cli/src/commands/Deps/Deps.task.ts, packages/tooling/tool/cli/src/commands/Release/ReleaseVersion.rules.ts |
| packages/tooling/tool/cli | EffectPackageManifest | packages/tooling/tool/cli/src/commands/EffectIdioms/EffectIdioms.schema.ts, packages/tooling/tool/cli/src/commands/SchemaIdioms/SchemaIndexExtract.task.ts |
| packages/tooling/tool/cli | Role | packages/tooling/tool/cli/src/commands/Infra/InfraSetup.schema.ts, packages/tooling/tool/cli/src/commands/Pr/Provenance.schema.ts |
| packages/tooling/tool/cli | Verdict | packages/tooling/tool/cli/src/commands/Laws/internal/eventPropsCode.ts, packages/tooling/tool/cli/src/commands/Laws/internal/refCallbacksCode.ts, packages/tooling/tool/cli/src/commands/Mutants/Mutants.schema.ts |
| packages/tooling/tool/cli | Read | packages/tooling/tool/cli/src/commands/Laws/internal/ontologyTermsCode.ts, packages/tooling/tool/cli/src/commands/Mutants/Mutants.task.ts |

