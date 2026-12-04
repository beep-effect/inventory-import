---
type: Research
title: "Alchemy's read side as a source for a data table"
description: "What Alchemy exposes for deriving tables, what Inventory reads today, and where the OSDK filter and metadata models diverge."
---

## Evidence and version

The Inventory worktree and its local `origin/main` both resolved to `8e93159cc00358de489a71c5de1089f567e92f33` (`git rev-parse HEAD origin/main`). Inventory source paths below are in that worktree. The OSDK scratchpad and inspected `node_modules` are in the primary clone.

- Inventory pins `@alchemy.run/domain` to `vendor/alchemy/alchemy.run-domain-3b8fa1b.tgz`, with Bun workspace version `2.0.0-beta.88-3b8fa1b`. The tarball and the primary clone's installed package both say `2.0.0-beta.88` internally. The exploration worktree has no copy under its own `node_modules`. See `package.json:61`, `package.json:146`, `bun.lock:30`, `bun.lock:1014`, `bun.lock:1120`, `vendor/alchemy/sources.json:71`, `node_modules/@alchemy.run/domain/package.json:3` and `:143`. The policy is to patch upstream's build locally and send fixes from the fork. See `docs/patches.md:25`.
- The reference checkout is newer by 44 commits, at `72ad0bc4d3` versus the pin at `3b8fa1b818`, with the same nominal version. Evidence is `git show -s --format='%h %ad %s' --date=iso 3b8fa1b HEAD`, `git merge-base --is-ancestor 3b8fa1b HEAD`, `git rev-list --count 3b8fa1b..HEAD` and `~/YeeBois/references/effect/alchemy/packages/domain/package.json:3`. Comparing each requested file and the three Explore internals with `tar -xOzf … package/src/<file> | cmp -s - <file>` found four reference differences. `git diff 3b8fa1b HEAD -- packages/domain` shows cursor normalization for event reads and keyed list bounds, a NaN fallback for query page size, and an Effect UI command-reuse error. The relevant normal-case read signatures, row metadata and filter operators agree. See `~/YeeBois/references/effect/alchemy/packages/domain/src/Api.ts:692`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Model.ts:1847`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Query.ts:494`, `~/YeeBois/references/effect/alchemy/packages/domain/src/EffectUI.ts:73`. The package's `docs/` had zero changed paths in the same diff.
- Comparing tarball source to the primary installation found three differences in the requested set. The repo patch widens `AtLeast.sig` to admit explicit `undefined`, and changes Explore's story output and search proof behavior. It adds no table metadata or list operators. See `packages/patches/alchemy-domain.patch:1223`, `:1283`, `:1296`, `:1324` and `:1347`.

## What each definition carries

The following are signature excerpts with generic bounds and constraints omitted for space. The first four factories return classes with a runtime `kind`, static name, `annotations` and a memoized `definition` getter. A partition `Key.Any` is a string schema or an Aggregate whose id schema can be recovered with `Key.idSchemaOf`. A model enumerates its blocks and an Api exposes selected entries. See `~/YeeBois/references/effect/alchemy/packages/domain/src/View.ts:544`, `:559`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Query.ts:359`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Projection.ts:329`, `:339`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Stream.ts:240`, `:255`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Key.ts:5`, `:40`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Model.ts:186`, `:285`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Api.ts:62`, `:78` and the repo's block table at `.claude/agents/domain.md:109`, `:115` and `:125`.

### View

```ts
interface Definition<From, Key, S, Events, Computed, Ms, Rejects>
  extends Read.Contract<Ms, Rejects>
make(name: Name, definition: Thunk<Definition<From, Key, S, Events, Computed, Ms, Rejects>>,
  annotations?: Annotations):
  ViewClass<Name, Definition<From, Key, S, Events, Computed, Ms, Rejects>,
    S, StateType<S>, Key, ComputedFns<StateType<S>, Computed>, Output<From, Events>>
```

`from` lists aggregate or view sources. `key` and optional `keyOf` partition and route inputs. Optional `state`, `initial` and `evolve` define one folded state per key. Optional `events` and `emit` define emitted facts, `computed` holds derived-value functions, and `version` controls rebuilds. The read contract declares middleware and rejections. There is no query input record or page declaration. At runtime `V.definition.state` and `V.State` give the actual optional Effect Schema, with its annotations. Computed functions have no declared output schema of their own. At the type level use `View.StateOf<V>`, `View.KeyOf<V>` and `View.EventOf<V>`. The state may itself contain rows, but `list` returns that key's event history with state after each event. See `~/YeeBois/references/effect/alchemy/packages/domain/src/View.ts:85`, `:146`, `:206`, `:259`, `:285`, `:522`, `:566`, `:620` and `~/YeeBois/references/effect/alchemy/packages/domain/src/Read.ts:88`.

### Query

```ts
interface Definition<F, P, S, From, Ms, Rejects>
make(name: Name, definition: Thunk<Definition<F, P, S, From, Ms, Rejects>>,
  annotations?: Annotations):
  QueryClass<Name, Definition<F, P, S, From, Ms, Rejects>,
    Data<F>, ResultType<P, S>, PageOf<P>, Aggregate.InstanceOf<Rejects[number]>, Ms>
```

`input` is an optional fields record of schemas. `success` is the result schema, or the row schema with `paged: true`. An unpaged result can itself be a collection or a summary. `waitsFor` names projections, views or streams for receipt-based consistency. The handler can read additional sources. Middleware and rejections describe the guarded call. There is no partition key. At runtime `Q.definition.success`, `.input` and `.paged` give the original declarations. The RPC wraps the input and builds the page schema from the same success schema. `Query.InputOf<Q>` and `Query.ResultOf<Q>` give decoded types, and `Api.EntryOf<Q>` extracts a paged row. The handler is supplied on a layer and can read the author's store. The design doc also discusses a per-row `visible` hook, but the checked `Definition` has no such field. The handler is responsible for returning permitted rows. See `~/YeeBois/references/effect/alchemy/packages/domain/docs/query-design.md:89`. See `~/YeeBois/references/effect/alchemy/packages/domain/src/Query.ts:75`, `:92`, `:125`, `:141`, `:167`, `:310`, `:339` and `~/YeeBois/references/effect/alchemy/packages/domain/src/Api.ts:381`.

### Projection

```ts
interface Definition<From, Key, On, Writes>
make(name: Name, definition: Thunk<Definition<From, Key, On, Writes>>,
  annotations?: Annotations): ProjectionClass<Name, From, Key, On, Writes>
```

`from` lists aggregate and view sources, `key` and optional `keyOf` partition and route, `on` lists the accepted event definitions, and `writes` optionally declares Streams. The source and accepted event schemas are available through the runtime definition. `Projection.InputOf<P>` gives the typed input envelope, including its key, event and source state where applicable. A handler consumes batches into a store it owns. Batch and version options are on its layer. The factory carries no store row schema, query arguments or paging contract. A table needs the projection's reader or its own explicit store contract. See `~/YeeBois/references/effect/alchemy/packages/domain/src/Projection.ts:20`, `:93`, `:121`, `:137`, `:195`, `:224`, `:318` and `:378`.

### Stream

```ts
interface Definition<Key, Entries, Ms, Rejects> extends Read.Contract<Ms, Rejects>
make(name: Name, definition: Thunk<Definition<Key, Entries, Ms, Rejects>>,
  annotations?: Annotations):
  StreamClass<Name, Definition<Key, Entries, Ms, Rejects>, Key,
    Aggregate.InstanceOf<Entries[number]>>
```

A Stream is an ordered log per `key`. `definition.entries` holds its event schema classes. There is no folded state, input record, declared page size or writer field. The Projection names the Stream in `writes`, and Model resolves writers for consistency. `Stream.EventOf<S>` and `Stream.KeyOf<S>` expose the event union and key. The API wraps that union as `{ event, envelope }`; a table needs a policy for different event variants. See `~/YeeBois/references/effect/alchemy/packages/domain/src/Stream.ts:21`, `:30`, `:52`, `:78`, `:224`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Projection.ts:219`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Model.ts:1206` and `~/YeeBois/references/effect/alchemy/packages/domain/src/ReadRpcs.ts:93`.

### Relation

```ts
interface Definition<Over> {
  readonly over: Over
  readonly holds: (on: Instances<Over>) => boolean
}
make<const Over extends Readonly<Record<string, Aggregate.Any>>>(
  definition: Definition<Over>
): Relation<Over>
```

This factory takes no name or annotations argument. The name is the property in the model's `relations` record. The value has `kind`, named aggregate aliases in `over` and a predicate in `holds`. Each alias has a typed `{ id, state }` via `Relation.Instances<Over>`; the aliased aggregates expose id and state schemas. There is no join plan, link cardinality, read endpoint or result schema. Relation expresses a rule for verification over a fixed number of instances. See `~/YeeBois/references/effect/alchemy/packages/domain/src/Relation.ts:4`, `:15`, `:41`, `:77`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Model.ts:210` and `~/YeeBois/references/effect/alchemy/packages/domain/src/Aggregate.ts:391`, `:597`.

## Filter, order and paging

`Filter<T>` is an optional property-to-`FieldFilter<T[K]>` mapping plus recursive `AND?: readonly Filter<T>[]`, `OR?: readonly Filter<T>[]` and `NOT?: Filter<T>`. Sibling keys and multiple operators on one field conjoin. See `~/YeeBois/references/effect/alchemy/packages/domain/src/Filter.ts:57`, `:74`, `:210` and `:285`.

| Decoded field type | Filter forms |
| --- | --- |
| `number`, `DateTime.Utc` | Bare equality or `equals`, `not`, `in`, `notIn`, `lt`, `lte`, `gt`, `gte`. |
| `string` | Same ordered set plus `contains`, `startsWith`, `endsWith`. |
| `boolean` | Bare equality or `{ not?: boolean }`. |
| Readonly array | `some`, `every`, `none` with element filters, `has` an element, `isEmpty` a boolean, `length` a numeric field filter. |
| Other object | Nested `Filter<V>` or `{ equals: V }`. Unhandled types fall through to `never`. |
| Nullable field | Also bare `null` and `{ not: null }`. The ordered `not` operand independently permits `null`. |

Operator types are in `~/YeeBois/references/effect/alchemy/packages/domain/src/Filter.ts:7`, `:21`, `:30`, `:39` and `:57`. `FilterJson` checks the recursive wire shape with an open string-keyed record and general operands. It does not check keys or operand types against the row schema. `matches(filter, value)` calls `matchesField`, recurses into objects and arrays, and uses deep equality and JavaScript comparisons. It normalizes Effect dates to epoch milliseconds and can compare a DateTime field to an ISO operand. Bare null matches null or missing; field `not: null` checks presence. An absent filter matches everything. See `~/YeeBois/references/effect/alchemy/packages/domain/src/Filter.ts:107`, `:143`, `:177`, `:186`, `:192` and `:285`.

| API call | `where` and result |
| --- | --- |
| View `get`, `snapshot`, `watch` | `Filter<View.StateOf<V>>` on the selected key. An excluded state reads as null or a snapshot with null state. |
| View `events`, `list` | `Filter<View.EventOf<V>>` on the emitted event payload. `events` follows history and live changes, and `list` returns a page of event, state and envelope. |
| Stream `peek`, `watch` | No `where`. `peek` returns latest, and `watch` emits snapshots of latest. |
| Stream `events`, `list` | `Filter<Stream.EventOf<S>>` on the event payload. A page holds event and envelope. |
| Query call | Filters and sort are explicitly modeled in `input` for the handler to interpret. |

`Read.Mode` is `"get" | "watch" | "events" | "list"`. `Read.Request` gives the validator mode and key, with caller filters outside the authorization contract. The raw view/stream signatures and RPC payloads support the matrix above. Aggregate's ordinary host `get` reads its current state, and the reference Api's public `Servable` union contains Command, View, Stream and Query. Some design-doc wording mentions aggregate reads. Use the checked source for the exposed surface. See `~/YeeBois/references/effect/alchemy/packages/domain/src/Read.ts:9`, `:70`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Api.ts:62`, `:132`, `:209`, `:231`, `:390`, `~/YeeBois/references/effect/alchemy/packages/domain/src/ReadRpcs.ts:93`, `:147`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Aggregate.ts:502`, `~/YeeBois/references/effect/alchemy/packages/domain/docs/query-design.md:7` and `:229`.

- **Model-side View composition.** The View host also has `watchEach(parent, keysOf, { where? })`, which follows a caller-supplied changing set of keys and emits matching keyed states with the parent. This can feed a live table when something else supplies the keys. It is a host method outside the public View API and provides no cross-key discovery or page contract. See `~/YeeBois/references/effect/alchemy/packages/domain/src/View.ts:368` and `~/YeeBois/references/effect/alchemy/packages/domain/src/Api.ts:132`.
- **Execution.** The built-in read path evaluates filters in memory. API event and state handlers call `matches`. The event-list helper reads sequence-ordered batches, decodes events, skips nonmatches and looks one match ahead for the cursor. No SQL compiler for `Filter<T>` was found in the domain source (`rg -n 'FilterJson|compileFilter|ORDER BY|GroupBy' packages/domain/src` plus the call sites). See `~/YeeBois/references/effect/alchemy/packages/domain/src/Api.ts:944`, `:978`, `:1038`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Model.ts:1876` and `~/YeeBois/references/effect/alchemy/packages/domain/docs/query-design.md:216`.
- **Sorting.** `OrderBy<T>` describes field names mapped to `"asc" | "desc"`; `sort(values, orderBy)` is an in-memory helper that copies rows and compares in key enumeration order. The root exports the types `Filter` and `OrderBy`. The keyed list accepts `order` on sequence only. The Query design recommends declared sort orders, matching indexes and a total order with a stable tie-breaker encoded in the cursor. See `~/YeeBois/references/effect/alchemy/packages/domain/src/Filter.ts:85`, `:305`, `~/YeeBois/references/effect/alchemy/packages/domain/src/index.ts:423`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Api.ts:174`, `:277` and `~/YeeBois/references/effect/alchemy/packages/domain/docs/query-design.md:223`.
- **Paging and aggregation.** A keyed log uses `View.Page<Entry> = { entries, cursor: number | null }` and numeric `after` and `take`. A paged Query handler receives `PageRequest = { after: string | undefined, take: number }` and returns `Page<Row> = { entries, cursor: string | null }`. The store chooses the cursor format. `Take` is layer tuning with default 50 and maximum 500 unless configured. There is no common grouping, aggregate or facet request in either read contract. A Query can model its own group/count/range result and run its own SQL. See `~/YeeBois/references/effect/alchemy/packages/domain/src/View.ts:296`, `~/YeeBois/references/effect/alchemy/packages/domain/src/ReadRpcs.ts:188`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Query.ts:52`, `:98`, `:167`, `:339`, `:494` and `~/YeeBois/references/effect/alchemy/packages/domain/docs/query-design.md:216`.

## Explore and the client

`Explore` is a bounded search of executable models. The aggregate variant runs sequences of commands against new instances and records reachable outcomes and invariants. The model variant finds the exposed commands from the supplied Apis, looks up source and model rules, and runs sequences with reactions, schedules and optional longer walks. Reports include shortest stories, invariant failures, unreached outcomes and the views and projections followed. `Script` can turn a story into a replayable regression. The Explore entry and its three internal modules implement search, reporting and replay. They expose no table or column derivation. See `~/YeeBois/references/effect/alchemy/packages/domain/src/Explore.ts:1`, `:58`, `:177`, `:253`, `:553`, `:565`, `:736`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Explore/internal/Search.ts:137`, `:159`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Explore/internal/ModelSearch.ts:120`, `:701`, `:1173` and `~/YeeBois/references/effect/alchemy/packages/domain/src/Explore/internal/Script.ts:150`.

`EffectUI.make(api, options?)` derives named `effect/ui` services and a Layer backed by `Api.Client`. It exposes no React-specific atoms or hooks. A React integration can use those services or bridge the raw Api's Effects and Streams to its own atom layer. The repository's current Items page calls the HTTP client through `catalogApi.query`. See `~/YeeBois/references/effect/alchemy/packages/domain/src/EffectUI.ts:13`, `:392`, `:896`, `:913`, `packages/catalog/web/src/Items/Items.atoms.ts:89` and `packages/catalog/web/src/Items/ItemColumns.atoms.ts:24`.

| Data source | Calls a table can make |
| --- | --- |
| Query service | `ui[queryName].get({ input: Query.InputOf<Q> })` returns an Effect of `Query.ResultOf<Q>` for an unpaged query. On a paged service `get({ input })` returns an Effect of the held page array, `loadMore({ input })` returns an Effect of `{ pages, hasMore }`, and `items(pages)` gives rows. The service uses `page.entries`, string `cursor`, and layer config for the requested `take`. See `~/YeeBois/references/effect/alchemy/packages/domain/src/EffectUI.ts:116`, `:148`, `:661` and `node_modules/effect/src/ui/Query.ts:266`, `:881`, `:919`, `:931`. |
| View service | `ui[viewName].get({ key })` returns an Effect of `Snapshot<State>`. `changes({ key })` yields cached results from the same stream. It starts with a snapshot and follows `watch`, exposing `{ state: Option<NonNullable<State>>, cursor: number }`. `ui[viewName].watch(key, WatchOptions<Message,V>)` and `.events(key, EventsOptions<Message,V>)` return subscriptions. Neither takes `where`. View also exposes `SnapshotSchema` and `decodeSnapshot`. See `~/YeeBois/references/effect/alchemy/packages/domain/src/EffectUI.ts:192`, `:230`, `:239`, `:270`, `:282`, `:783` and `node_modules/effect/src/ui/Query.ts:1248`. |
| Raw Api | `api[queryName](input, { after?, take?, atLeast? })` returns an Effect of `Query.ResultOf<Q>`. Paged queries also expose `.pages(input, options?)` and `.entries(input, options?)` as streams. `api[viewName].watch(key, { where? })` returns a stream of View snapshots. `api[viewName].list(key, { where?, order?, take?, after?, atLeast? })` returns an Effect of a numeric-cursor event page. There is no corresponding `list` on the Effect UI View or Stream subscription wrapper. See `~/YeeBois/references/effect/alchemy/packages/domain/src/Api.ts:155`, `:174`, `:368`, `:390` and `~/YeeBois/references/effect/alchemy/packages/domain/src/EffectUI.ts:270`, `:392`. |

## Annotation boundary

Block annotations include `description` for documentation surfaces and `httpApiCacheControl` for successful eligible HTTP reads. Applications can augment the block interface, and the class retains the original annotation value. Schema fields have their own annotation mechanism. Effect Schema provides `title`, `description`, `format`, `examples`, and other documentation keys, plus custom annotation properties. A property can carry a typed extension for unit or semantic role. `Schema.resolveAnnotations(schema)` reads schema-node annotations and `Schema.resolveAnnotationsKey(field)` reads key annotations in AST context. See `~/YeeBois/references/effect/alchemy/packages/domain/src/Annotations.ts:1`, `:27`, `node_modules/effect/src/Schema.ts:19001`, `:19015`, `:19070`, `:19096` and `:19147`.

A client importing the original schema can recover those annotations locally. The row RPC encodes the values under that schema, so custom AST metadata needs a shared import or an explicit metadata payload to cross the wire. This is independent of whether a documentation generator emits some standard annotations. See `~/YeeBois/references/effect/alchemy/packages/domain/src/Query.ts:339`, `~/YeeBois/references/effect/alchemy/packages/domain/src/ReadRpcs.ts:149`, `~/YeeBois/references/effect/alchemy/packages/domain/src/EffectUI.ts:668`, `:282` and `node_modules/effect/src/Schema.ts:19006`.

Inventory writes descriptions on blocks and schema keys, with examples and validation messages also present. `AllowanceToday` annotates the block and its two state keys. `StoredItem` adds a schema identifier and description, with a revision example. `ItemFields` describes units and encoding in prose. The identity package's `$I.annoteSchema` composes a named annotation and preserves schema statics, while `$I.annoteKey` attaches the named annotation at the property context. `IdentityRegistry` uses `$I.annoteSchema("IdentityRef", …)` as a local example. The read models inspected here already have descriptions, with no common table-specific annotation vocabulary established by those definitions. See `packages/usage/domain/src/Allowance/AllowanceToday.view.ts:38`, `:79`, `packages/catalog/contract/src/Item/values/StoredItem.value.ts:22`, `packages/catalog/contract/src/Item/values/ItemFields.value.ts:79`, `packages/foundation/modeling/identity/src/Id.ts:1778`, `:1816`, `:1838` and `packages/foundation/modeling/identity/src/IdentityRegistry.ts:73`.

## Inventory today

- **Items list.** The browser's `api.items.page` goes through the Items HTTP contract to `itemsEndpoints.page`, which decodes `ItemQueryParams` into `ItemQuery` and passes the current actor's organization to the handwritten `ItemStore.page` port. `ItemStoreD1` selects and counts from `item`. The endpoint named `items.list` separately calls `ImportStore.items`, while the table uses the paged call. See `packages/catalog/web/src/Items/Items.atoms.ts:89`, `packages/catalog/contract/src/Catalog.contract.ts:326`, `:464`, `apps/inventory/src/server/App.handlers.ts:150`, `packages/catalog/domain/src/Item/Items.handler.ts:30`, `packages/catalog/host/src/Catalog.host.ts:14` and `packages/catalog/host/src/ItemStore.adapter.ts:322`, `:359`.
- **Row and table controls.** The response is `ItemPage { data: StoredItem[], pageCount, total }`. `StoredItem` is an opaque Effect Schema over `ItemFields` plus id, creation metadata and revision. The schema covers SKU, name, description, category, UOM, unit cost, stock, dimensions and vendors among its fields. The contract defines filter/sort column allowlists, operator/value payloads, join operator, search and page parameters. The page-size menu offers 10 through 50 in steps of 10. See `packages/catalog/contract/src/Item/ItemQuery.payload.ts:30`, `:51`, `packages/catalog/contract/src/Item/values/StoredItem.value.ts:22`, `:44`, `packages/catalog/contract/src/Item/values/ItemQuery.value.ts:15`, `packages/catalog/contract/src/Item/values/ItemFilter.value.ts:24`, `packages/catalog/contract/src/Item/values/ItemFilterColumn.value.ts:11`, `packages/catalog/contract/src/Item/values/ItemSortColumn.value.ts:10`.
- **D1 execution.** `ItemStore.adapter` translates filters to SQL, combines supported conditions by AND or OR, searches `itemSearch`, and orders by requested columns or by SKU with search relevance when applicable. It adds an id tie-breaker, pages with LIMIT/OFFSET, and batches the page and count. Its separate facets read groups category, UOM and flags and computes counts and numeric ranges for the organization. See `packages/catalog/host/src/ItemStore.adapter.ts:359`, `:375`, `:413`, `:485`, `:500`, `:627`, `:650`, `:725` and `:766`.
- **Projection boundary.** The confirm path writes today's `item`. The model's `ItemRows` Projection separately consumes Item events, routes them by organization, and batches writes through `ItemRowStore`. The model host supplies `ItemRowStoreD1`, which writes `itemRow` and `itemRowCopy`. The move-3 decision reserves those tables for the projection. Move 4 is where the brief puts `ItemsPage` and `ItemFacets` Queries. Question 42 is still listed in the decisions' open questions with the existing page shape as the recommendation. See `packages/catalog/host/src/internal/importConfirm.ts:133`, `packages/catalog/domain/src/Item/ItemRows.projection.ts:53`, `:130`, `packages/catalog/host/src/ItemRowStore.adapter.ts:5`, `:114`, `:130`, `apps/model/src/Catalog.host.ts:70`, `explorations/alchemy-domain/decisions/2026-11-29-move-3-which-tables-item-rows-writes.md:12`, `explorations/alchemy-domain/decisions/2026-12-03-item-rows-is-keyed-by-the-organization.md:3`, `explorations/alchemy-domain/BRIEF.md:761`, `:1835` and `explorations/alchemy-domain/DECISIONS.md:13`, `:48`.
- **Existing Domain examples.** `DraftRows` consumes Import and Group events under Import keys. Its readers include unpaged `ImportReview` and `MyStepUnder`, and paged `MySteps` with `DecisionStep` rows. `ImportBatches` consumes Import events and is the consistency dependency for unpaged `ImportResultCounts` and paged `ImportOutcomes` with `RowOutcome` rows. `CatalogMember` serves those queries. `AllowanceToday` folds `CallTaken` into a guarded state per organization key and `UsageMember` serves that View. See `packages/catalog/domain/src/Draft/DraftRows.projection.ts:103`, `packages/catalog/domain/src/Draft/ImportBatches.projection.ts:69`, `packages/catalog/domain/src/Draft/ImportReview.query.ts:251`, `packages/catalog/domain/src/Draft/MyStepUnder.query.ts:33`, `packages/catalog/domain/src/Draft/MySteps.query.ts:35`, `packages/catalog/domain/src/Draft/ImportResultCounts.query.ts:56`, `packages/catalog/domain/src/Draft/ImportOutcomes.query.ts:48`, `packages/catalog/domain/src/CatalogMember.api.ts:35`, `packages/usage/domain/src/Allowance/AllowanceToday.view.ts:61`, `:89` and `packages/usage/domain/src/UsageMember.api.ts:18`.
- **Filter usage.** `rg -n 'Domain.Filter|Filter<' packages --glob '*.ts'` returned 9 lines, all from the UI kit/test or Effect Schema checks in XLSX/Drizzle. A separate search for the library's `Filter` or EffectUI surface found no application imports in `packages` or `apps` TypeScript or TSX. The Items filter is the catalog's `ItemFilter` codec and SQL adapter above. Runtime integration was not checked.

## Alchemy versus the OSDK filter tree

The defining tag inventory has 28 cases, 25 property leaves plus three logical nodes. Leaves address a property with a selector and have a tag-specific operand schema. See `scratchpad/experiments/data-table/core/Filter/Filter.model.ts:6`, `:12`, `:1988` and `:2019`.

| Alchemy | OSDK port | Match and limits |
| --- | --- | --- |
| Bare equality, `equals` | `eq` | Scalar overlap. Alchemy also does deep equality for object operands. Port's comparison operand is scalar. `~/YeeBois/references/effect/alchemy/packages/domain/src/Filter.ts:39`, `:117`, `:206`, `scratchpad/experiments/data-table/core/Filter/Filter.model.ts:1024`. |
| `lt`, `lte`, `gt`, `gte` | Same four tags | Ordered comparisons overlap, while operand families still differ. `~/YeeBois/references/effect/alchemy/packages/domain/src/Filter.ts:7`, `scratchpad/experiments/data-table/core/Filter/Filter.model.ts:881`, `:914`, `:947`, `:982`, `scratchpad/experiments/data-table/core/Filter/Filter.policy.ts:443`. |
| `in` | `in` | Membership in a set of scalar operands overlaps where the field admits it. `~/YeeBois/references/effect/alchemy/packages/domain/src/Filter.ts:7`, `:220`, `scratchpad/experiments/data-table/core/Filter/Filter.model.ts:1061`, `scratchpad/experiments/data-table/core/Filter/Filter.policy.ts:489`. |
| Bare `null`, `not: null` | `isNull(true)`, `isNull(false)` | Analogous flags. Alchemy also treats undefined as absent. Backend missing-value equivalence was not checked. `~/YeeBois/references/effect/alchemy/packages/domain/src/Filter.ts:193`, `:209`, `scratchpad/experiments/data-table/core/Filter/Filter.model.ts:1094`. |
| `has` | `contains` | Array membership overlaps on scalar elements. Alchemy does deep equality, while the port's operand is scalar. `~/YeeBois/references/effect/alchemy/packages/domain/src/Filter.ts:268`, `scratchpad/experiments/data-table/core/Filter/Filter.model.ts:1129`. |
| `AND`, `OR`, `NOT`, implicit sibling AND | `and`, `or`, `not` | Explicit combinators overlap, and insertion of `and` represents sibling conjunction. `~/YeeBois/references/effect/alchemy/packages/domain/src/Filter.ts:74`, `:285`, `scratchpad/experiments/data-table/core/Filter/Filter.model.ts:1872`, `:1914`, `:1955`. |
| Field `not`, `notIn` | No dedicated leaves | Candidate rewrites are `not(eq(...))` and `not(in(...))` on supported scalar fields, subject to the backend's null semantics. `~/YeeBois/references/effect/alchemy/packages/domain/src/Filter.ts:215`, `:229`, `scratchpad/experiments/data-table/core/Filter/Filter.model.ts:1988`. |
| String `contains`, `startsWith`, `endsWith` | `startsWith` is an analyzed phrase search with a final-term prefix | The identical `startsWith` name has different semantics. OSDK `contains` is array membership. Alchemy's three direct JavaScript string operations have no exact named leaf in the port. `~/YeeBois/references/effect/alchemy/packages/domain/src/Filter.ts:250`, `scratchpad/experiments/data-table/core/Filter/Filter.model.ts:1129`, `:1189`, `:1988`. |
| `some`, `every`, `none`, `isEmpty`, `length`, nested object `Filter<V>` | No direct equivalents | The port inherits an array element's operators, but does not model arbitrary quantified element predicates or recursive object records as predicate nodes. `~/YeeBois/references/effect/alchemy/packages/domain/src/Filter.ts:30`, `:49`, `:259`, `scratchpad/experiments/data-table/core/Filter/Filter.model.ts:1988`, `scratchpad/experiments/data-table/core/Filter/Filter.policy.ts:466`, `:510`. |
| No corresponding operators | `wildcard`, `regex`, `containsAnyTerm`, `containsAllTerms`, `containsAllTermsInOrder`, `containsAllTermsInOrderPrefixLastTerm`, `interval`, `relativeDateRange` | Port-only pattern, analyzed text and relative date operators. `scratchpad/experiments/data-table/core/Filter/Filter.model.ts:1237`, `:1279`, `:1317`, `:1357`, `:1396`, `:1433`, `:1474`, `:1515`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Filter.ts:87`. |
| No corresponding operators | `withinDistanceOf`, `withinBoundingBox`, `withinPolygon`, `intersectsBoundingBox`, `intersectsPolygon`, `doesNotIntersectBoundingBox`, `doesNotIntersectPolygon`, `geoShapeV2` | Port-only spatial operators. `scratchpad/experiments/data-table/core/Filter/Filter.model.ts:1562`, `:1601`, `:1635`, `:1668`, `:1704`, `:1740`, `:1779`, `:1821`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Filter.ts:87`. |

Alchemy infers legal forms from decoded TypeScript properties at compile time. It distinguishes `DateTime.Utc` from string but otherwise a string-backed code or date gets the string branch, and number-backed units share the numeric branch. Its generic wire decoder validates shape. The port reads `PropertyDefinition.dataType`, a tagged `PropertyType`, from runtime metadata. `allowedOperators` and `allowedOperands` distinguish types such as string, date, timestamp, integer, long and decimal, even when several share a JSON primitive. `checkFilter` resolves selectors against the property table and checks operator and scalar operand families at runtime. This checks metadata compatibility and does not by itself execute the search or tie a particular selector to a field in TypeScript. See `~/YeeBois/references/effect/alchemy/packages/domain/src/Filter.ts:39`, `:143`, `:177`, `scratchpad/experiments/data-table/core/Property/Property.model.ts:794`, `scratchpad/experiments/data-table/core/DataType/DataType.values.ts:138`, `scratchpad/experiments/data-table/core/Filter/Filter.policy.ts:489`, `:619`, `:955`, `:984` and `:1043`.

## Three derivation sketches

These signatures are proposals. `Column<R>` below is a union of per-field column specifications, `StringKey<R>` means `Extract<keyof R, string>`, and `ViewRows` and `QueryRows` represent caller-supplied extraction for collection-shaped states or unpaged results. A paged Query can supply its row directly through `Api.EntryOf<Q>`. See `~/YeeBois/references/effect/alchemy/packages/domain/src/View.ts:566`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Query.ts:75` and `~/YeeBois/references/effect/alchemy/packages/domain/src/Api.ts:381`.

### A. Match the Effect Schema AST and schema annotations

```ts
declare function schemaColumns<S extends Schema.Top>(
  row: S, overrides?: ColumnOverrides<S["Type"]>
): ReadonlyArray<Column<S["Type"]>>

declare function fromPagedQuery<Q extends Query.Any>(
  query: Q, client: Api.QueryClient<Q>
): TableSource<Api.EntryOf<Q>, Query.InputOf<Q>>
```

The adapter needs the actual row schema, obtained from `definition.success`, from `View.State` when one state is a row, or from an explicit element-schema selector for collection states. Match supported object fields, literals, primitives and annotations with defined handling for transforms, unions and declarations. For example, Inventory's `unitCost` is a decoded `BigDecimal` and an encoded decimal string. A table needs explicit decimal handling to produce a currency cell and preserve precise filters. See `packages/catalog/contract/src/Item/values/UnitCost.value.ts:30` and `:45`. The table stays typed to decoded rows, cells and query input. Runtime AST inspection cannot certify the server supports an inferred filter or aggregate. Add a query input mapping or a backend capability declaration. See `~/YeeBois/references/effect/alchemy/packages/domain/src/View.ts:625`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Query.ts:175`, `:339`, `~/YeeBois/references/effect/alchemy/packages/domain/docs/query-design.md:223` and `node_modules/effect/src/Schema.ts:19001`.

### B. Adapt to OSDK-style ObjectType metadata

```ts
declare function objectTypeFor<B extends View.Any | Query.Any, Row>(
  block: B, mapping: ObjectTypeMapping<B, Row>
): Effect.Effect<{ metadata: ObjectType; source: TableSource<Row, ObjectFilter> }, MappingError>

declare function columnsForObject<Row>(
  metadata: ObjectType, accessors: PropertyAccessors<Row>
): ReadonlyArray<Column<Row>>
```

The mapping supplies stable property names, data-type tags, keys, display metadata, typed row accessors and a query/filter translator. The actual port's `ObjectType` includes identity and primary/title property requirements. It is useful for a metadata-driven UI once the adapter validates `ObjectFilter` against the property table and translates supported nodes. The complete tree stays schema-decodable and typed as a union, and row accessors stay typed. Computed property names require runtime validation, and OSDK tags cannot confer geo, full-text or aggregation support on a reader. See `scratchpad/experiments/data-table/core/ObjectType/ObjectType.model.ts:1937`, `:2041`, `:2109`, `scratchpad/experiments/data-table/core/Filter/Filter.policy.ts:955`, `:1043` and `~/YeeBois/references/effect/alchemy/packages/domain/src/Query.ts:175`.

### C. Match statically from the block type

```ts
type RowOf<B> =
  B extends Query.Any ? QueryRows<B> :
  B extends View.Any ? ViewRows<B> : never

type MatchColumns<R> = {
  readonly [K in StringKey<R>]: {
    readonly cell: CellKind<R[K]>
    readonly filter: FilterKind<R[K]>
    readonly aggregate: AggregateKind<R[K]>
  }
}

declare function typedColumns<B extends View.Any | Query.Any>(
  block: B, matches: MatchColumns<RowOf<B>>
): ReadonlyArray<Column<RowOf<B>>>
```

The mapped type checks field keys and compatible cell, filter and aggregate choices against decoded row fields. Application mappings can keep query arguments typed end to end. The type alone cannot emit runtime columns, recognize semantic distinctions absent from a TypeScript type, or prove a handler supports grouping. It needs either the supplied match record or runtime schema metadata to render. See `~/YeeBois/references/effect/alchemy/packages/domain/src/View.ts:88`, `:146`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Query.ts:141`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Filter.ts:39`, `~/YeeBois/references/effect/alchemy/packages/domain/src/Api.ts:381` and `~/YeeBois/references/effect/alchemy/packages/domain/docs/query-design.md:229`.

## Questions this raises for Benjamin

1. **What owns a table's column metadata?** **Schema plus explicit capability metadata (recommended)** keeps row validation and rendering close while matching only supported server operations. OSDK-style metadata favors a portable property vocabulary with an adapter. An explicit typed config per table gives the author direct control at the cost of repeating declarations. See `~/YeeBois/references/effect/alchemy/packages/domain/src/Query.ts:175`, `~/YeeBois/references/effect/alchemy/packages/domain/docs/query-design.md:223` and `scratchpad/experiments/data-table/core/ObjectType/ObjectType.model.ts:1937`.
2. **What should the first production-derived Items table read?** **Keep the numbered-page contract as the first adapter target (recommended)** so the table can replace its current UI and retain totals while move 4 is planned. Cut over to a numbered-page Domain Query as part of the table work. Choose cursor navigation and a separate totals query, which changes the UI contract and corresponds to the other option in question 42. See `explorations/alchemy-domain/BRIEF.md:1835` and `packages/catalog/contract/src/Item/ItemQuery.payload.ts:51`.
3. **What does a filtered table promise about facets and groups?** **Declare server capabilities per query (recommended)** so the product can explicitly choose whole-result or filtered-result counts and offer only supported operators. Offer aggregation over loaded rows with an explicit scope. Add a common server-side grouping/filter contract first, with a separate implementation and indexing cost. The existing Items facets are organization-wide; Alchemy's page contract carries only entries and cursor. See `packages/catalog/host/src/ItemStore.adapter.ts:766` and `~/YeeBois/references/effect/alchemy/packages/domain/src/Query.ts:60`.
