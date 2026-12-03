---
type: Research
title: "Names and annotations in @alchemy.run/domain"
description: "What each block of @alchemy.run/domain takes as its name and its annotations, which names are stored, what the prover reads, and a census of every block declared in this repository."
from: explorations/identity
---

# Names and annotations in @alchemy.run/domain

Lane 03 of the identity exploration. The library read is the installed copy, `node_modules/@alchemy.run/domain/src`
(version `2.0.0-beta.87`, the vendored build `vendor/alchemy/alchemy.run-domain-449ba5c.tgz` with the repository's
five patches applied). Paths below without a prefix are relative to that `src/` folder when they name a library file
(`Event.ts:74`), and to the repository root otherwise.

## Findings in short

- Every block takes its **name as the first argument, a plain string**. No block derives its name from the class.
  Events, commands, rejections and rewrites use the name as the schema's `_tag`; a decision takes no name and uses its
  command's tag; a relation takes neither name nor annotations; a request context takes a key and no annotations.
- Every annotatable block takes **one record, `Annotations`**, as its last argument (`Annotations.ts:27`): two keys,
  `description` and `httpApiCacheControl`, open to module augmentation. Events and rejections take that **and**
  Effect's `Schema.Annotations.Declaration`, and hand the whole record to `Schema.TaggedClass` / `Schema.TaggedError`,
  so every Effect annotation (identifier, title, `httpApiStatus`, examples) reaches the schema. Commands and rewrites
  keep the record on the class only; it never reaches their schema.
- **Names are stored.** The aggregate name is in every stream id and every Durable Object name, the event tag is in
  every stored event and is how a stored event is decoded, the saga name is the workflow's storage name, view and
  projection names are their consumers' class names, and the verify lock is keyed by model, aggregate and command
  names. Renaming any of them breaks stored data or the lock. Only the annotation record is a label.
- **`$I.annote("Catalog", { description })` works in the annotation position today**, for every kind, by type and at
  run time (run: a temp probe type-checked and executed, below). The prover does not read the annotation argument at
  all (run: `Prove.report` proved an aggregate whose annotations came from `$I.annote`).
- **The name must stay a string literal written at the call.** The prover finds an aggregate, a model, a view, a
  projection, a compaction and a rewrite by a call whose first argument is the literal name (`Prove/internal/Paths.ts:1083`).
  A name from a helper, a constant, a template or a spread is not found (run: "does not declare the aggregate Counter").
- **Census:** 110 block declarations in production code (99 in `packages/catalog/domain/src`, 11 in
  `packages/usage/domain/src`), 113 in tests. All 110 production names are inline literals. All 106 production blocks
  that take annotations have an inline object literal; 99 are a bare `{ description: "..." }`, 7 are
  `{ description, httpApiStatus }`. **None uses the identity composer**, and neither package depends on
  `@beep/identity`.

## 1. What each constructor takes

`index.ts` exports each maker as `Domain.<Kind> = <Kind>Module.make` (`index.ts:59` to `index.ts:406`). The table
gives the maker's parameters, the record type of the annotation parameter, and where the record goes.

| Block | Signature (`file:line` of `make`) | Name argument | Annotation type | Record reaches the Effect schema |
| --- | --- | --- | --- | --- |
| Event | `(tag, fields, annotations)` `Event.ts:74` | `tag`, becomes `_tag` and the schema identifier (`Event.ts:81`) | `DomainAnnotations & Schema.Annotations.Declaration` (`Event.ts:33`) | yes, `Schema.TaggedClass(tag)(tag, fields, annotations)` (`Event.ts:81-85`) |
| Rejection | `(tag, fields, annotations)` `Rejection.ts:64` | `tag`, as Event | same shape (`Rejection.ts:24`) | yes, `Schema.TaggedError` (`Rejection.ts:71-75`) |
| Command | `(tag, options, annotations)` `Command.ts:275` | `tag`, `_tag` and the RPC tag (`Command.ts:315`) | `Annotations` (`Command.ts:303`) | no: `build` calls `Schema.TaggedClass(tag)(tag, input)` without it (`Command.ts:142-145`) |
| Aggregate | `(name, definition, annotations)` `Aggregate.ts:936` | `name` | `Annotations` (`Aggregate.ts:945`) | no schema |
| Decision | `(command, definition, annotations)` `Decision.ts:394` | none: `decisionName = command.tag` (`Decision.ts:404`) | `Annotations` (`Decision.ts:397`) | no schema |
| View | `(name, definition, annotations)` `View.ts:522` | `name` | `Annotations` (`View.ts:534`) | no schema |
| Query | `(name, definition, annotations)` `Query.ts:301` | `name`, also the RPC tag (`Query.ts:331`) | `Annotations` (`Query.ts:312`) | no schema |
| Projection | `(name, definition, annotations)` `Projection.ts:317` | `name` | `Annotations` (`Projection.ts:326`) | no schema |
| Stream | `(name, definition, annotations)` `Stream.ts:224` | `name` | `Annotations` (`Stream.ts:233`) | no schema |
| Policy | `(name, definition, annotations)` `Policy.ts:206` | `name` | `Annotations` (`Policy.ts:214`) | no schema |
| Saga | `(name, definition, annotations)` `Saga.ts:272` | `name`, also `Workflow.make(name)` (`Saga.ts:339`) | `Annotations` (`Saga.ts:281`) | no schema |
| Compaction | `(name, definition, annotations)` `Compaction.ts:170` | `name` | `Annotations` (`Compaction.ts:173`) | no schema |
| Rewrite | `(name, definition, annotations)` `Rewrite.ts:167` | `name`, also `_tag` (`Rewrite.ts:177`) | `Annotations` (`Rewrite.ts:174`) | no: `TaggedClass` without it |
| ExternalSystem | `(name, ops, annotations)` `ExternalSystem.ts:333` | `name` | `Annotations` (`ExternalSystem.ts:337`) | no schema |
| Model | `(name, members, annotations)` `Model.ts:592` | `name` | `Annotations` (`Model.ts:606`) | no schema |
| Api | `(name, options, annotations)` `Api.ts:1456` | `name` | `Annotations` (`Api.ts:1466`) | no schema |
| Relation | `(definition)` `Relation.ts:77` | none (keyed by the model's `relations` record) | none | n/a |
| RequestContext | `<Self>()(key, schema)` `RequestContext.ts:66` | `key`, the Effect `Context.Service` key (`RequestContext.ts:73`) | none | n/a |

The `Annotations` record (`Annotations.ts:27-53`):

```ts
export interface Annotations {
  readonly description?: string;
  readonly httpApiCacheControl?: string;
}
```

Its doc comment invites augmentation (`declare module "@alchemy.run/domain" { interface Annotations { ... } }`,
`Annotations.ts:8-24`). Every block keeps the record as a static, `X.annotations` (for example `Aggregate.ts:971`,
`Model.ts:640`). Arbitrary Effect Schema annotations pass through only for Event and Rejection. For the other kinds a
record with extra keys is kept on `X.annotations` as it is, and nothing reads the extra keys.

Every block but Model, Relation, Command, Event, Rejection and Rewrite is also an Effect `Context.Service`, and the
library writes its key itself: `alchemy/Domain/Aggregate/${name}` (`Aggregate.ts:948`), `alchemy/Domain/View/${name}`
(`View.ts:546`), `alchemy/Domain/Decision/${command.tag}` (`Decision.ts:400`), and the same for Query, Projection,
Stream, Policy, Saga, Compaction and ExternalSystem. The caller has no say in these keys.

## 2. What the library does with each name

| Name | Used as | Where | Stored or a label |
| --- | --- | --- | --- |
| Aggregate name | stream id `${aggregateName}/${id}` | `Aggregate.ts:671`, `Model.ts:1538`, `DurableObjects.ts:1363` | stored |
| Aggregate name | Durable Object name `${aggregateName}Aggregate`, under `${modelName}.` | `DurableObjects.ts:3844`, `DurableObjects.ts:4272-4274` | stored (object identity on Cloudflare) |
| Model name | the model's class `${modelName}.Domain` and every route under it | `Cloudflare/DomainClass.ts:36-37` | stored |
| Event tag | `_tag` of every stored event; the key of its codec; an unknown tag dies with `UnknownEvent` | `Kernel.ts:426-437` | stored |
| View, Projection name | consumer class `${name}View` / `${name}Projection` (+ `V<n>`), target `view:Name#2` | `DurableObjects.ts:288-300`, `DurableObjects.ts:3990`, `DurableObjects.ts:4111` | stored (checkpoints and state) |
| Stream, Policy name | object class `${streamName}Stream`, `${policyName}Policy` | `DurableObjects.ts:4121`, `DurableObjects.ts:4151`, `DurableObjects.ts:4222` | stored |
| Saga name | `Workflow.make(name)`; tag `${modelName}/${name}`; storage name `${modelName}.${name}` | `Saga.ts:339`, `Saga.ts:446-456`, `Cloudflare/index.ts:812-819` | stored (workflow executions) |
| Command tag | RPC tag, HTTP path `/${tag}` | `Command.ts:315`, `Http.ts:271` | wire contract |
| Query name | RPC tag, HTTP path `/${name}` | `Query.ts:331`, `Http.ts:279` | wire contract |
| View, Stream, Aggregate name | RPCs `${name}.get`, `.peek`, `.watch`, `.events`, `.list`, `.snapshot`; paths `/${name}/:key/...` | `ReadRpcs.ts:100-206`, `Http.ts:285-307` | wire contract |
| Api name | HttpApi and group name, client service `alchemy/Domain/Api/${name}/Client` | `Http.ts:452-458`, `Api.ts:1288` | wire contract |
| RequestContext key | the key of the captured context in every command's `SendMeta.context`; an unknown key dies on restore | `RequestContext.ts:93-113`, `Aggregate.ts:358-359`, `Model.ts:1348` | carried in command meta (see "Not checked") |
| Model, aggregate, decision names | keys of the verify lock: `rules.<Model>.<Aggregate or command tag or Model>.<rule>` | `Prove/internal/Lock.ts:208`, `:221`, `:228-238` | stored in a committed file |
| Every name | span names `Domain.send ${aggregate}.${command}`, log fields, duplicate checks | `Model.ts:1406`, `Kernel.ts:466-467` | label |
| Any annotation | `X.annotations` | each `make` | label |

A Durable Object class name is cleaned with `.replace(/[^A-Za-z0-9_.]/g, "_")` (`DurableObjects.ts:4274`,
`Cloudflare/DomainClass.ts:37`), so a name written as a composer identifier (`@beep/inventory/catalog/domain/Import`)
would become `_beep_inventory_catalog_domain_Import`, a new class with none of the old objects.

The verify locks in this repository hold 179 rules for `Catalog` and 9 for `Usage`, keyed by those names: `Import` 34,
`UndoRowStep` 29, `Catalog` 27, `DecideRow` 26, `DecideGroup` 20, `UndoGroup` 15, `Item` 12, `Group` 9, `Row` 7;
`Allowance` 8, `Usage` 1. Counted with a Python `json.load` of `packages/catalog/domain/test/Catalog.lock.json` and
`packages/usage/domain/test/Usage.lock.json`, grouping each rule key by the text before its first dot.

## 3. What it does with `description` and the other annotations

- **`description`** is read through `operationsOf` (`ReadRpcs.ts:244-265`) for what an Api serves: a command's
  `annotations.description`, falling back to its schema description (`ReadRpcs.ts:248-249`); a query's, view's,
  stream's and aggregate's `annotations.description` (`ReadRpcs.ts:252`). That operation description becomes the
  OpenAPI endpoint description (`Http.ts:322-326`), the CLI help (`Cli.ts:324`) and an agent tool's description
  (`Mention.ts:57`, `Mention.ts:70`). An Api's own description is the OpenAPI `info.description` and the group's
  (`Http.ts:456-458`) and the CLI root help (`Cli.ts:541`).
- **An event's or a rejection's description** is a schema annotation, so it reaches JSON Schema and the OpenAPI
  response description ("Too big | ConsistencyTimeout" in the probe below).
- **Nobody reads** the description of a Model, Policy, Saga, Projection, Decision, Compaction, Rewrite or
  ExternalSystem: `rg -n "\.annotations\b" node_modules/@alchemy.run/domain/src` finds only `Http.ts`, `ReadRpcs.ts`,
  `Cli.ts` and the Saga and Cloudflare workflow annotations (an Effect `Context`, not this record).
- **`httpApiCacheControl`** is read for a read's `cache-control` header (`Http.ts:229`). **`httpApiStatus`** is read
  from the failure schema's AST (`Http.ts:120`), so it works only on a Rejection, whose record reaches the schema.
- **Prove, Verify and Explore read no domain annotation.** `rg -n "annotations" Prove Verify Explore` finds only
  `Prove/internal/Symbolic.ts`, which reads Effect's own schema annotations (`representation`, `expected`).
- **The library reads no `identifier`, `title` or `schemaId`.** `rg -n "resolveIdentifier|\.identifier\b"` over the
  library finds only `httpApi.identifier` (`Http.ts:428`). Effect itself does read `identifier`: it names OpenAPI
  components (below).

## 4. Does the composer's record fit, and does the prover tolerate it?

### What `$I.annote` returns

`annote` (`packages/foundation/modeling/identity/src/Id.ts:1778`) merges the caller's extras with
`identifier`, `schemaId` (a symbol), `title` and, when the composer is bound to an authority, `iri` and `curie`
(`Id.ts:1736-1776`, type `IdentityAnnotation` at `Id.ts:806-816`). Run in the probe, for the composer
`Id.make("inventory").$InventoryId.compose("catalog").$CatalogId.compose("domain").$DomainId`:

```text
{"description":"A thing happened","schemaId":"Symbol(@beep/inventory/catalog/domain/Thing)",
 "identifier":"@beep/inventory/catalog/domain/Thing","title":"Thing"}
```

### Proven by running

A throwaway probe in the session's temp directory (not in the repository), with `node_modules` linked to the
repository's and a `tsconfig.json` that extends `tsconfig.base.json`, type-checked with `node_modules/.bin/tsc` and
run with bun:

1. `Domain.Event`, `Rejection`, `Command`, `Aggregate`, `Model` and `Api`, each given
   `$I.annote("<Name>", { description })` as the last argument: **no type error.** The call's result is not a fresh
   object literal, so TypeScript does not apply the excess-property check, and the record is assignable to
   `Annotations` (both of its keys are optional strings).
2. An inline literal with an identity key on a Command, `{ description: "x", title: "y" }`, **fails**:
   `TS2353: Object literal may only specify known properties, and 'title' does not exist in type 'Annotations'.`
   The same literal with `identifier` on an Event passes, since its type includes Effect's declaration annotations.
3. At run time every block's `X.annotations` holds `description`, `identifier`, `title` and the `schemaId` symbol.
4. On an Event the record reaches the schema: `SchemaAST.resolveIdentifier(Event.ast)` reads
   `@beep/inventory/catalog/domain/ThingHappened`, where a bare record leaves it `ThingHappened`. On a Command it does
   not: identifier `DoThing`, description `undefined`.
5. **Stored and wire names do not change.** The tag stays `ThingHappened`, the aggregate name `Thing`, the model
   name `Things`, and the event encodes as `{"_tag":"ThingHappened","n":1}`.
6. **One generated name does change.** Through the library's `toHttpApi` (`Http.ts:399`) and Effect's
   `OpenApi.fromApi`, a rejection annotated with a bare record is the component `TooBigEncoded`; annotated with
   `$I.annote` it is `_beep_inventory_probe_TooBigEncoded`. Paths (`/Bump`), operation id (`CountersApi.Bump`) and
   descriptions are the same. This repository serves its domain Apis over `Domain.protocolWebSocket` and
   `protocolInProcess` (`apps/inventory/src/web/lib/Models.runtime.ts:94`, `:129`), and no file calls `toHttpApi`
   (`rg -n "toHttpApi" apps packages` outside `packages/patches`), so no served document changes today.
7. **The real prover**, `Prove.report(Counter, { source })` from `@alchemy.run/domain/Prove` on a one-invariant
   aggregate:
   - name `"Counter"` literal, annotations from `$I.annote`: `✓ NeverNegative`, proved, and agreed with the real code;
   - name from a helper, `Domain.Aggregate(name("Counter"), ...)`: `counter-helper.ts does not declare the aggregate
     Counter`;
   - a wrapper maker of our own, `Blocks.Aggregate("Counter", { ... }, { description })`, which calls
     `Domain.Aggregate(n, d, $I.annote(n, a))`: proved, like the first.
8. The prover's own `Paths.find` (`Prove/internal/Paths.ts:1065`), called directly on parsed snippets:

   | Snippet | Found |
   | --- | --- |
   | literal name, literal annotation | yes |
   | literal name, `$I.annote(...)` annotation | yes |
   | literal name, an imported constant as annotation | yes |
   | literal name, thunk definition `() => ({ ... })` | yes |
   | `$I.name("Thing")` as the name | no |
   | `const N = "Thing"` then `N` as the name | no |
   | `` `Thing` `` template literal as the name | no |
   | `...$I.block("Thing", ...)` spread as name and annotation | no |

### Proven by reading

- The prover loads each source file twice: the real module through `import()` (`Prove/internal/Source.ts:232`,
  `:300`), so any expression in the annotation position is evaluated by JavaScript, and its text through
  `oxc.parseSync` (`Source.ts:290`) to find definitions. It tells classes apart by their name statics
  (`identityOf`, `Source.ts:76-92`: `modelName`, `aggregateName`, `decisionName`, `policyName`, `sagaName`, `viewName`,
  `tag`).
- `find` matches a `CallExpression` whose `arguments[0]` is a `Literal` equal to the name and whose `arguments[1]` is
  an object, or a zero-parameter arrow returning one, with a given key (`Paths.ts:1081-1093`, `propsOf` at
  `Paths.ts:1051-1057`). It never looks at the callee or at `arguments[2]`. It is how the prover, the lock and Explore
  find an aggregate (`"evolve"`, `Paths.ts:717`, `Paths.ts:1129`, `Explore/internal/ModelSearch.ts:733`), a model
  (`"aggregates"`, `Lock.ts:228-232`, `ModelSearch.ts:821`), a view or projection (`"from"`, `ModelSearch.ts:869`),
  a compaction (`"rollup"`, `History.ts:35`) and a rewrite (`"of"`, `History.ts:48`).
- A decision is found by its object's keys `reads`, `keyOf`, `decide` in `arguments[1]` and by evaluating
  `arguments[0]` to the command class (`Paths.ts:733-773`); its annotation and callee are not read either.
- Events, commands, rejections, queries, streams, policies, sagas, Apis and external systems are never located by name
  in source, so for them alone a computed name would not upset the prover. A mixed rule (literal for six kinds,
  computed for the rest) would be one more thing to remember.

### A second reader in this repository

The block-files law reads blocks from the syntax tree in
`packages/tooling/tool/cli/src/commands/Laws/internal/blocksCode.ts`. It recognises a call of a maker the library
exports, under whatever name the file imported it by, and takes the name from a literal or an empty template
(`blocksCode.ts:226-228`, `:356`). By its own header (`blocksCode.ts:15-17`) it cannot see "a maker passed through a
name of the file's own" or one "reached through a module that re-exports it". A wrapper maker of ours would be
invisible to it until it is taught the wrapper. It is also the natural place for an annotation law: it already finds
every block with its kind and name.

## 5. Census of block declarations

Counted with a throwaway walk of the oxc syntax tree (the parser the prover uses) over every `.ts` file under
`packages`, `apps` and `scratchpad` that imports `@alchemy.run/domain`, excluding `node_modules`, `dist`,
`.claude/worktrees` and `.scratch`. It reads each call of `Domain.<Kind>(...)` (and `Domain.RequestContext<T>()(...)`),
the form of its first argument and of its annotation argument, and that record's keys. The total is re-checked with:

```sh
rg -o 'Domain\.(Event|Rejection|Command|Aggregate|Decision|View|Policy|Saga|Projection|Rewrite|Compaction|Query|Stream|ExternalSystem|Api|Model|Relation|RequestContext)(<[^>]*>)?\(' \
  packages/catalog/domain/src packages/usage/domain/src | wc -l      # 110
```

No other file imports a maker by another name (`rg -n 'from "@alchemy.run/domain"'`: 118 `import * as Domain`, the
rest type imports or text inside tests). `packages/access/domain` declares no block.

### Production code

| Kind | `catalog/domain/src` | `usage/domain/src` | Name given as | Annotation |
| --- | --- | --- | --- | --- |
| Event | 20 | 1 | literal | `{ description }` |
| Rejection | 31 | 3 | literal | `{ description }` 27, `{ description, httpApiStatus }` 7 |
| Command | 18 | 1 | literal | `{ description }` |
| Aggregate | 4 | 1 | literal | `{ description }` |
| Decision | 4 | 0 | the command (`DecideRow.Command`) | `{ description }` |
| Query | 6 | 0 | literal | `{ description }` |
| Projection | 3 | 0 | literal | `{ description }` |
| Stream | 1 | 0 | literal | `{ description }` |
| View | 1 | 1 | literal | `{ description }` |
| Policy | 2 | 0 | literal | `{ description }` |
| Saga | 2 | 0 | literal | `{ description }` |
| Model | 1 | 1 | literal | `{ description }` |
| Api | 3 | 2 | literal | `{ description }` |
| Relation | 2 | 0 | none (object) | takes none |
| RequestContext | 1 | 1 | literal key | takes none |
| **Total** | **99** | **11** | | |

- **Annotation record:** present on all 106 blocks that take one, always an inline object literal; the
  `description` value is a string literal in all 106. Keys: `description` alone 99, `description` with
  `httpApiStatus` 7. No `httpApiCacheControl`, no custom key, no call expression, no imported constant.
- **The 7 with `httpApiStatus`**, all rejections: `packages/usage/domain/src/Allowance/Allowance.rejection.ts:23`,
  `packages/usage/domain/src/Allowance/commands/TakeCall.command.ts:35` and `:61`,
  `packages/catalog/domain/src/Item/Item.rejection.ts:23`,
  `packages/catalog/domain/src/Item/commands/ReplaceItem.command.ts:34`,
  `packages/catalog/domain/src/Import/Import.rejection.ts:33` and `:63`.
- **Identity composer:** 0 of 110. Neither `packages/catalog/domain` nor `packages/usage/domain` has
  `src/internal/identity.ts` or a dependency on `@beep/identity` (`rg -c "@beep/identity" packages/catalog
  packages/usage` finds only `packages/usage/contract`). The same two `src` folders call `S.annotateKey(` or
  `.annotate({` 710 times (`rg -c 'S\.annotateKey\(|\.annotate\(\{'`), which lane on schema annotations covers.
- **Class name and block name:** 62 classes are named as their block; 42 events and commands are declared as
  `class Event` or `class Command` in a file of their own (`export class Event extends Domain.Event("CallTaken", ...)`,
  `packages/usage/domain/src/Allowance/events/CallTaken.event.ts:27`), so the block's name cannot be read from its
  class.
- **The two request-context keys** are written by hand in an identity-like shape that is not the composer's:
  `"@inventory/catalog-domain/Actor/CurrentActor"` (`packages/catalog/domain/src/Actor/Actor.context.ts:57`) and
  `"@inventory/usage-domain/Actor/CurrentActor"` (`packages/usage/domain/src/Actor/Actor.context.ts:41`). The
  composer would write `@beep/inventory/catalog/domain/...`
  (`packages/access/domain/src/internal/identity.ts` says identifiers read `@beep/inventory/access/domain/...`).
- **One name is used twice across models:** the rejection tag `NotPermitted`, in catalog
  (`Import/Import.rejection.ts:33`) and usage (`Allowance/commands/TakeCall.command.ts:61`). Each model's tags are
  its own, so it is not a clash.

### Tests and fixtures

113 declarations, 10 with an annotation (all `{ description }`): `apps/model/test` 9 (all annotated),
`packages/catalog/domain/test` 13 (1), `packages/client/test` 13 (0), `packages/patches/test` 78 (0, the patches'
own fixtures, written the library's way).

### The worked example

`packages/catalog/domain/src/Catalog.model.ts:96-148`, the model, ends:

```ts
export class Catalog extends Domain.Model(
  "Catalog",
  { aggregates: [Import, Row, Group, Item], /* ... */ },
  { description: "The catalog: the review of an import, its rows, the acts on groups of them, and the acts on each" }
) {}
```

Line 147 is one of the 99 bare `{ description }` records. Of what it carries, nothing in the library reads a Model's
description. The name `"Catalog"` on line 97 is stored: it is the Durable Object class `Catalog.Domain`, the prefix of
every route and saga workflow (`Catalog/CreateItems`, storage `Catalog.CreateItems`), and the top key of
`Catalog.lock.json`. It must stay a literal for the prover, the lock and Explore to find the model.

## What this means for the redesign

The constraint common to every option: **the name argument stays a string literal at the call, and keeps its present
value.** A computed name breaks the prover for six kinds (proven), and a new value renames stored streams, Durable
Objects, workflows, consumers and lock keys. So the composer can only own the annotation, or the annotation plus a
check that the name agrees with it.

| Option | What the call site looks like | Library types | Prover | Block-files law | Stored names |
| --- | --- | --- | --- | --- | --- |
| A. Plain `annote` | `Domain.Model("Catalog", { ... }, $I.annote("Catalog", { description }))` | accepted for all 15 kinds (run) | tolerated (run) | sees the block unchanged | none change (run) |
| B. A domain verb | `Domain.Model("Catalog", { ... }, $I.block("Catalog", { description }))` | accepted if it returns a subtype of `Annotations` | tolerated (same position as A) | unchanged | none change |
| C. Name helper returning name and annotation | `Domain.Model(...$I.block("Catalog", { description }), ...)` or `$I.name(...)` | the spread does not type against fixed positions; the helper's name types | **not found** for Aggregate, Model, View, Projection, Compaction, Rewrite (run) | the law loses the name | none, but the model cannot be proved |
| D. Our own wrapper makers | `Blocks.Model("Catalog", { ... }, { description })`, which adds `$I.annote(name, ...)` | accepted (`as typeof Domain.Model`) | tolerated (run, aggregate) | **blind** until taught the wrapper | none change |

- **A, as it stands**, works today with no library change. Its costs: the name is written twice (`"Catalog"` in the
  name and in `annote`) with nothing that says they agree; on Events and Rejections the record also renames the schema
  identifier, which renames OpenAPI and JSON Schema components (`_beep_..._TooBigEncoded`) and Effect's error
  messages; on the other thirteen kinds `identifier`, `title` and `schemaId` are carried and read by nobody.
- **B** is A with a verb shaped for blocks. It can return exactly `Annotations` plus `identifier` (and pass extras such
  as `httpApiStatus` through), drop `schemaId` and `title`, and choose whether an Event's or Rejection's schema
  identifier becomes the composer's string or stays the tag. Module augmentation of `Annotations`
  (`Annotations.ts:8-24`) would let the record's `identifier` be typed and read back as `X.annotations.identifier`,
  and would make an inline literal with that key legal. The twice-written name is then checked by a law built on
  `blocksCode.ts`: the verb's first argument must equal the block's literal name.
- **C** is ruled out for the prover-located kinds and gains nothing for the rest.
- **D** writes the name once and leaves the library's position rules intact, but every reader of blocks in this
  repository (`blocksCode.ts`, the block-files law, the scratch templates) must learn the wrapper, and a reader of
  the code sees `Blocks.Model` where the library's documentation shows `Domain.Model`.
- **Request-context keys** are not annotations. Moving them onto the composer changes their value (the composer's
  shape differs from the hand-written one), and the key travels in every command's metadata, where an unknown key
  makes `restore` die. That is a decision on its own, with a deploy plan.
- **`Context.Service` keys of blocks** are the library's (`alchemy/Domain/<Kind>/<name>`). A repository rule that
  "every `Context.Service` tag comes from the composer" must exempt block classes, or it cannot be met.
- **Enforcement scope**, measured: 106 annotation sites in two packages, all inline literals, all with a literal
  description. A mechanical rewrite of each to the chosen verb is safe for stored names under A, B or D, and for the
  prover under A and B by both reading and running.

## Not checked

- Whether a scheduled command, a saga run or a watch subscription stores `SendMeta.context` durably on the
  Cloudflare host, so that a renamed request-context key would strand stored work. I followed the key into
  `SendMeta` (`Aggregate.ts:358-359`) and into the aggregate's `handle` (`DurableObjects.ts:1353`), not into storage.
- `Verify.report` and Explore run end to end with `$I.annote` annotations on a whole model. Run: `Prove.report` on one
  aggregate. Read: Lock and ModelSearch use the same `Paths.find`, which ignores the annotation argument.
- The wrapper option (D) under Verify, Explore and a decision's proof. Run only for `Prove.report` on one aggregate.
- Whether the effect language-service diagnostics the repository's type-check runs object to `$I.annote` in this
  position. The probe's type-check printed only diagnostics unrelated to it (`schemaNumber`, `globalConsole`).
- The library's newer upstream versions: everything here is the pinned build at `449ba5c` with the five patches.
- `scratchpad/experiments`: the walk included `scratchpad` and found no block declaration there.
