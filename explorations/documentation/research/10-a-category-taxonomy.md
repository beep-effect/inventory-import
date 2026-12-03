---
type: Research
title: "A @category taxonomy: what the tag holds today, what the file's kind already says, and three designs"
description: "A census of every @category value in this repository (2,948 tags, 60 values, apart from the vendored kit's 667), set beside Effect's 195 values and 50-value skill list, beep-effect's closed list of 80, and this repository's registry of 63 file kinds; how often the tag repeats the kind or follows from the declaration's form; what a category is for in the published reference; and three designs (Effect's roles closed, role plus generated kind facet, two written facets), each with its values, decision tests, mapping, laws, generation and cost."
from: explorations/documentation
---

# A `@category` taxonomy

Read on 2026-12-03 in the worktree `.claude/worktrees/documentation` at `79d29c24`. Effect at
`~/YeeBois/references/effect/effect` (`07c9262e73`, research 02), beep-effect at `~/YeeBois/projects/beep-effect`.
The eight answered decisions of this packet (`decisions/`) bind what follows; none of them is about categories. The capture asks for
this: "re-evaluate our `@category` taxonomy to be more semantically correct & useful" (`CAPTURE.md:38-39`).

## Method, and what it does not cover

- **Scope.** Every file git tracks under a `src/` folder in `apps/` or `packages/` (tooling included, as
  `packages/tooling/...`), with a code extension, outside `node_modules`, `dist` and any path containing
  `generated`: 1,563 files. A file whose first line is `// Vendored from beep-effect ` is the kit and is counted
  apart (the marker `isVendored` reads, `packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts`, `isVendored`).
- **Tool.** A throwaway Python census in the session's scratchpad (not committed, not in the repository): every
  `/** … */` block holding `@category`, the value, the file's ending (the last dot-part of the base name, as the
  registry's `endingOf` reads it), and the declaration after the block classified by regular expression into a
  form (class by what it extends, interface, type, namespace, function, a `const` by its initializer: arrow, `dual`,
  `Effect.fn`, schema, `Layer`, `Command`, `Metric`, other). It is regex, not a TypeScript parse.
- **Cross-check.** `git grep -h -o -E '@category[ \t]+[^*@]+' -- 'apps/*/src/**' 'packages/**/src/**' | wc -l` gives
  3,619 lines; the census holds 3,615. The 4 apart: 3 in `packages/foundation/modeling/identity/src/internal/generated/Registry.data.ts`
  (excluded as generated) and 1 inside a string literal in `SchemaIndexExtract.task.ts`.
- **Agreement with research 04.** 2,948 own tags, of which 13 sit on unexported declarations; 2,935 on exports,
  the figure research 04 gives (`04-this-repository-census.md:99`). (Checker: a second census finds 9 tags on
  unexported declarations, e.g. `Session.task.ts:295`, `ReleaseVersion.rules.ts:41`; the difference is 4 tags.)
- **The denominator of exports.** This report uses 8,828 exported declarations; research 04 counts 8,794
  (`04-this-repository-census.md:67`), and the checker's own regex count is 8,780. The percentages over all exports
  below move by under half a point with either figure.
- **Not read or not run:** the TypeScript checker (forms are regex-classified; a `const` typed by an alias whose
  initializer is a call I did not recognise lands in "other value"); the 524 tags design B leaves to a reader were
  not read one by one; how effect.website renders categories (research 02 left it open too); JSON-LD consumers
  beyond research 08's shape. Research 08 appeared in the folder while this was written and was read only for its
  category rows.

- **Checked by a second reader** (independent census, same scope): the totals (2,948 / 537 / 60; kit 667 / 61 /
  25), every top-30 count, the area split, the per-kind table, the 237 single-value files, Effect's 11,590 / 195 /
  553 / 43 and its off-list counts, beep's 80 values, 49 aliases and 8 rejected values, both coverage figures, the
  63 kinds, the 2,546 twins over all exports, the 405 subject files and 2,005 tags, and the predictability by kind
  (52.7%) were re-derived and agree; by form and by kind and form a cruder classifier gives 66.5% and 80.4%. Not
  re-derived: the design mappings (A's 1,945/419/584, B's 1,950/474/524), only their sums checked. The 992 tags that name their kind depend on the synonym list; the checker's gives 1,006.

## 1. This repository's census

**2,948 tags in 537 files, 60 distinct values**, apart from the kit. By area: `apps/` 173 tags in 43 files,
`packages/` outside tooling 1,521 in 290, `packages/tooling` 1,254 in 204.

The top 30, each with three exports from three different files (path:line is the declaration):

| Value | Tags | Files | Three examples |
| --- | ---: | ---: | --- |
| models | 886 | 254 | `CommandFailed` namespace (`apps/inventory/cli/src/Cli.errors.ts:27`); `StepThrew` (`apps/inventory/cli/src/commands/Journey/Journey.errors.ts:25`); `Judged` (`apps/inventory/cli/src/commands/Journey/TwoReviewers.rules.ts:132`) |
| schemas | 619 | 193 | `NamedKey` (`apps/inventory/cli/src/commands/Journey/GridKeys.rules.ts:126`); `Expectation` (`apps/inventory/cli/src/commands/Journey/TwoReviewers.rules.ts:23`); `HostedModel` (`apps/model/src/HostedModel.schema.ts:27`) |
| rules | 544 | 140 | `passedThrough` (`apps/inventory/cli/src/Cli.rules.ts:26`); `authSchemaLines` (`apps/inventory/cli/src/commands/Auth/AuthSchema.rules.ts:38`); `kb` (`apps/inventory/cli/src/commands/Build/BundleReport.rules.ts:75`) |
| errors | 94 | 31 | `CommandFailed` class (`apps/inventory/cli/src/Cli.errors.ts:18`); `StepThrew` (`apps/inventory/cli/src/commands/Journey/Journey.errors.ts:16`); `SourcesUnreachable` (`apps/inventory/src/build/ReachableSources.service.ts:36`) |
| behavior | 91 | 54 | `writesOf` (`packages/catalog/domain/src/Draft/DraftRows.projection.ts:546`); `writeOnce` (`packages/catalog/domain/src/Draft/DraftStore.memory.ts:244`); `reopenedLine` (`packages/catalog/domain/src/Draft/ImportActivity.rules.ts:33`) |
| rendering | 81 | 69 | `render` (`packages/tooling/tool/cli/src/Report.schema.ts:92`); `syncSentence` (`packages/tooling/tool/cli/src/Sync.schema.ts:388`); `ledgerBaseSentence` (`packages/tooling/tool/cli/src/commands/Ci/Ci.rules.ts:100`) |
| commands | 70 | 46 | `rootCommand` (`apps/inventory/cli/src/Root.command.ts:25`); `authCommand` (`apps/inventory/cli/src/commands/Auth/Auth.command.ts:16`); `authSchema` (`apps/inventory/cli/src/commands/Auth/AuthSchema.command.ts:100`) |
| constants | 67 | 32 | `nothingMissing` (`apps/inventory/cli/src/commands/Auth/AuthSchema.rules.ts:27`); `bundleFolder` (`apps/inventory/cli/src/commands/Build/BundleReport.rules.ts:58`); `seedFiles` (`apps/inventory/cli/src/commands/Db/Migrate.rules.ts:19`) |
| services | 64 | 35 | `AppShape` (`apps/inventory/cli/src/App.service.ts:52`); `JourneyShape` (`apps/inventory/cli/src/commands/Journey/Journey.service.ts:42`); `ReachableSourcesShape` (`apps/inventory/src/build/ReachableSources.service.ts:92`) |
| layers | 60 | 47 | `UsageSession` (`apps/model/src/Session.layer.ts:102`); `ModelSignIn` (`apps/model/src/SignIn.layer.ts:91`); `exporterFor` (`apps/model/src/Telemetry.layer.ts:95`) |
| use-cases | 38 | 13 | `classifyEffectModules` (`packages/tooling/tool/cli/src/commands/EffectIdioms/EffectIdioms.task.ts:85`); `extractEffectModules` (`.../EffectIdiomsExtract.task.ts:273`); `editedIn` (`packages/tooling/tool/cli/src/commands/Hook/EditHook.task.ts:139`) |
| rejections | 33 | 14 | `NotPermitted` (`packages/catalog/domain/src/Import/Import.rejection.ts:33`); `PlanBehind` (`packages/catalog/domain/src/Import/commands/ConfirmImport.command.ts:40`); `HasItemsInForce` (`packages/catalog/domain/src/Import/commands/RemoveImport.command.ts:29`) |
| utilities | 22 | 9 | `parseResult` (`packages/foundation/modeling/csv/src/Csv.ts:350`); `describeFinding` (`.../csv/src/CsvDiagnostic.schema.ts:508`); `delimiterName` (`.../csv/src/CsvOptions.schema.ts:53`) |
| events | 20 | 19 | `Event` (`packages/catalog/domain/src/Group/events/GroupDecided.event.ts:29`); `Event` (`.../Group/events/GroupUndone.event.ts:23`); `Event` (`.../Import/events/ActCounted.event.ts:30`) |
| ids | 19 | 2 | `AuthUserId` (`packages/drivers/better-auth/src/BetterAuth.schema.ts:36`); `OrganizationId` (`packages/kernel/src/Ids.id.ts:35`); only two files |
| readers | 19 | 3 | `readGrepHits` (`packages/tooling/tool/cli/src/GitAnswer.schema.ts:96`); `readerOf` (`packages/tooling/tool/cli/src/Text.schema.ts:117`); `envLinesOf` (`.../Infra/InfraSetup.schema.ts:334`) |
| sometimes | 16 | 1 | `AnImportCanBeStaged` (`packages/catalog/domain/src/Catalog.rules.ts:322`); one file |
| behaviour | 14 | 5 | `bindingsFromStack` (`apps/model/src/Bindings.rules.ts:87`); `memberPathOf` (`apps/model/src/HostedModel.schema.ts:81`); `verdictOn` (`apps/model/src/Session.layer.ts:45`) |
| handlers | 14 | 5 | `accessHandlers` (`packages/access/domain/src/Access.handlers.ts:18`); `recentActivity` (`.../Activity/Activity.handler.ts:20`); `listPeople` (`.../People/People.handler.ts:68`) |
| codecs | 13 | 1 | `container` (`packages/foundation/modeling/xlsx/src/Xlsx.ts:445`); one file |
| configuration | 13 | 5 | `EFFECT_MODULE_INDEX_DIRECTORY` (`.../EffectIdioms/EffectIdiomsRender.rules.ts:25`); `EFFECT_NEED_TITLES` (`.../EffectModuleNeeds.data.ts:26`); `SCHEMA_PRIMITIVE_HEADS` (`.../SchemaIdioms/SchemaIdiomTells.data.ts:12`) |
| programs | 12 | 3 | `ghOf` (`packages/tooling/tool/cli/src/Gh.task.ts:22`); `ledgerBaseStep` (`.../Ci/Ci.task.ts:162`); `mergeThroughGate` (`.../Pr/PrMerge.task.ts:38`) |
| formatting | 12 | 5 | `tableProblemSentence` (`.../EffectIdioms/EffectIdioms.schema.ts:425`); `tableCell` (`.../EffectIdiomsRender.rules.ts:42`); `spliceFooter` (`.../Pr/Provenance.rules.ts:263`) |
| metrics | 10 | 6 | `httpRequests` (`apps/inventory/src/server/Telemetry.metrics.ts:16`); `pageLoads` (`apps/inventory/src/web/lib/Otlp.metrics.ts:15`); `importRows` (`packages/catalog/domain/src/Import/Import.metrics.ts:17`) |
| invariants | 9 | 1 | `NoTwoRowsHoldTheSameChange` (`packages/catalog/domain/src/Catalog.rules.ts:205`); one file |
| parsing | 9 | 6 | `moduleDocSummary` (`.../EffectIdiomsExtract.task.ts:87`); `parseIdiomSource` (`.../IdiomHook/IdiomHook.rules.ts:51`); `simpleCommands` (`.../Pr/PrHook.rules.ts:83`) |
| ports | 8 | 4 | `AuditTrailStoreShape` (`packages/access/domain/src/Activity/AuditTrailStore.port.ts:32`); `PeopleStoreShape` (`.../People/PeopleStore.port.ts:142`); `MemberDirectoryShape` (`.../Session/MemberDirectory.port.ts:38`) |
| references | 7 | 3 | `ModelWorkerEnv` (`apps/model/src/Bindings.rules.ts:67`); `ModelWorkerCollector` (`apps/model/src/Telemetry.layer.ts:77`); `GivenSignInSecret` (`packages/infra/src/Inventory.stack.ts:85`) |
| stacks | 7 | 4 | `other` (`packages/infra/src/GitHub.stack.ts:406`); `inventory` (`packages/infra/src/Inventory.stack.ts:134`); `localStackState` (`packages/infra/src/InventoryDev.stack.ts:31`) |
| data | 7 | 4 | `tools` (`packages/tooling/tool/cli/src/Tools.data.ts:15`); `pageStart` (`.../Docs/CommandsPage.data.ts:20`); `forwardTargets` (`.../Forward/Forward.data.ts:16`) |

The other 30: constructors 6, queries 5, aggregates 5, combinators 5, tree 5, settings 4, decisions 4, tasks 4,
cli-commands 4, projections 3, sentences 2, relations 2, guards 2, middleware 2, predicates 2, and 1 each for
getters, streams, views, sagas, policies, runners, instances, loggers, reporters, secrets, equivalence, words,
annotations, validation, detection.

**The vendored kit**, apart: 667 tags in 61 files, 25 values, all from beep-effect's list but 2 `elements` (an alias
there). `identity` holds 403 of them, 224 of those `configuration` in one file, `packages.ts`. The kit is held by
hashes (`vendor.json`, "sha256 is of each file without its first (provenance) line"), so its tags cannot be
changed here; any law below must skip it, as every law already skips vendored files (`docs/standards/shapes.md:192`).

**What reads our tags: nothing.** The only code that reads `@category` is `SchemaIndexExtract.task.ts:183-210`,
and it reads Effect's own shipped declarations under `node_modules/effect` (its `@param repoRoot` at `:347` says
so). No law checks the value.

## 2. Effect's and beep-effect's lists

**Effect** (research 02, section a): 11,590 tags, 195 values over 587 public files; `models` 2,749, `constructors`
1,413, `schemas` 799, `utility types` 624, `combinators` 473. The skill lists 50 values in four groups
(`E/.agents/skills/jsdocs/categories.md:8-18`) and five boundaries ("services are contracts, tags identify services,
and layers provide them; getters retrieve values while accessors read context; errors model failures while error
handling recovers or maps them; models are domain data while utility types are type-level contracts; guards narrow
while predicates return booleans", `:20-24`). The checker tests presence only (`Jsdocs.ts:1573-1575`). The values
describe the shape of an operation; "The domain is the module" (research 02, `02-effect-jsdoc-conventions.md:95-96`).
Values Effect uses off its own list that matter here: `events` 49, `commands` 35, `formatting` 30, `handlers` 25,
`parsing` 6, `rules` 1 (same `rg` as research 02, filtered).

Effect's JSON model keeps the category beside two generated axes: `bucket: "value" | "type"` (`Jsdocs.ts:14`) and
`kind: "root-declaration" | "namespace" | "namespace-declaration" | "member"` (`Jsdocs.ts:296`), with
`tags.category: string | null` (`Jsdocs.ts:365-371`) on each `JSDocApi` record (`Jsdocs.ts:380-401`, `bucket` at
`:390`). So the model the decided tool ports already separates "what form" from "what role". A value and a type of
one name are two records there, told apart by `bucket` (`apiId` is `kind:bucket:fqn`, `Jsdocs.ts:2043-2044`), and
each carries its own required category: `Schema.Struct` the interface is `models` (`Schema.ts:3496`), the function
`constructors` (`Schema.ts:3604`).

**beep-effect**: `packages/tooling/library/repo-utils/src/schemas/JSDocCategories.ts` (509 lines, read whole).
80 values (`:35-116`) as a `LiteralKit` (`:130`); 49 aliases to a canonical value (`:210-260`), such as `accessors`
to `getters`, `domain-logic` to `services`, `elements` to `utilities`, `react` to `components`; 8 rejected values
each with a reason (`:262-271`): `core`, `exports`, `generated`, `module`, `modules`, `presentation`, `re-export`,
`re-exports` ("Re-exports are graph edges; category the exported symbol itself instead"). The six groups are in prose,
not the schema (beep-effect `.patterns/jsdoc-documentation.md:413-431`): Core API roles 22, Domain roles 11, Application and
ports 18, Data boundaries 10, UI and client state 7, Tooling and cross-cutting 12. The rule: "Choose the symbol's
semantic role rather than its file or architectural layer" (`:409-411`). Research 03 measured it closed on paper
only: 1,124 of 41,231 tags outside it, `models` 32.2% (`03-beep-effect-docgen.md:160-180`). beep's `tsdoc.json`
registers a `@domain` tag (`tsdoc.json:12`); `rg '^\s*\* @domain\b' packages` finds 0 uses.

**Coverage of our 2,948 tags:** beep's 80 values cover 2,045 (69.4%, 28 of our 60 values); Effect's 50 cover 1,838
(62.3%, 16 values). Both miss `rules` 544, `behavior` 91 and `rendering` 81; Effect's also misses `commands`,
`use-cases`, `events`.

## 3. The module kind already says most of it

The registry `kinds` (`Kinds.schema.ts:423-779`) has 63 kinds by ending, each with a `declares` sentence, the layers
that hold it and who imports it; `renamed` maps 3 more endings onto them (`:860`). Layers are a 13-value
`LiteralKit` (`:45-58`), and the UI kinds already carry a role word, `UiHolds`, 11 values (`:166-178`:
`components`, `atoms`, `runtime`, `machine`, `shape`, `functions`, `constants`, `browser`, `hooks`, `form`,
`entry`). Decision 18 (`explorations/module-taxonomy/DECISIONS.md:397-404`) put `@category` on "every block file of a
model" and nowhere else, rejecting "Tags on every export, everywhere"; `docs/building.md:243-245` says the same; 537
files carry the tag today (research 04 found the same, `04-this-repository-census.md:138-141`).

The tag against the file's kind, own tags:

| Kind (ending) | Tags | Files | Values | Distribution |
| --- | ---: | ---: | ---: | --- |
| schema | 847 | 64 | 17 | schemas 390, models 349, rules 20, readers 19, constants 15, utilities 14 |
| rules | 348 | 56 | 21 | rules 169, constants 38, models 22, behavior 20, errors 19, sometimes 16 |
| value | 286 | 79 | 6 | models 238, schemas 30, behavior 6, constants 5, rules 4, constructors 3 |
| check | 268 | 53 | 6 | rules 85, models 72, schemas 59, rendering 49, constants 2, use-cases 1 |
| task | 200 | 37 | 15 | rules 65, schemas 35, use-cases 35, models 20, programs 12, rendering 12 |
| no ending (library module) | 168 | 29 | 13 | schemas 61, models 39, rules 33, codecs 13, utilities 8, tree 5 |
| transition | 151 | 9 | 1 | rules 151 |
| command | 123 | 45 | 6 | commands 63, behavior 25, rejections 18, models 10, cli-commands 4, rules 3 |
| service | 74 | 23 | 8 | services 37, errors 13, models 11, layers 9 |
| errors | 68 | 12 | 3 | errors 43, models 20, schemas 5 |
| state | 60 | 5 | 4 | models 40, behavior 9, rules 9, constants 2 |
| event | 39 | 19 | 2 | events 20, behavior 19 |
| memory | 31 | 7 | 4 | layers 11, behavior 9, services 6, models 5 |
| port | 29 | 11 | 5 | services 14, ports 8, models 3, schemas 2, errors 2 |
| data | 21 | 8 | 5 | data 7, configuration 7, rules 5 |
| id | 19 | 1 | 2 | ids 13, models 6 |
| rejection | 18 | 5 | 3 | rejections 15, errors 2, models 1 |
| 27 more kinds | 198 | | | each ≤ 17 tags; `metrics` 10 all metrics, `handler` 9 all handlers, `aggregate` 5 all aggregates, `decision` 4 all decisions, `union` 14 all models |

Measured over all 2,948:

- **The tag names the kind in 992 tags (33.6%)**: the value is the kind's word or its plural or a synonym
  (`schema`/schemas, `rules`/rules, `transition`/rules, `command`/commands, `event`/events, `service`/services,
  `port`/ports, `handler`/handlers, `rejection`/rejections, `metrics`, `stack`/stacks, `aggregate`, `decision`,
  `data`/constants and the rest).
- **Predictability.** A rule "the commonest value for this key" is right for 52.7% of tags by kind alone (44 groups),
  67.7% by form alone (18 groups), 80.5% by kind and form together (206 groups). The form says more than the kind.
- **Fixed names in block files.** Every `.event.ts` exports `Event` (tagged `events`, 20) and `evolve` (`behavior`,
  19); every model `.command.ts` exports `Command` (`commands`, 18), `decide` (`behavior`, 17), `reply`
  (`behavior`, 7), `Outcome` (`models`, 9). There the tag is fully decided by kind and export name.
- **Twins.** 648 tags sit on a `type` or a `declare namespace` with the same name as a value in the same file (the
  `type X = typeof X.Type` and `namespace X { Encoded }` that schema-first asks for; a second census finds 660: 356
  on a `type`, 304 on a namespace, beside 510 `const` and 150 `class` values). 414 of them carry `models`
  where the value carries `schemas`, so one name sits under two headings on a module page. Over all exports the
  same count is 2,546 of 8,828 (28.8%).
- **One form, two values.** A schema class (`extends S.Class`, `S.Opaque`, `.extend<…>`) is tagged `schemas` 186
  times and `models` 149 times; in `.value.ts` files 59 against 11.
- **Values a form forbids are rare**: 0 function-role values (`rules`, `constructors`, `behavior`, `rendering`, …) on
  a class, type, interface or namespace; 8 data values (`schemas`, `models`) on a function, 6 of them `Csv.fromString`
  and kin, which return a schema (`packages/foundation/modeling/csv/src/Csv.ts:448`). The disorder is in the values,
  not between value and form.
- **Grouping within a page groups little.** 237 of 537 tagged files (44.1%) carry one value only; 159 carry two.
  Effect: 43 of 553 files (7.8%) carry one (`rg -o '^\s*\* @category (.*)$' -r '$1' -g '!**/internal/**' .` per file,
  awk tally). The single-value files are mostly `.value.ts` 161 tags, `.transition.ts` 151, `.rules.ts` 66.
- **`rules` is a form, not a role.** Its 544 tags sit on arrows 315, `Effect.fn` 111, plain values 82, duals 32. The
  registry defines the kind `rules` as "functions that ask for no service" (`Kinds.schema.ts:527-528`). A name
  heuristic (`is…`/`has…` predicate, `make…`/`from…` constructor, `to…`/`parse…` converting, `…Sentence`/`…Line`
  formatting) places 65 of the 544; 479 need a reader.
- **`Effect.fn` is most of the rest's programs** (checker). Of the 393 `rules` outside `.transition.ts`, 83 are
  `Effect.fn` consts, 52 of them the one exported law of a `.check.ts`. In a blind sample of 40 of the 393 (seed 10),
  every one of the 14 `Effect.fn`/`Effect.gen` exports that asks for `Repo` is a program by B's decision test below;
  26 of the 40 (65%) take one B role without hesitation, and 14 (35%) sit between `getters`, `converting` and
  `constructors` (`mkcertArgs`, `readKey`, `namedKey`, `rowEntry`, `mainHead`, `commandRows`, `errorType`, …).
- **Model properties are typed.** The 151 `rules` in `.transition.ts` are consts typed `Rule` (124,
  `packages/catalog/domain/src/Group/Group.transition.ts:14`, `type Rule = (transition: Transition) => boolean`, by
  `git grep -E '^export const [A-Z][A-Za-z]+: Rule\b' -- '*.transition.ts'`) or `Asked` (27, an `Effect.fn` typed
  `(transition: Transition) => Effect.Effect<boolean, never, CurrentActor>`, `Import.transition.ts:27`), and the
  16 `sometimes` and 9 `invariants` are typed `Sometimes` and `Invariant<…>` (`packages/catalog/domain/src/Catalog.rules.ts`).
  Their role can be read from the type.

## 4. What a category is for

| Use | What it needs from the value | Today |
| --- | --- | --- |
| Group a module page's exports (`# <category>` sections, docgen `Printer.ts:281`, `:318-325`, research 01) | several values inside one module, each meaning the same everywhere | 44.1% of files have one value; twins split one name over two headings |
| A facet across modules ("every predicate", "every error") | a closed list, the same word for the same role | 60 values, `behavior`/`behaviour`, `commands`/`cli-commands`, `rules` covering most functions |
| The export's type in JSON-LD and the graph | one term per value with a definition: research 08 makes each value a `DefinedTerm` in a `DefinedTermSet` and links an export to it by `keywords` (`08-json-ld-and-llms-txt.md:172-173`, `:193`, `:195`) | no definitions exist |
| Search and `llms.txt` | a `categories.md` page listing what each value means (`08-json-ld-and-llms-txt.md:138-140`) | none |

Two things follow. The domain facet (event, command, port, value) is the kind, and the registry already holds it with
a sentence for each (`declares`), so it can be a generated second facet with its own `DefinedTermSet`. And the form
(class, type, function, schema, `Layer`) is in the syntax tree, which the ported tool reads anyway, so the parts of a
role the form decides can be generated rather than written.

## 5. Three designs

Each list is meant as a `LiteralKit` in the docs tool (beep's machinery: aliases with a target, rejected values with a
reason), checked by `bun run beep docs` in `bun run check`, over our files only (not the kit).

### Design A: Effect's role list, trimmed and closed, written on every export

**Values (20), Effect's spelling.** 16 are on the skill's list of 50; `formatting`, `commands`, `events` and
`handlers` are not, though Effect's code uses them off the list (30, 35, 49 and 25 tags, section 2).

| Value | Definition | Decision test | Forms it may sit on |
| --- | --- | --- | --- |
| models | a data type of the domain: a schema class, a struct's type, a union | Is it data a caller holds? | class, type, interface, namespace |
| schemas | a schema value: `S.Struct(…)`, `LiteralKit(…)`, a schema transformation | Is it a value you decode or encode with? | schema const, schema class |
| constructors | makes a value of the module's model from parts | Does it return the module's model, taking none? | function, dual, const |
| getters | reads a part or a derived value | Does it take the model and answer something else, not a boolean? | function, dual |
| predicates | answers true or false | Returns `boolean`? | function, dual |
| guards | narrows a type | Returns `x is T`? | function, dual |
| combinators | takes the model and gives the same model (evolve, decide, update) | Same type in and out? | function, dual |
| decoding | reads text or bytes into a model (parse, read) | Input is wire or text? | function, dual, schema const |
| formatting | writes a model as text a person or a file reads | Output is text? | function, dual |
| errors | a failure class and its twin | `TaggedError`, `Domain.Rejection`? | class, namespace |
| services | a `Context.Service` class and its `…Shape` | Is it a contract? | class, interface |
| layers | a `Layer` value | Does it provide a service? | const |
| constants | a fixed value or table | No input, no Effect? | const |
| configuration | settings read through `Config` | Read from the environment? | const, schema |
| metrics | a metric instrument | `Metric.*`? | const |
| commands | a command of the terminal or a domain command | `Command.make` or `Domain.Command`? | const, class |
| events | a domain event | `Domain.Event`? | class |
| handlers | what serves endpoints | `handleAll`, a group's handlers? | const |
| running | an Effect that does a job when run (a use case, a step) | Needs services, does work? | Effect.fn, const |
| testing | a property a proof checks (`Rule`, `Invariant`, `Sometimes`) | Typed as a model property? | const |

**Mapping:** 1,945 tags keep their value (models, schemas, errors, constants, services, layers, commands, events,
handlers, configuration, metrics and the five small Effect values); 419 move by one rename each (`rejections` to
errors, `behavior`/`behaviour` to combinators, `rendering`/`sentences`/`words` to formatting, `cli-commands` to
commands, `ports`/`middleware`/`references` to services, `use-cases`/`programs`/`tasks`/`runners`/`reporters` to
running, `readers`/`parsing` to decoding, `settings`/`secrets` to configuration, `data`/`annotations` to constants,
`ids` and the ten block words to models, `sometimes`/`invariants` to testing, `stacks`/`loggers` to layers, the
checks to predicates); 584 need a reader (`rules` 544, `utilities` 22, `codecs` 13, `tree` 5). 1,003 tags change value.

**Laws:** the closed list; the forms column above.
**Generated:** nothing; the value is written.
**Left wrong by design:** 671 tags still name their file's kind after the migration (events in event files, commands
in command files, services in service files); `schemas` 601 and `models` 327 still split one shape over two values.
**Cost if every export carries one:** 5,893 exports of 8,828 have no tag today, each written by hand.

### Design B: the role as `@category`, the kind and the form as generated facets (recommended)

The JSON model gets three facets for each export. **`kind`** from the file's ending, through the registry (63 kinds,
plus `module` for a library file named for its module), with the registry's `declares` sentence as its definition.
**`form`** from the syntax (class, function, dual, type, interface, namespace, schema, constant). **`category`**, the
role within the module, from a closed list in which no value is a domain word: events, commands, ports, rejections,
aggregates and rules are the kind's to say.

**Values (13):**

| Value | Definition | Decision test | Written or generated |
| --- | --- | --- | --- |
| models | a shape of data: a schema (class or value), a type, a union, a block class (`Domain.Event`, `Domain.Command`, `Domain.Aggregate`, `Domain.Decision`) | Is it a shape a caller holds or decodes? | generated from form |
| errors | a failure: a `TaggedError` class, a `Domain.Rejection` | Can it be in an Effect's error channel? | generated from form |
| services | a `Context.Service` or `Context.Reference` class, and its `…Shape` interface | Is it asked for with `yield*`? | generated from form |
| layers | a `Layer` value | Is its initializer `Layer.*`? | generated from form |
| properties | a statement a proof checks over every state or step: `Rule`, `Invariant`, `Sometimes` | Is it typed as one? | generated from its type |
| programs | an Effect that does a job: a terminal command, a task's step, a use case, a handler group | Does running it do work with services? | generated for `Command.make`; written otherwise |
| constructors | makes the module's model from parts | Returns the model, takes no model? | written |
| getters | reads a part of a model or a derived value that is not a boolean | Takes the model, answers another type? | written |
| predicates | answers true or false, type guards included | Returns `boolean` or `x is T`? | written |
| combinators | takes a model and gives the next one of the same type (`evolve`, `decide`, an update) | Same model in and out? | written |
| converting | between a model and another representation: parse, read, decode, encode | Crosses text, bytes or wire? | written |
| formatting | text a person or a file reads: a sentence, a line, a table cell | Returns a string for reading? | written |
| constants | a fixed value or table: settings, data, a metric instrument | No input? | written; generated for `Metric.*` |

A twin (`type X` or `namespace X` beside a value `X`) carries no tag: the model merges it into its value's record.
This departs from Effect, whose model keeps the type as a record of its own (`bucket: "type"`) with its own required
category (section 2); the port would add the merge.

**A cheaper written pile (checker).** `programs` can also be generated for an `Effect.fn` or `Effect.gen` const whose
Effect asks for a service: 83 of the 393 `rules` read below are `Effect.fn`, and in the sample of section 3 all such
were programs. That would take the reading from 524 to about 441.

**Mapping of today's tags:** 1,950 (66.1%) are generated: 898 `models` from schema and block forms, 648 twins, 176
`properties` (the 151 transition rules, 16 `sometimes`, 9 `invariants`), 81 `errors`, 73 `services`, 36 `layers`,
28 `programs` from `Command.make`, 10 `constants` from `Metric.*`. 474 move by one rename (`rendering`,
`formatting`, `sentences`, `words` to formatting; `constants`, `data`, `configuration`, `settings`, `secrets`,
`annotations`, `metrics` to constants; `use-cases`, `programs`, `tasks`, `runners`, `reporters`, `commands` on
functions, `handlers` to programs; `parsing`, `codecs`, `readers` to converting; `behavior`/`behaviour` to
combinators; `guards`, `detection`, `validation`, `equivalence` to predicates). **524 need a reader**: `rules` 393,
`schemas` 37 and `models` 35 on non-schema forms, `utilities` 22, the block words on non-class forms 19, `references`
7, `stacks` 6, `tree` 5. 1,834 tags change value; 1,114 stay.

After it, once twins merge, 2,300 records: `models` 898 (39.0%), the 524 to be read, `properties` 176, `programs`
126, `combinators` 110, `constants` 99, `formatting` 96, `errors` 81, `services` 73, `layers` 62, `converting` 41.
`models` is coarse alone, as beep's 32.2% is; the `kind` facet splits it into 32 kinds (`schema` 446, `value` 124,
`check` 59, `module` 57, `command` 39, `task` 37, `state` 21, …), which is the split a reader filters by.

**Laws:** the closed list; a written value on a form the generator decides is refused (the generator's value wins,
no second opinion); the written values only on functions, duals and plain consts; no tag on a twin; the kind facet
needs no law, since `block-files` already refuses an ending the registry does not know.
**Generated:** `models`, `errors`, `services`, `layers`, `properties`, and `programs` and `constants` where the
initializer says so; `kind` and `form` always.
**Cost if every export carries one:** 5,309 of 8,828 exports (60.1%) are generated; 3,519 need a written role, of
which 2,506 have no tag today.
**A word clash to know:** `errors`, `services` and `layers` are also the names of three kinds (`errors` 12 files,
`service` 23, `layer` 3). They are generated from the declaration's form, not written, so no one restates the file's
ending by hand; renaming them would leave Effect's vocabulary.

### Design C: two written facets, role and subject

`@category` takes B's 13 roles, and a second tag takes the subject: `@domain <subject>` (the tag beep-effect
registers and never uses, `tsdoc.json:12`), from a closed list of the product's nouns and the tooling's (`Import`,
`Row`, `Group`, `Item`, `People`, `Allowance`, `Draft`, `Laws`, `Ci`, `Docs`, …). A variant writes both in one value,
`@category import/predicates`; docgen would print it as one heading (it joins several values with ", ",
`Printer.ts:318-325`, research 01).

**What the subject adds:** 405 of the 537 tagged files (75.4%) already sit under a subject folder (`src/<Subject>/`
or `src/commands/<Subject>/`), 46 subjects; each of the eight product subjects counted is held by one to three
packages (`Import` 106 files, `Draft` 97, `Item` 58, `Review` 37, `Row` 24, `People` 23, `Allowance` 12, `Group` 6;
`git ls-files` over `src` paths). The path gives the subject for three files in four.
**Mapping:** B's mapping for `@category`, plus a subject on every tagged export: 2,948 new tags, 2,005 of them
in files under a subject folder, where the tag would equal the folder's name.
**Laws:** both lists closed; the subject equal to the folder where the file has one.
**Generated:** the subject wherever a folder names it, which makes the written tag redundant there.
**Cost if every export carries both:** 8,828 subject tags on top of B's.

## 6. Recommendation

**B.** The measurements point one way: the kind decides the tag's word in a third of the cases (992 tags), the form
decides more than the kind (67.7% against 52.7%), and the two together decide four in five (80.5%). What is left for
a person to write is the role of a function or a plain value, which neither the file nor the syntax says. B writes
only that, keeps Effect's words for it, gives the site and the graph a second facet (`kind`, 63 terms already defined
in `declares`) without a tag, and matches the model the tool is ported from, which already holds `bucket` and `kind`
apart from `category`. A costs less now (1,003 tags change, 584 read) but keeps 671 tags restating their file and
`schemas`/`models` split over one shape. C writes what the path already says for 75.4% of files.

**Cost of B, by kind of work:** a codemod for the 474 renames and the deletion of the 648 twin tags and the 1,302 other
generated tags (`bun run beep docs` writes the value into the model, the source keeps none); a reading for 524
tags, which is the documentation loop's lens work (research 07, pile 2: "generation where the kind decides it; a lens
otherwise", `07-the-loop-and-the-laws.md:209`); decision 18 superseded, since the facet is then on every export.

## Findings

1. 2,948 own `@category` tags in 537 files, 60 values; the kit adds 667 in 61 files (25 values, beep's) that the
   hashes freeze. No code here reads our tags.
2. 992 tags (33.6%) restate the file's kind; the commonest value per kind is right 52.7% of the time, per form
   67.7%, per kind and form 80.5%.
3. 237 of 537 tagged files (44.1%) have one value, so a module page groups nothing; Effect: 43 of 553 (7.8%).
4. 648 tags sit on a type or namespace twin of a value; 414 of them say `models` where the value says `schemas`.
   Over all exports, 2,546 of 8,828 are twins.
5. A schema class is `schemas` 186 times and `models` 149 times; only 8 tags put a data value on a function.
6. `rules` (544) is a form: arrows, `Effect.fn`, consts. A name heuristic places 65; 479 need a reader. 176 of the
   model-property tags are decidable from their `Rule` (124), `Asked` (27), `Invariant` or `Sometimes` type. Of the
   other 393, 83 are `Effect.fn` programs; a blind sample of 40 placed 26 (65%) in one B role, 14 between two.
7. beep's 80 values cover 69.4% of our tags, Effect's skill list 62.3%; both miss `rules`, `behavior`, `rendering`.
8. Design A: 1,003 tags change (419 renamed, 584 read); 671 still name their kind afterwards.
9. Design B: 1,950 tags (66.1%) generated, 474 renamed, 524 read; 60.1% of all 8,828 exports generated, 2,506
   untagged exports left to write.
10. Design C: the subject tag repeats the folder for 405 of 537 files (75.4%); beep registered `@domain` and used it 0
    times.

## Questions for Benjamin

1. **Which taxonomy?**
   - **B, role plus generated kind and form facets (Recommended)**: 13 roles, 66.1% of today's tags generated, no
     value repeats the file's ending; the site and the graph filter by kind for free.
   - A, Effect's 20 roles written everywhere: closest to Effect's practice, 1,003 tags change, 671 still restate the
     kind.
   - C, role and subject, two written tags: the subject repeats the folder for 75.4% of files.
2. **Which exports carry a category?** Decision 18 says a model's block files only; 537 files carry one today.
   - **Every export, generated where the form decides (Recommended)**: under B 5,309 of 8,828 cost nothing, and the
     site needs every record grouped; supersedes decision 18.
   - Every export of a package the site publishes, the rest none.
   - Decision 18 as written: strip the tags outside block files.
3. **Is a schema and its type twin one record under one value?** One shape carries both values today (186
   `schemas` against 149 `models` on schema classes; 414 of 648 twin tags say `models` where the value says
   `schemas`). Effect keeps the twin as its own record with its own category (`bucket: "type"`).
   - **One record, `models`, the twin folded in and the form facet saying "schema" (Recommended)**: one name, one
     heading, one term; 648 twin tags deleted; the port adds the merge Effect does not have.
   - Effect's way: two records, `schemas` (or `constructors`) on the value and `models` on the type, a law holding
     each to its form; 648 twin tags stay and are checked.
4. **Who places the tags no rule decides under B (524, about 441 if `programs` is generated from `Effect.fn`)?**
   - **The documentation loop proposes, a pull request per package, read before merge (Recommended)**: it is
     judgement, and research 07 puts it in the loop's lens.
   - One sweep by an agent in a single pull request.
   - By hand, as each file is next touched, with a ledger that only falls.
