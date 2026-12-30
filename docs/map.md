---
type: Reference
title: "The map"
description: "Generated from the structure: every module kind with what it holds, the layers that hold it, the one file to copy and the laws that hold it; every law with its reach; and every standard with its numbered rules counted and its reach; goals and explorations are described in their own indexes."
---

# The map

Written by `bun run beep docs map --write` from the module kinds' registry (`packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts`), each kind's guide beside it (`KindGuides.data.ts`), the laws of `bun run beep laws` with the reach each carries, the standards' frontmatter and numbered rules (explorations/ideal-architecture/decisions/2026-12-03-the-map-is-a-generated-docs-map-md.md). Never edit this page by hand: change the registry, a guide or a document, then run the command. `bun run beep docs check` refuses a page that is behind them, a file to copy that is not there or is of another kind, a law that `bun run beep laws` does not have, and a law or a standard that names no reach. [The reference point](reference.md) says which commit to read it at.

## Module kinds

A file's ending says what it is. Each row is one ending: what a file of it declares, the layers whose packages may hold it, the one file to copy when you write another, and the laws of `bun run check` that hold it (`bun run beep laws <law>` runs one). `laws block-files` refuses a file whose ending is not one of these, or that sits in a layer its row does not name. A kind no file of the repository has yet names no file to copy.

| Ending | What it holds | Layers | Copy | Laws |
| --- | --- | --- | --- | --- |
| `.id.ts` | one branded id, the file named for it; in the kernel, its ids | contract, domain, kernel | [`packages/catalog/contract/src/values/ConfirmId.id.ts`](../packages/catalog/contract/src/values/ConfirmId.id.ts) | `block-files`, `boundaries`, `module-folders`, `opaque-structs`, `schema-types`, `encoded` |
| `.value.ts` | one value object, the file named for it, with what is worked out of it | contract, domain, web, review, app, library | [`packages/catalog/contract/src/Item/values/Count.value.ts`](../packages/catalog/contract/src/Item/values/Count.value.ts) | `block-files`, `boundaries`, `pattern-keys`, `module-folders`, `opaque-structs`, `schema-types`, `encoded` |
| `.schema.ts` | a schema that is no value object: a wire shape, a tool's input, a registry | contract, domain, kernel, driver, client, infra, ontology, tool, app, library, local | [`packages/catalog/domain/src/Item/ItemText.schema.ts`](../packages/catalog/domain/src/Item/ItemText.schema.ts) | `block-files`, `boundaries`, `pattern-keys`, `opaque-structs`, `schema-types`, `encoded` |
| `.read.ts` | what an endpoint answers | contract | [`packages/catalog/contract/src/Item/Item.read.ts`](../packages/catalog/contract/src/Item/Item.read.ts) | `block-files`, `boundaries`, `opaque-structs`, `schema-types`, `encoded` |
| `.payload.ts` | what an endpoint takes | contract | [`packages/catalog/contract/src/Item/ItemQuery.payload.ts`](../packages/catalog/contract/src/Item/ItemQuery.payload.ts) | `block-files`, `boundaries`, `opaque-structs`, `schema-types`, `encoded` |
| `.catalog.ts` | the words for the cases of a schema | contract, client, kernel, web, review | [`packages/catalog/contract/src/Import/RowReason.catalog.ts`](../packages/catalog/contract/src/Import/RowReason.catalog.ts) | `block-files`, `boundaries` |
| `.contract.ts` | the context's HTTP groups; in an app, the Api that joins them | contract, app | [`packages/catalog/contract/src/Catalog.contract.ts`](../packages/catalog/contract/src/Catalog.contract.ts) | `block-files`, `boundaries` |
| `.rejection.ts` | a failure several callers handle | contract, domain | [`packages/catalog/domain/src/Item/Item.rejection.ts`](../packages/catalog/domain/src/Item/Item.rejection.ts) | `block-files`, `boundaries`, `reporting`, `schema-types` |
| `.command.ts` | one Domain.Command, its events and its rejections | contract, domain, ontology, tool, driver | [`packages/catalog/domain/src/Item/commands/CreateItem.command.ts`](../packages/catalog/domain/src/Item/commands/CreateItem.command.ts) | `block-files`, `boundaries`, `module-folders`, `scripts` |
| `.event.ts` | one Domain.Event and what it makes of a state | domain | [`packages/catalog/domain/src/Item/events/ItemCreated.event.ts`](../packages/catalog/domain/src/Item/events/ItemCreated.event.ts) | `block-files`, `boundaries`, `module-folders`, `opaque-structs`, `schema-types`, `encoded` |
| `.state.ts` | the tagged union of the states a subject is in, with the pure functions over it | domain, web | [`packages/catalog/domain/src/Item/Item.state.ts`](../packages/catalog/domain/src/Item/Item.state.ts) | `block-files`, `boundaries`, `pattern-keys` |
| `.transition.ts` | the rules of a step, each by its name | domain | [`packages/catalog/domain/src/Item/Item.transition.ts`](../packages/catalog/domain/src/Item/Item.transition.ts) | `block-files`, `boundaries` |
| `.union.ts` | one tagged union, the file named for it | domain | [`packages/catalog/domain/src/Item/events/ItemEvent.union.ts`](../packages/catalog/domain/src/Item/events/ItemEvent.union.ts) | `block-files`, `boundaries`, `unions` |
| `.sealed.ts` | one Domain.Sealed value | domain | none yet | `block-files`, `boundaries`, `unions` |
| `.rules.ts` | functions that ask for no service | contract, domain, kernel, driver, client, review, infra, ontology, tool, app, library, web | [`packages/catalog/domain/src/Item/ItemSearch.rules.ts`](../packages/catalog/domain/src/Item/ItemSearch.rules.ts) | `block-files`, `boundaries`, `pattern-keys`, `dual`, `words` |
| `.aggregate.ts` | one Domain.Aggregate | domain | [`packages/catalog/domain/src/Item/Item.aggregate.ts`](../packages/catalog/domain/src/Item/Item.aggregate.ts) | `block-files`, `boundaries`, `model-inputs` |
| `.decision.ts` | one Domain.Decision | domain | [`packages/catalog/domain/src/Review/Deciding.decision.ts`](../packages/catalog/domain/src/Review/Deciding.decision.ts) | `block-files`, `boundaries`, `model-inputs` |
| `.reference.ts` | one Context.Reference and its default | domain | [`packages/catalog/domain/src/Review/ItemsOfRow.reference.ts`](../packages/catalog/domain/src/Review/ItemsOfRow.reference.ts) | `block-files`, `boundaries`, `model-inputs` |
| `.context.ts` | one Domain.RequestContext | domain, kernel | [`packages/catalog/domain/src/Actor/Actor.context.ts`](../packages/catalog/domain/src/Actor/Actor.context.ts) | `block-files`, `boundaries` |
| `.model.ts` | the Domain.Model, and the Layer that merges its blocks' Lives | domain | [`packages/catalog/domain/src/Catalog.model.ts`](../packages/catalog/domain/src/Catalog.model.ts) | `block-files`, `boundaries`, `model-inputs` |
| `.middleware.ts` | one RpcMiddleware.Service | domain, kernel | [`packages/catalog/domain/src/Actor/Session.middleware.ts`](../packages/catalog/domain/src/Actor/Session.middleware.ts) | `block-files`, `boundaries` |
| `.api.ts` | one Domain.Api | domain | [`packages/catalog/domain/src/Catalog.api.ts`](../packages/catalog/domain/src/Catalog.api.ts) | `block-files`, `boundaries`, `model-inputs` |
| `.view.ts` | one Domain.View | domain | [`packages/catalog/domain/src/Import/ImportStatus.view.ts`](../packages/catalog/domain/src/Import/ImportStatus.view.ts) | `block-files`, `boundaries`, `model-inputs` |
| `.query.ts` | one Domain.Query | domain | [`packages/catalog/domain/src/Draft/ImportOutcomes.query.ts`](../packages/catalog/domain/src/Draft/ImportOutcomes.query.ts) | `block-files`, `boundaries`, `model-inputs` |
| `.stream.ts` | one Domain.Stream | domain | [`packages/catalog/domain/src/Draft/ImportActs.stream.ts`](../packages/catalog/domain/src/Draft/ImportActs.stream.ts) | `block-files`, `boundaries`, `model-inputs` |
| `.projection.ts` | one Domain.Projection | domain | [`packages/catalog/domain/src/Item/ItemRows.projection.ts`](../packages/catalog/domain/src/Item/ItemRows.projection.ts) | `block-files`, `boundaries`, `model-inputs` |
| `.policy.ts` | one Domain.Policy | domain | [`packages/catalog/domain/src/Item/WriteOnConfirm.policy.ts`](../packages/catalog/domain/src/Item/WriteOnConfirm.policy.ts) | `block-files`, `boundaries`, `model-inputs` |
| `.saga.ts` | one Domain.Saga | domain | [`packages/catalog/domain/src/Item/CreateItems.saga.ts`](../packages/catalog/domain/src/Item/CreateItems.saga.ts) | `block-files`, `boundaries`, `model-inputs` |
| `.rewrite.ts` | one Domain.Rewrite | domain | [`packages/catalog/domain/src/Item/ForgetItem.rewrite.ts`](../packages/catalog/domain/src/Item/ForgetItem.rewrite.ts) | `block-files`, `boundaries`, `model-inputs` |
| `.compaction.ts` | one Domain.Compaction | domain | none yet | `block-files`, `boundaries`, `model-inputs` |
| `.external.ts` | one Domain.ExternalSystem | contract, domain | none yet | `block-files`, `boundaries`, `model-inputs` |
| `.port.ts` | one Context.Service the model asks for | contract, domain, kernel | [`packages/catalog/domain/src/Item/ItemPages.port.ts`](../packages/catalog/domain/src/Item/ItemPages.port.ts) | `block-files`, `boundaries`, `service-shape` |
| `.ports.ts` | the context's ports, as one type | domain | [`packages/catalog/domain/src/Catalog.ports.ts`](../packages/catalog/domain/src/Catalog.ports.ts) | `block-files`, `boundaries`, `service-shape` |
| `.handler.ts` | what a group of endpoints does | domain | [`packages/catalog/domain/src/Import/Imports.handler.ts`](../packages/catalog/domain/src/Import/Imports.handler.ts) | `block-files`, `boundaries` |
| `.handlers.ts` | every handler of the context; in an app, of the app | domain, app | [`packages/catalog/domain/src/Catalog.handlers.ts`](../packages/catalog/domain/src/Catalog.handlers.ts) | `block-files`, `boundaries` |
| `.memory.ts` | the ports' in-memory twins | domain | [`packages/catalog/domain/src/Item/HeldItems.memory.ts`](../packages/catalog/domain/src/Item/HeldItems.memory.ts) | `block-files`, `boundaries`, `service-shape` |
| `.adapter.ts` | a port's Layer over a driver | host | [`packages/catalog/host/src/ItemPages.adapter.ts`](../packages/catalog/host/src/ItemPages.adapter.ts) | `block-files`, `boundaries`, `service-shape` |
| `.http.ts` | the context's endpoints, served | host | [`packages/catalog/host/src/Catalog.http.ts`](../packages/catalog/host/src/Catalog.http.ts) | `block-files`, `boundaries`, `reporting` |
| `.test-layer.ts` | a Layer for tests | host, driver | [`packages/catalog/host/src/CatalogTest.test-layer.ts`](../packages/catalog/host/src/CatalogTest.test-layer.ts) | `block-files`, `boundaries` |
| `.host.ts` | a model run on a platform | host, app | [`packages/catalog/host/src/Catalog.host.ts`](../packages/catalog/host/src/Catalog.host.ts) | `block-files`, `boundaries` |
| `.cron.ts` | what a host runs on a schedule | host | none yet | `block-files`, `boundaries` |
| `.singleton.ts` | what a host runs once across its nodes | host | none yet | `block-files`, `boundaries` |
| `.cli.ts` | an Api as commands of a terminal | host | none yet | `block-files`, `boundaries` |
| `.toolkit.ts` | an Api as tools of an assistant | host | none yet | `block-files`, `boundaries` |
| `.mcp.ts` | an Api served over MCP | host | [`packages/agent-briefings/host/src/Witness.mcp.ts`](../packages/agent-briefings/host/src/Witness.mcp.ts) | `block-files`, `boundaries` |
| `.route.ts` | one HTTP route outside an Api | host, app | [`apps/model/src/Model.route.ts`](../apps/model/src/Model.route.ts) | `block-files`, `boundaries` |
| `.config.ts` | settings read through Effect Config, named for their subject | host, app, driver | [`apps/inventory/src/server/Settings.config.ts`](../apps/inventory/src/server/Settings.config.ts) | `block-files`, `boundaries`, `defaults` |
| `.table.ts` | one Drizzle table, the file named in PascalCase for it, its const exported under the SQL table name, with its indexes and checks | host | [`packages/catalog/host/src/ItemRow.table.ts`](../packages/catalog/host/src/ItemRow.table.ts) | `block-files`, `boundaries` |
| `.relations.ts` | the Drizzle relations of a context's tables, which a query reads | host | [`packages/access/host/src/Auth.relations.ts`](../packages/access/host/src/Auth.relations.ts) | `block-files`, `boundaries` |
| `.screen.tsx` | one component, the screen, which places components and reads atoms: no other component, no atom built | web, app | [`packages/access/web/src/People/PeoplePage.screen.tsx`](../packages/access/web/src/People/PeoplePage.screen.tsx) | `block-files`, `boundaries`, `pattern-keys`, `component-names`, `fast-refresh`, `ref-callbacks`, `screens` |
| `.atoms.ts` | atoms, write atoms and functions that answer an atom | web, client, review, app, library | [`packages/access/web/src/People/People.atoms.ts`](../packages/access/web/src/People/People.atoms.ts) | `block-files`, `boundaries`, `atom-names`, `atom-builds` |
| `.runtime.ts` | the context's atom runtime, the factories that make a kit of atoms and the functions and Effects that work through the registry | web, client, review, app, library | [`packages/access/web/src/Access.runtime.ts`](../packages/access/web/src/Access.runtime.ts) | `block-files`, `boundaries`, `atom-builds`, `runs` |
| `.form.ts` | one form: the schema of its fields, the rules across them, its submit | web | [`packages/access/web/src/People/AddPerson.form.ts`](../packages/access/web/src/People/AddPerson.form.ts) | `block-files`, `boundaries` |
| `.service.ts` | one Context.Service and the Layer that makes it | kernel, driver, infra, ontology, tool, app | [`packages/tooling/tool/cli/src/Repo.service.ts`](../packages/tooling/tool/cli/src/Repo.service.ts) | `block-files`, `boundaries`, `service-shape` |
| `.errors.ts` | the tagged errors a package fails with | kernel, driver, tool, library | [`packages/tooling/tool/cli/src/Cli.errors.ts`](../packages/tooling/tool/cli/src/Cli.errors.ts) | `block-files`, `boundaries`, `reporting`, `die` |
| `.layer.ts` | one Layer that provides what others ask for, named for what it provides | app | [`apps/inventory/src/server/App.layer.ts`](../apps/inventory/src/server/App.layer.ts) | `block-files`, `boundaries`, `loggers` |
| `.main.ts` | a process's entry: it wires the Layers and runs. A host holds only src/bin.main.ts | local, web, ontology, tool, app, host, driver | [`packages/tooling/tool/cli/src/bin.main.ts`](../packages/tooling/tool/cli/src/bin.main.ts) | `block-files`, `boundaries`, `scripts` |
| `.stack.ts` | one Alchemy stack, or an entry of one | infra | [`packages/infra/src/Inventory.stack.ts`](../packages/infra/src/Inventory.stack.ts) | `block-files`, `boundaries` |
| `.data.ts` | a table of constants | web, review, ontology, tool, app, library | [`packages/access/web/src/Access.data.ts`](../packages/access/web/src/Access.data.ts) | `block-files`, `boundaries`, `words` |
| `.vocab.ts` | a vocabulary, as one registry value | kernel, library | [`packages/foundation/primitive/observability/src/Keys.vocab.ts`](../packages/foundation/primitive/observability/src/Keys.vocab.ts) | `block-files`, `boundaries`, `ontology-terms` |
| `.metrics.ts` | metric instruments, each once, and nothing else | domain, host, driver, app, library | [`packages/catalog/domain/src/Import/Import.metrics.ts`](../packages/catalog/domain/src/Import/Import.metrics.ts) | `block-files`, `boundaries`, `metrics` |
| `.component.tsx` | React components that are no screen, a flat compound: each named <Stem> or starting with it, its props <Component>Props | web, review, app, library | [`packages/access/web/src/People/PeopleTable.component.tsx`](../packages/access/web/src/People/PeopleTable.component.tsx) | `block-files`, `boundaries`, `pattern-keys`, `component-names`, `props-types`, `event-props`, `ref-callbacks`, `fast-refresh` |
| `.hook.ts` | a function a framework calls back: a React hook, a Better Auth hook | web, driver, review, app, library | [`packages/review/src/SavedProgress/SavedProgress.hook.ts`](../packages/review/src/SavedProgress/SavedProgress.hook.ts) | `block-files`, `boundaries`, `pattern-keys`, `exports` |
| `.browser.ts` | a browser API, as calls that answer an Option or an Effect | local, web, client, review, app, library | [`packages/access/web/src/Session/Session.browser.ts`](../packages/access/web/src/Session/Session.browser.ts) | `block-files`, `boundaries`, `runs` |
| `.check.ts` | one check of the repository: its finding's schema, the Effect that reports and its sentence | tool | [`packages/tooling/tool/cli/src/commands/Docs/Help.check.ts`](../packages/tooling/tool/cli/src/commands/Docs/Help.check.ts) | `block-files`, `boundaries` |
| `.task.ts` | the Effects a command of the terminal runs, with the schemas of what they report | tool | [`packages/tooling/tool/cli/src/commands/Alchemy/AlchemyCeiling.task.ts`](../packages/tooling/tool/cli/src/commands/Alchemy/AlchemyCeiling.task.ts) | `block-files`, `boundaries` |
| `.fixture.ts` | a third-party test runner's fixtures, adapted so its tests run behind the tool's own checks; only under a package's src/, so a test's own fixtures keep no kind | tool | [`packages/tooling/tool/app-map/src/Playwright.fixture.ts`](../packages/tooling/tool/app-map/src/Playwright.fixture.ts) | `block-files`, `boundaries` |

## Laws

Each law of `bun run beep laws`, what it checks and its reach: what another project can take of it. `kit` means `create-beep-app` carries it today; `offered to the kit`, that it fits any repository the kit makes and is not there yet; `offered to beep-effect`, that it fits every Effect codebase; `own`, that it is this app's alone (explorations/ideal-architecture/decisions/2026-12-03-a-reach-is-kit-offered-to-the-kit-beep-effect-or-own.md). A law carries its reach on its own command, as the `LawReach` annotation in `packages/tooling/tool/cli/src/commands/Laws/Laws.command.ts`, and a standard as the `reach:` key of its frontmatter (explorations/ideal-architecture/decisions/2026-12-03-each-law-and-standard-names-its-reach-on-itself.md).

| Law | What it checks | Reach |
| --- | --- | --- |
| `assertions` | No type assertion is written (oxlint, .oxlintrc.assertions.jsonc), and the ban's lists only shrink, and no comment turns its rule off | offered to beep-effect |
| `atom-builds` | No atom is built outside a .atoms.ts or a .runtime.ts, and Atom.family is called only in the package that holds perKey | own |
| `atom-names` | No exported name of a .atoms.ts file ends in Atom; a keyed atom ends in Of and a scoped one in Scope | own |
| `auth-table-writes` | No Drizzle or raw SQL write to Better Auth's tables in the access host outside named exceptions | own |
| `block-files` | Every block of a model is in a file of its own ending, and .command.ts and .external.ts hold only their block | offered to beep-effect |
| `boundaries` | Every workspace imports only what it declares and what its family and layer allow | offered to beep-effect |
| `cause-string` | No String(cause) or ${cause} outside a test: a cause is made text by Formatter.format | offered to beep-effect |
| `ci-partitions` | Every workspace's task of the full tier, each root law, the documentation laws and every CI browser journey command on disk is held exactly once by the partition table (CiPartitions.data.ts), whole or in every set, and every workspace, law, journey and profile rule a partition names exists; and every source file the nightly mutates is in exactly one mutation group (FallowGroups.data.ts) | own |
| `clients` | Each outside client has a caller and a test that import its package | own |
| `clones` | fallow duplication finds no clone group in the repository | own |
| `collections` | Every collection is HashMap, HashSet, MutableHashMap or MutableHashSet, never the native Map or Set | offered to beep-effect |
| `comment-paths` | No comment names a repository path: code is named in backticks or linked with {@link} | offered to beep-effect |
| `companion-links` | Checks both directions of every workspace companion pair | offered to beep-effect |
| `component-names` | A .screen.tsx declares one component named for its stem; every component a .component.tsx exports starts with its stem | own |
| `configs` | Type-check the root configuration files, verify Effect diagnostics across the repository and keep the DOM library out of the Workers | own |
| `conflict-markers` | No line of a merge conflict is left in any file git would commit | offered to the kit |
| `cycles` | Check for circular imports with Oxlint | offered to beep-effect |
| `decision-pointers` | Each decision: <slug> line names one decision file whose governs list names it back, and every governs entry resolves | offered to beep-effect |
| `defaults` | Absence, starting values and clean-ups are a schema's: no file holds more than its baseline | offered to beep-effect |
| `deprecated-apis` | No deprecated API is used, in any code file git would commit outside .agents | offered to beep-effect |
| `diagnostics` | No @effect-diagnostics directive turns a rule off, in any code file git would commit | offered to beep-effect |
| `die` | No Effect.die of a string or a template: a defect is Invariant or a named tagged error | offered to beep-effect |
| `direction-classes` | Screen layout uses logical directions | own |
| `discarded-nested-effect` | Find Effect.sync calls whose inner Effect is immediately discarded | offered to beep-effect |
| `doc-annotation-leads` | Each annotated schema or block leads with its description | offered to beep-effect |
| `doc-blocks` | Every export record has a doc block with a lead | offered to beep-effect |
| `doc-categories` | Each export has one category and agrees with its generated role | offered to beep-effect |
| `doc-findings` | Extracts every documentation law's findings of the package it runs in, in one start | offered to beep-effect |
| `doc-layout` | Each doc block orders its sections and gives each example one titled TypeScript fence | offered to beep-effect |
| `doc-ledgers` | Checks the documentation laws over every package's model in one process, no place allowed | offered to beep-effect |
| `doc-links` | Every documentation link resolves and each see tag says why to follow it | offered to beep-effect |
| `doc-overloads` | A dual documents its shared behavior and each calling form | offered to beep-effect |
| `doc-tags` | A declaration uses only the four allowed documentation tags | offered to beep-effect |
| `dual` | Every helper takes the value it acts on first and is dual, and so is every named generator of two values or more, but where an exception is named | offered to beep-effect |
| `empty-checks` | Every emptiness test is a predicate of effect/Array or effect/String, never .length against zero or "" | offered to beep-effect |
| `encoded` | Each schema's written-out Encoded is compared with its own by a generated type test | offered to beep-effect |
| `event-props` | Every prop named on<X> is a function, never an atom | own |
| `exports` | The package in this folder has exact exports, one for every component and hook | offered to beep-effect |
| `fallow-projects` | Every tsconfig git would commit that compiles files is named in typeAware.projects of .fallowrc.jsonc, and nothing else | own |
| `fast-refresh` | Every file of screens exports components only, so fast refresh keeps its state | offered to the kit |
| `fn-return` | Every Effect.fn and Effect.fnUntraced generator states Effect.fn.Return<A, E, R>, and no function returns Effect.gen | offered to beep-effect |
| `format` | Every file is as oxfmt writes it (oxfmt --check); nothing is written | kit |
| `format-hook` | Formats the file Claude Code's payload names with its checkout's oxfmt, for a checkout whose settings still call it; the edit hook is now hook edit, which formats the file and runs the laws | offered to the kit |
| `generated` | Every package's generated tests are written, in one process | offered to beep-effect |
| `hazards` | A hazard is a line // hazard: in a function's body and the Gotchas section of a declaration's doc block | offered to beep-effect |
| `identity` | Checks that each declaration takes its name from its package composer | offered to beep-effect |
| `imports` | Every Effect import comes from its module's own path under its one name | offered to beep-effect |
| `internals` | Each place a workspace breaks a rule of the public-surface standard, by rule, package, file and line. Owned breaks fail the check | offered to beep-effect |
| `keys` | No key-shaped string is in any file git would commit | offered to the kit |
| `late-checks` | A refusing step of ci.yml is a late check or an edit-stage law, and the edit stage is the laws hook edit runs | own |
| `law-inputs` | Every law task names its inputs or is listed as reading the whole tree | own |
| `literal-aliases` | Every named set of words is a LiteralKit, never a type alias that is a union of string literals, but in the files listed | offered to beep-effect |
| `literal-case` | Every literal member and tag is PascalCase, or its call carries the mark literal-case with why it keeps its spelling | offered to beep-effect |
| `locale-format` | Reader formatting goes through @beep/locale and catalogs are checked against their cases | own |
| `loggers` | No Logger.layer on the server that drops Logger.tracerLogger: a log line stays an event on its span | offered to beep-effect |
| `logging-privacy` | Check log arguments and keys, Redacted openings and schema diagnostics | offered to beep-effect |
| `lower` | Lower any ledger of a dual or shape-rules law to what the tree holds; since the sweep there is none | own |
| `metrics` | No metric made outside a .metrics.ts file, and none labelled past the allowed subset | offered to beep-effect |
| `misused-spread` | No class instance, iterable or string is spread, in any code file git would commit outside .agents | offered to beep-effect |
| `model-inputs` | Every file a model reaches through its relative imports is an input of verify | own |
| `module-folders` | Every file of a package with module folders sits in a listed module, every test in test/<Module>/ | offered to beep-effect |
| `module-headers` | Every module opens with a JSDoc header closed by @packageDocumentation, and every source module has one | offered to beep-effect |
| `native-arrays` | Every .includes, .slice, .at, .indexOf, .lastIndexOf, .sort, .reverse, .concat and Array.from is an effect/Array call | offered to beep-effect |
| `ontology-terms` | Every mark on a record is a typed helper's, where a gate reads it, and only the ontology package loads the vocabulary | own |
| `opaque-structs` | Every named struct schema is an S.Opaque class | offered to beep-effect |
| `option-identity` | Where the defaults law does not read, an Option with a fallback is O.getOrElse, never O.match with an identity onSome, but in the files listed | offered to beep-effect |
| `or-die` | No Effect.orDie or Effect.orDieWith in source: a failure a person can meet is typed, a defect is named at its place | offered to beep-effect |
| `pattern-keys` | Every export key of a UI package is the pattern key of a kind its layer opens, or a named exception | offered to beep-effect |
| `places` | Every place under a path that breaks the dual or a shape-rules law, excepted or not | own |
| `plural-helpers` | Plural words come from the catalog | own |
| `private-paths` | Check every repository file for private home paths and the scratchpad for private folders | offered to the kit |
| `process-exits` | No process.exit and no write to process.exitCode, in any first-party code file | offered to beep-effect |
| `promises` | No Promise is written: no async, await, new Promise, Promise.*, Promise type or .then chain | offered to beep-effect |
| `props-types` | Every exported component takes its props as <Component>Props, a type declared in its own file | own |
| `provenance` | No comment carries a date, a person's name, a goal's path or name, a plan step or a pull request number | offered to beep-effect |
| `readonly` | Every property of an object type or an interface is readonly, but in the files listed | offered to beep-effect |
| `record-counts` | Count dictionary keys with effect/Record.size | offered to beep-effect |
| `ref-callbacks` | Every ref is a DOM ref or a callback that stays the same across draws | own |
| `registry-order` | The root's package.json scripts and turbo.json's tasks are in name order | own |
| `reporting` | Every error class with a 4xx httpApiStatus declares [ErrorReporter.severity]: Warn for 409 and 429, Info else | offered to beep-effect |
| `runs` | No Effect.runFork, runPromise or runSync on the default runtime in browser code: the page's runtime runs it | own |
| `schema-messages` | Schema annotations describe values and a catalog words their issues | own |
| `schema-operations` | Use named schemas' own codecs, guards, equivalences and canonical presets | offered to beep-effect |
| `schema-types` | Every exported schema exports its types under its own name, and no code writes typeof X.Type | offered to beep-effect |
| `scopes` | No scope opened by hand without the guard that closes it on every exit | offered to beep-effect |
| `screens` | Every package with screens is in both lists the stylesheet is built from | own |
| `scripts` | Every runnable thing is a command on a CLI's bin.main.ts: no script file, interpreter line in a package.json or inline script in a workflow, and the root package.json keeps only the names of its closed list | offered to the kit |
| `scripts-hook` | The edit hook on Write: reads Claude Code's payload on standard input and refuses a new script file with exit 2 | offered to the kit |
| `service-shape` | Every service's shape is a named XShape interface and its layers name each member | offered to beep-effect |
| `shapes` | Each file that breaks a dual or shape-rules law more often than its exceptions allow | own |
| `silenced` | No comment turns a check off (a linter's disable directive, @ts-ignore, @ts-nocheck) under apps/ and packages/, but the copied components | offered to beep-effect |
| `sort-imports` | The names in an import's braces are sorted, case first; --fix sorts them and formats | offered to beep-effect |
| `span-keys` | No span attribute written by hand: the span helpers take the registry's keys alone | offered to beep-effect |
| `squash` | No Cause.squash outside a test: a cause is said through failureOf, sayCause or toastCause | offered to beep-effect |
| `swallow` | No bare Effect.ignore, Effect.ignoreCause or .catch(() => {}) outside a test: each names a log level | offered to beep-effect |
| `switch` | No switch statement is written in JavaScript, TypeScript or their JSDoc examples | offered to beep-effect |
| `tags` | No _tag is told apart or built by hand in our own code and every test, with no file excepted | offered to beep-effect |
| `test-asserts` | A test narrows a Result, an Exit or an Option with the assert that names the value, never assertTrue(X.isY(x)) or expect(X.isY(x)).toBe(true), but in the files listed | offered to beep-effect |
| `test-bodies` | A test body that runs a generator is Effect.fnUntraced, never an arrow giving back Effect.gen, but in the files listed | offered to beep-effect |
| `test-reads` | Every file the tests read outside their workspace is an input of their task | own |
| `throw` | No throw statement is written, in any code file git would commit or its doc comments' examples | offered to beep-effect |
| `tracked-ignored` | Keep ignored files and reserved build outputs out of Git | offered to the kit |
| `try` | No try statement is written, in any code file git would commit or its doc comments' examples | offered to beep-effect |
| `type-imports` | Every type-only import is its own import type statement, never import { type A }; --fix rewrites them and formats | offered to beep-effect |
| `typed-lint` | The typed lint rules find nothing, in any code file git would commit outside .agents, in one typed run | offered to beep-effect |
| `unchecked` | No disableChecks outside a schema's decode in source: a value typed as a schema's class is decoded or proved | offered to beep-effect |
| `unions` | No discriminator compared by hand and no S.Union of structs without S.toTaggedUnion in source (SF-6) | offered to beep-effect |
| `unrun-examples` | Every ts fence of a doc block runs as a test: one opened ts check only where its ledger lists it, none ts broken | offered to beep-effect |
| `utf8-byte-size` | Production UTF-8 text measurement uses @beep/text/Utf8: check TypeScript-resolved TextEncoder length reads and Node Buffer.byteLength calls on text | own |
| `waits` | No Effect.sleep or setTimeout in a test and no DateTime.nowUnsafe in source: time in a test is TestClock's | offered to beep-effect |
| `words` | Every ...Words value is a table of constants in a .data.ts, and every ...Sentence function is in a .rules.ts | own |
| `workflow-fingerprints` | Every workflow file in .github/workflows has the fingerprint the pre-push plan was reviewed against (PrePushWorkflows.data.ts), and the plan names no other | own |

## Standards

The rules in `docs/standards/`, one file a subject, each with what it covers. A numbered rule (`## XX-N.`) ends with one line: `Check:` and the command that holds it, or `Judged:` and who judges it; `bun run beep docs check` refuses a rule with neither (explorations/ideal-architecture/decisions/2026-12-03-every-numbered-rule-ends-with-its-check-or-who-judges-it.md). A standard with none numbered yet waits for its ids. Its reach is the `reach:` of its frontmatter, in the words of the laws above.

| Standard | What it covers | Numbered rules | Reach |
| --- | --- | --- | --- |
| [The result tells the whole truth](standards/after-confirm.md) | After Confirm, the screen says what was imported, changed and left out, in named parts that add up to the file, each number read from what is stored. | none numbered yet | kit |
| [Agent decisions are structured and attributed](standards/agent-decisions.md) | Agent decisions are structured outputs with a confidence level and its basis, and who decided is recorded. | none numbered yet | kit |
| [Building screens](standards/building-screens.md) | The installed components and a reference's components before anything hand-built, every table on tablecn, the product's own look, and taste checked with a tool. | none numbered yet | kit |
| [Commands only](standards/commands-only.md) | Every runnable thing is a command on a CLI's one bin.main.ts, never a .mjs, .sh or .py script, a scripts folder, a .ts file run directly or inline code in a package.json or a workflow; a check refuses every one outside two named exceptions, and an edit hook refuses a new script as it is written. | none numbered yet | offered to beep-effect |
| [Settings, logs and traces](standards/config-and-logs.md) | Settings and secrets come through Effect Config on the server, a missing setting turns its feature off, and logs, failures and spans are useful without leaking anything. | none numbered yet | kit |
| [Deprecated APIs](standards/deprecated-apis.md) | No API marked deprecated is used, whether a library's or one of our own packages', and a check that reads every file's types holds it; with what that check cannot see. | none numbered yet | offered to beep-effect |
| [Documentation](standards/documentation.md) | How a doc block, an example, a link, a dual's overloads, a schema's lead, a category and a comment are written (DOC-1 to DOC-20), with the check or reviewer responsible for each rule. | 20: 18 checked by a command, 2 judged | offered to beep-effect |
| [Effect imports](standards/effect-imports.md) | Every Effect module is imported whole from its own path under one fixed name, never through the "effect" barrel or a folder of modules, and a check holds it. | 5: 3 checked by a command, 2 judged | offered to beep-effect |
| [Engineering targets](standards/engineering.md) | How the code is designed, tested, documented and measured, the server's rules for data, and how close development stays to production. | none numbered yet | kit |
| [An error says what to do next](standards/errors.md) | An error says what went wrong and what to do instead, in the person's words, every problem at once, and never shows technical detail. | none numbered yet | kit |
| [Someone new can start](standards/first-screen.md) | A first-time user can say what the screen is for and reaches the review in one click. | none numbered yet | kit |
| [Forms](standards/forms.md) | Declare a form from its schemas, say problems where they belong, and keep the right values when an item save is refused. | 8: 0 checked by a command, 8 judged | own |
| [Handing work to me](standards/handing-over.md) | Put working pieces where I can try them and read the code, say exactly what was looked at, and keep open questions, defaults and findings in front of me. | none numbered yet | kit |
| [Say only what was checked](standards/honest-reporting.md) | Claims name their check, decisions name who made them, and trust fields are honest. | none numbered yet | kit |
| [Identity](standards/identity.md) | Every package names its declarations through one composer with four verbs, id, requestContext, annotate and named, each name a PascalCase literal under the package's npm name; what the types refuse, the eight rules the identity law checks, and what the composer does not name. | none numbered yet | offered to beep-effect |
| [Emptiness tests, module headers and list methods](standards/idioms.md) | Every emptiness test that is not a rule on data is a predicate of effect/Array or effect/String, every module opens with a JSDoc header, never a // comment, and every list method the type-check misses is an effect/Array call; each held by a law that refuses every place outside a named exception. | 5: 4 checked by a command, 1 judged | offered to beep-effect |
| [Imports](standards/imports.md) | How every file's imports are ordered, which path reaches which file, and how React and the app's alias are written; Benjamin's rules of 2026-11-29, each with the check that holds it. | 9: 9 checked by a command, 0 judged | offered to beep-effect |
| [Public surface and internals](standards/internals.md) | What a package offers and what it keeps under internal/, as Benjamin answered it on 2026-12-03; each rule beside Effect's form, with the command that checks it and whether that command refuses yet. | 14: 14 checked by a command, 0 judged | offered to beep-effect |
| [A reader’s language and time zone](standards/locale.md) | How to carry a message case, word it for a reader, preserve what an import recorded and fill Spanish catalogs. | none numbered yet | kit |
| [Misused spread](standards/misused-spread.md) | No spread copies what it loses, a class instance's prototype, an iterable's items or a string's characters; a class instance is copied with Struct.assign, and a check that reads every file's types holds it. | none numbered yet | offered to beep-effect |
| [A new package is made by the command](standards/new-packages.md) | A package of an offered family (context, drivers, foundation, tooling, ui-system) is made with `bun run beep create-package`, never by copying a sibling; a foundation package of the kind `browser` gets a DOM project with no Node types and the browser lint; a package with module folders (a context's web layer, a review package) is made with its first module (`--module`), listed in `beep.modules`, its data file `src/<Module>/<Module>.data.ts` holding the module's name and its first test in `test/<Module>/`, which reads that name. No shell needs an edit by hand, and the command's slow test holds every family to the 35 laws it lists. | none numbered yet | offered to beep-effect |
| [No switch statement](standards/no-switch.md) | Use the owning union's match API or effect/Match for dispatch. A switch statement fails the repository check and gets an advisory hint from the idioms hook. | none numbered yet | offered to beep-effect |
| [No throw statement](standards/no-throw.md) | Code that can fail is an Effect, or a Result or an Option outside one, never a throw statement, in every code file and in the examples of doc comments; a test double that must fail as the platform does calls the one helper; a check that reads every file's syntax tree holds it, with what it does not read and why. | none numbered yet | offered to beep-effect |
| [No try statement](standards/no-try.md) | Code that can fail is an Effect, or a Result or an Option outside one, never a try statement, in every code file and in the examples of doc comments; a check that reads every file's syntax tree holds it, with the three paths it does not read and why. | none numbered yet | offered to beep-effect |
| [The phone gets its own design](standards/phone.md) | Below 768 px the review is an approval flow, one decision at a time, not a squeezed table. | none numbered yet | kit |
| [The app proposes, the person decides](standards/proposals.md) | No value changes silently; changes and agent actions are shown first, and the person accepts them. | none numbered yet | kit |
| [Reading the file](standards/reading-files.md) | A .csv or .xlsx is read as it is, what the reader noticed reaches the person, and a refused file says what to do. | none numbered yet | kit |
| [One screen, few words](standards/review-screen.md) | A review screen fits 1440 x 900 with no page scroll, at most 40 words outside the table, one filled button. | none numbered yet | kit |
| [Leaving is safe](standards/saved-progress.md) | A hard refresh, a closed tab or a mis-click never makes the person repeat work, and they resume where they stopped. | none numbered yet | kit |
| [Schema-first development session prompt](standards/schema-first-development-prompt.md) | Start a schema-heavy session with a task, the rules to read, and the checks that prove the change. | none numbered yet | offered to beep-effect |
| [Schema first](standards/schema-first.md) | Data is an Effect Schema that decodes into canonical Effect values, normalises, defaults and refuses emptiness at the boundary, models every finite variant as a tagged union whose members and tags are PascalCase, annotates keys as keys, generates only valid values, exports its types under its own name, every struct an S.Opaque class, and builds a value with its checks off only inside a schema's decode. | 12: 8 checked by a command, 4 judged | offered to beep-effect |
| [Security and tenancy](standards/security.md) | Production headers on every response, secrets kept on the server, every write checked for its role and origin, and one organization never sees another's rows. | none numbered yet | kit |
| [Service and generator shapes](standards/shapes.md) | A service's shape is a named interface and its layers name each member; every Effect.fn generator states its return type; every named generator, and every plain function named at module scope, of two values or more is dual; each held by a law whose ledger only falls. | 3: 3 checked by a command, 0 judged | offered to beep-effect |
| [Sign-in](standards/sign-in.md) | Better Auth on D1 with organizations, one-click test accounts and a signed-in start in development, its security settings, and the settings that keep it fast. | none numbered yet | kit |
| [One sweep at a time](standards/sweeps.md) | A sweep, a change of hundreds of files made by a command, opens as a pull request labelled sweep that beep pr open refuses while another is open; the command lands first, the sweep is only its output on fresh main and merges the same hour, and a branch that meets it reruns the command and never merges by hand. | none numbered yet | own |
| [Tables](standards/tables.md) | How a stored table is declared with Drizzle, as Benjamin answered it on 2026-12-03 (TB-1 to TB-18) - the pins, the table kind and where it lives, stored names, the schema as the source, every invariant a check can hold and how it is named and counted, who writes and applies migrations, the batch bridge, a refused check, and Better Auth's tables; each rule with the check that holds it or the step of goals/drizzle that builds it. | 18: 13 checked by a command, 5 judged | own |
| [Traits](standards/traits.md) | A trait is a rule no law can decide, written in five fields and judged against changed files by a decision model; with the current rules, the review before commit and the approval to add one. | 5: 0 checked by a command, 5 judged | offered to beep-effect |
| [Every step can be undone](standards/undo.md) | Every decision can be undone until Confirm, Confirm says what it will do, and a confirmed import can be taken back while its records are unchanged. | none numbered yet | kit |
| [Complete without an AI key](standards/without-a-key.md) | The whole job works with no AI key, someone without a key still sees the AI path, a provider's outage falls back in order, and keys stay secret. | none numbered yet | kit |
| [How I work](standards/working-method.md) | Design order, pushback, plain before ambitious, measured numbers, and how agents share work. | none numbered yet | kit |
| [The app shows it is working](standards/working.md) | Nothing blocks the screen, every press shows its result or its progress at once, a large file never freezes the page, and data already fetched shows without a wait. | none numbered yet | kit |

## Goals and explorations

Not listed here: a goal or an exploration changes the map in no way. [Goals](../goals/README.md) says how a goal packet is laid out and what its statuses mean; [Explorations](../explorations/README.md) says the same of an exploration, and how one graduates into goals. A folder whose goal is done or dropped, or whose exploration graduated or dropped, stays where it is, and its research and decisions stay binding.
