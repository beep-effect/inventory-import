# Reach: what the three verbs cannot name, and what the design costs in use

Review lane `reach` of the identity exploration, against the chosen design in `scratchpad/experiments/identity/`
(`Identity.ts`: `make`, `Composer { packageName, id, named, annotate }`, `nameOf`) and the twelve answered decisions
in `explorations/identity/decisions/`.

**The short answer.** The three verbs reach every API the decisions put in scope **by type**: each one takes a
string (`id`), a record (`named`) or is a schema (`annotate`), and a test here compiles and runs each form. What the
design cannot reach is elsewhere:

1. **Names the law cannot accept.** The law holds a name equal to its class, const, tag or block and unique in its
   package. Over owned `src` that refuses **62 declarations in 28 groups** whose names repeat inside one package
   (research 01 counted 14, because it counted the identifiers written today, not the declarations that will get one),
   most of them the module-namespace convention (`ItemState.State`, `RowState.State`, `CreateItem.Outcome`), plus
   the exported checks whose const is camel case (`notNegative` named `NotNegative`) and 40 domain blocks whose class
   is called `Event` or `Command`. None of these is a verb hole; each needs a law rule or a rename.
2. **One name that travels.** `Domain.RequestContext` is a `Context.Service` key, in scope, and `id` fits; but the
   key is carried in every command's `SendMeta.context` and restored by key, and `restore` dies on a key it does not
   know (run, below). It is the one value the redesign changes that crosses from one process to another.
3. **Slips that compile and pass the sketched law.** A check after `annotate` in the pipe silently unnames the schema
   (run), a name put on a field instead of the struct leaves the class unnamed (run), `named` in a class record or in
   Effect's `.annotate` is a second spelling. The law needs position rules, not only literal equality.

## How this was checked

- **Owned `src`**, for every count below: the `src` folders of every workspace that is not vendored (vendored = has a
  `vendor.json`: `@beep/identity`, `@beep/schema`, `@beep/utils`, `@beep/types`), plus `apps/inventory/cli/src`, which
  belongs to `@inventory/app`. As a shell array:

  ```sh
  O=(apps/inventory/src apps/inventory/cli/src apps/model/src packages/access/*/src packages/catalog/*/src
     packages/client/src packages/drivers/*/src packages/foundation/browser/browser/src
     packages/foundation/modeling/csv/src packages/foundation/modeling/vocabulary/src
     packages/foundation/modeling/xlsx/src packages/foundation/primitive/observability/src
     packages/foundation/testing/test-throw/src packages/foundation/typing/unsafe-assert/src
     packages/foundation/ui-system/*/src packages/infra/src packages/kernel/src packages/ontology/src
     packages/review/src packages/tooling/tool/cli/src packages/usage/*/src)
  rg -o -g '*.{ts,tsx}' -e '<pattern>' "${O[@]}" | wc -l
  ```

  These are text matches: comments and doc examples are included, so they are upper bounds (the AST counts of
  research 02 and 07 are lower).
- **Declarations and names**: a throwaway oxc-parser walk (oxc-parser 0.161.0 from the root `node_modules`, run with
  bun from the session's temp folder, not committed) over the same 1,494 files. It records every top-level class whose
  superclass is a schema class, a service, a middleware, a domain block, `Data.*` or `Cloudflare.*`, and every
  top-level const rooted at `S.<Upper>`, `LiteralKit`, `Context.Reference`, `S.makeFilter` or `S.is*`, with the
  name the law would give it (the class or const name; a block's literal name). 2,432 declarations fall in the
  law's scope by the decisions (every schema class, every exported schema const, every error, service, reference,
  middleware and block, and exported checks). A second walk counted every `.pipe(...)` holding a composer annotation.
- **Tests in this folder**: `reach.ts` + `reach.test.ts` (14 tests) and `newcomer.ts` + `newcomer.test.ts`
  (9 tests). `cd scratchpad && bunx vitest run experiments/identity/review/reach`: 2 files, 23 passed.
  `bun run scratch:check`: no line in `review/reach`; it fails on other lanes' files (`law/identityCode.ts`,
  `review/types/*`), left alone.

## 1. Every API that takes a name

"Reaches" is where the string ends up. "Verb" is which of the three fits the argument by type (tested where marked).
"Scope" is what the decisions say. Verdicts: **nameable** (in scope, a verb fits); **hole** (in scope, no verb or no
name the law can accept); **out by decision**; **out, should be said** (no decision, and the standard should say so
rather than leave it to a reader); **ask**.

| API | Sites (`rg` pattern) | Reaches | Verb | Scope | Verdict |
| --- | --- | --- | --- | --- | --- |
| `S.Class` | 63 (`extends S\.Class<`) | AST identifier: "Expected …" messages, JSON Schema `$defs`, OpenAPI components; the class marker `~effect/Schema/Class/<id>` (run-time `S.is`) | `id` (scenarios) | in: every schema class | nameable |
| `S.TaggedError` | 116 (`extends S\.TaggedError<`) | as `S.Class`, plus `error.name`, which is the refusal log's `error.type` | `id` (scenarios) | in | nameable; Effect makes the id optional, so only the law requires it |
| `S.TaggedClass` | 0 | as `S.Class` | `id` (tested: `Moved`) | in | nameable |
| `S.Error` | 0 | as `S.Class` | `id` (tested: `Jammed`) | in | nameable |
| `Model.Class` (`effect/schema/Model`) | 1 (`packages/kernel/src/Activity.schema.ts:51`) | as `S.Class` | `id` (tested: `Ledger`) | in (a schema class), not in the three-verbs list | nameable; the law's matcher list must name it |
| `<Class>.extend<X>(id)` | 0 (`\.extend<[A-Z]\w*>\(`) | as `S.Class` | `id` (scenarios) | in | nameable |
| `S.Opaque` | 1,025 (`extends S\.Opaque<`) | through the inner schema's annotation | `annotate` (scenarios) | in | nameable; **position slips** (section 5) |
| exported schema const | 1,040 census (`S.*`, `LiteralKit`, piped schemas) | AST identifier | `annotate` | in | nameable; 4 names repeat in catalog-domain alone (section 4) |
| `S.declare` | 18 (`S\.declare\(`) | AST identifier | `named` **and** `annotate` both fit (tested: `CentsByRecord`, `CentsByPipe`) | in (exported schema) | nameable; the law must pick one form |
| `S.brand` | 21 (`S\.brand\(`) | the type only (`Schema.ts:5358`) | `id` fits (tested: `Sku`) | not decided | out, should be said: no run-time name; today written twice (`S.brand("X"), annoteSchema("X")`) |
| `S.makeFilter`, `S.isPattern`, `S.isBetween`, other checks | 67 (`S\.makeFilter\(`); 17 top-level check consts, 6 exported | the check's annotation; the last check's identifier is the schema's | `named` (tested: `underAHundred`) | the three-verbs decision says where `named` goes, the classes-and-exports decision names schemas only | **ask**: is an exported check required to have a name? |
| `S.annotate` / `.annotate` | 1,005 (`\.annotate\(`) | the record | `annotate` replaces the identity part | a hand `identifier` is refused | nameable; the law must refuse the **key** (section 5, A3) |
| `S.annotateKey` | 3,703 (`\.annotateKey\(`) | a field's record; `Annotations.Key` has no `identifier` | none needed | out by Effect | out |
| `S.TaggedStruct`, `S.tag`, `S.TaggedUnion`, `LiteralKit` values | 19 / 375 / 154 / 379 | `_tag` and literal values: wire and stored events | must not take `id` | wire | out, should be said |
| `Context.Service` | 65 text, 59 classes | the Context slot; "Service not found: <key>" | `id` | in | nameable; 61 literal keys change value, in process only |
| `Context.Reference` | 10 | as above | `id` | in | nameable |
| `HttpApiMiddleware.Service` / `RpcMiddleware.Service` | 2 / 2 | a Context key and `<id>/Client` | `id` (tested: `Signed`) | in | nameable |
| `Domain.RequestContext` | 2 classes (`packages/catalog/domain/src/Actor/Actor.context.ts:57`, `packages/usage/domain/src/Actor/Actor.context.ts:41`) | **every command's `SendMeta.context`**, restored by key in the aggregate's host; a live read's socket attachment | `id` (tested: `CurrentActor`) | in (a `Context.Service` key; the literal-key rule refuses the literal) | nameable, **travels**: **ask** (section 3) |
| `@alchemy.run/domain` blocks with a record (Event 21, Rejection 34, Command 19, Aggregate 5, Query 6, Projection 3, View 2, Policy 2, Saga 2, Stream 1, Model 2, Api 5, Decision 4) | 126 (`Domain\.[A-Z]\w*\(`), 106 census classes | `X.annotations`; on Event and Rejection the schema's identifier too | `named` (scenarios) | in | nameable; the block's literal stays and is what is stored; 40 classes are called `Event`/`Command`, so the law reads the block literal, and a Decision's class name |
| `Domain.Relation` | 2 | nothing: no name, no record | none | nothing to name | out (the law must not ask) |
| `Data.TaggedClass` / `Data.TaggedError` | 1 / 0 (`packages/infra/src/OpReferences.stack.ts:104`) | `_tag`, in memory (an alchemy secrets provider) | `id` fits and becomes the tag (tested: `OpEnvReferences`) | not a schema | out, should be said: the hand-written `"@beep/infra/SecretProvider::OpEnvReferences"` looks like an identity string and the literal-key rule must not read it |
| `Effect.fn(name)` | 795 literal of 815 (`Effect\.fn\("`) | span names, stack labels, logs | none | not decided | out, should be said |
| `Effect.withSpan`, `annotateLogs`, `annotateCurrentSpan`, `annotateSpans` | 19 / 17 / 5 / 1 | spans, logs | none | not decided | out, should be said |
| `Layer.span` / `Layer.withSpan` | 0 / 0 | | | | |
| `Metric.*` | 10 | OpenTelemetry series | none | not decided | out, should be said |
| `Config.*("NAME")` | 19 | environment variable names | none | outside contract | out, should be said |
| `HttpApi.make` / `HttpApiGroup.make` / `HttpApiEndpoint.*` | 1 / 7 / 32 | client property paths, `operationId`; a group also mints the Context key `effect/http-api/HttpApiGroup/<id>` (`HttpApiGroup.ts:398`) | must not take `id` | wire | out, should be said, with the group's own Context key named as Effect's |
| `Rpc.make`, `RpcGroup.make`, `Workflow.make` | 0 / 0 / 0 | | | | |
| `effect/workflow` `Activity.make({ name })` | 5 in `Item/TakeBackItems.saga.ts` and `Item/CreateItems.saga.ts` (the other 16 `Activity.make` matches are the kernel's `Activity` schema) | durable step names, one built with a template (`TakeBackItems.items/${index}`) | none | stored | out, should be said |
| `Cloudflare.Worker<Self>()("…")`, `Cloudflare.Workflow<Self>()("…")`, `Cloudflare.Workflows.task` | 2 / 3 (`apps/model/src`) | deployed resource and workflow names | `id` fits the class forms by type (same shape as `Context.Service`) | stored | out, should be said: the law's service matcher must not catch them |
| `Cloudflare.*("…")`, `Alchemy.*("…")`, `GitHub.*("…")` resources | 28 (`packages/infra/src`) | deployed resource ids | none | stored | out |
| `Atom.kvs({ key })`, `localStorage`/`sessionStorage` `getItem`/`setItem` | 3 / 11 call lines | stored browser keys | none | stored | out |
| `Atom.family`, `Queue.*`, `PubSub.*` | 64 / 27 / 0 | no name in Effect | | | nothing to name |
| React `createContext`, `displayName` | 1 real (`ui/src/components/sortable.tsx:552`) / 0 | none | | | nothing to name |
| `Command.make`, `Flag.*("…")`, `Argument.*("…")` (effect/cli) | 211 / 147 / 64 | argv tokens | none | outside contract | out |
| `Symbol.for`, `GlobalValue` | 0 / 0 real | | | | |
| Error codes, message ids | the `_tag` is the code; no message-id catalogue (`messageId` hits are DOM ids in `file-upload.tsx`) | | | | out |

**No API in scope is out of the verbs' reach by type.** The rows marked "out, should be said" are the ones a person
will wonder about once the law says "every declaration": the standard should list them as outside the law, by
decision, so the law is not read as a ledger of what it skipped.

## 2. The holes, written out, and what would close each

Every hole is a correct name the law (as `Identity.ts` sketches it) cannot accept, or a value that moves.

| Hole | Count | Written as it would have to be (file) | What closes it |
| --- | --- | --- | --- |
| H1. A name repeated inside a package, mostly the module-namespace convention: four `State` in catalog-domain (`Item.state.ts:101`, `Import.state.ts:321`, `Row.state.ts:137`, `Group.state.ts:146`, read as `ItemState.State`), four `Outcome` (`Item/commands/*.command.ts`), `Decided` ×3, `Untouched` ×2 | 62 declarations in 28 groups (catalog-domain 10, repo-cli 14, catalog-host 3, ui 1) | `export const State = LiteralKit([...]).pipe($I.annotate("ItemState", ...))` (`reach.ts`, `State`): the verbs take it, the equality rule refuses it | (a) a law rule "the name **ends with** the declaration's name, capitalised" (`ItemState` ⊇ `State`, `NotNegative` ⊇ `notNegative`); (b) rename the declarations (`ItemState.ItemState`, a stutter, across every import site); (c) a module step on the composer, which the decision rejected. Recommended: (a). **Ask.** |
| H2. Exported checks: const in camel case, name in Pascal case (`notNegative` / `NotNegative` in the scenarios; `onePreferredAtMost` / `OnePreferredAtMost` in `catalog/contract/src/Item/values/ItemFields.value.ts:64`) | 6 exported, 17 top level | `S.isBetween({...}, $I.named("UnderAHundred", ...))` (`reach.ts`) | the same rule as H1(a); or the law compares after capitalising the first letter. Whether exported checks are in scope at all: **ask** |
| H3. Blocks in a file of their own, class `Event` or `Command` | 40 (21 + 19) | `class Event extends Domain.Event("CallTaken", f, $I.named("CallTaken", ...))` | a law rule: a block's name is its literal first argument (what is stored), a Decision's is its class name. No surface change |
| H4. A name the block stores clashing with a schema's: aggregate `Row` (`catalog/domain/src/Row/Row.aggregate.ts:40`) and schema class `Row` (`Reading/values/Row.value.ts:16`) | 1 | both `"Row"`; the uniqueness rule refuses the pair | rename the schema (`ReadingRow`): the aggregate's name is a stream id and a Durable Object class and cannot move |
| H5. A name from a const whose type is the literal | 1 (`access/web/src/Access/AccessForms.runtime.ts:67`) | `$I.id(toteMissingTag)` (`newcomer.ts`, C4): the type takes it, the law cannot read it | write the literal twice (the law then holds them equal) |
| H6. Names deliberately different from the declaration today | 32 (census: a current identifier ≠ the class or const, e.g. `ReviewOutcome` named `RowOutcome`, `XlsxSheetName` named `SheetNameXmlSafe`) | | each becomes its declaration's name under the law: the identifier text (and "Expected …") changes; the rename is the sweep's |
| H7. `Domain.RequestContext`: nameable, but the value travels | 2 | `Domain.RequestContext<CurrentActor>()($I.id("CurrentActor"), Acting)` (`reach.ts`) | section 3. **Ask** |

No fourth verb would close any of these: each is a rule about which literal the law accepts. A fourth verb was
considered for H1 (`$I.in("Item").annotate("State")`) and is the module step the decision of 2026-12-03 ("an
identifier is the package and a name") rejected, with the drift research 02 measured (177 of today's `create`
segments do not name their file).

## 3. The names that travel

Read in the code that writes and reads each, not taken from research 04.

**The request-context keys.** Today `"@inventory/catalog-domain/Actor/CurrentActor"` and
`"@inventory/usage-domain/Actor/CurrentActor"`; with `$I.id("CurrentActor")` they become
`@inventory/catalog-domain/CurrentActor` and `@inventory/usage-domain/CurrentActor` (still distinct; the name cannot
keep `Actor/`, since a name has no `/`).

- Written: `Domain.RequestContext` registers the key in a module-level map (`node_modules/@alchemy.run/domain/src/RequestContext.ts:66-86`).
  `capture` encodes every registered service present in the fiber under its key (`:93-100`), called when a command is
  sent (`Model.ts:1348`, `:1589`) and when a live read is authorised (`Api.ts:1048`). The middleware that provides the
  actor runs in the model Worker (`apps/model/src/Session.layer.ts`); the browser never sends the key.
- Carried: in `SendMeta.context` (`Aggregate.ts:356-368`) from the Worker to the aggregate's Durable Object
  (`DurableObjects.ts:1342-1356`), in a live read's subscription, persisted with `socket.serializeAttachment`
  (`DurableObjects.ts:665-668`) and read back on each push (`:739`), and in a scheduled command's durable job
  (`DurableObjects.ts:2163-2190`).
- Read: `restore` (`RequestContext.ts:100-108`) at `Kernel.ts:1657` and `:1849` (an effectful decision) and
  `Watch.ts:106` (a live read). **An unknown key dies** with `UnknownRequestContext` (run: `reach.test.ts`, "dies on a
  context sent under the key older code registered").
- Side by side: a Worker on new code sends `{ "<pkg>/CurrentActor": … }` to an object still on old code, or the
  reverse: the decision dies, the person's press fails as a defect. A socket attached by old code and pushed by new
  code: its subscription's context dies on restore, and the read closes (`deliverPush` closes with 1011). A scheduled
  command armed by old code: dies, and the job is redelivered as a defect (`DurableObjects.ts:2191`) until it is
  cleared. This repository arms none: `rg '\.schedule\(' packages/*/src packages/*/*/src apps/*/src` finds one hit,
  `openrouter/src/internal/plan.ts:126`, a retry policy, not a domain schedule.
- Not changed by it: the verify locks (`Catalog.lock.json` and `Usage.lock.json` hold the rules' source text, which
  says `yield* CurrentActor`, never the key); the prover labels a context by the text after its last `/`
  (`Prove/internal/Interpreter.ts:1539`), `CurrentActor` both ways.
- Not verified: whether Cloudflare keeps a hibernated WebSocket across a deploy (if it does not, the socket case
  cannot happen), and how long old and new code of one script run side by side during a deploy.

**Block names in stream ids, Durable Object classes, saga storage.** Unchanged: the block's literal stays, and the law
holds `named`'s literal equal to it. `named` changes only `X.annotations`, and for an Event or a Rejection the
schema's AST identifier (the scenario test reads `Tally.aggregateName` = `"Tally"`). The class marker an Event's
schema carries is `~effect/Schema/Class/<tag>` (`Schema.ts:17449-17466`, from `Schema.TaggedClass(tag)` at
`Event.ts:81`), so it does not move either. Stored events are decoded by `_tag` (research 03, `Kernel.ts:426-437`).

**An error's `name`.** For the 52 of 75 `@inventory/*` tagged errors written today with no identifier argument (research 02), `name` is the
tag; with `$I.id` it is the whole identifier (run: `reach.test.ts`, "is the tag without id and the whole identifier
with it"). Readers: the refusal log line's `error.type` is the whole name
(`packages/foundation/primitive/observability/src/Logging.ts:216`); the span attribute and the `app_refusals` metric
take the text after the last `/` (`Span.rules.ts:156`, `Logging.ts:218`), so they do not move. A saved log query
on `error.type = "ColumnNotFound"` stops matching on the deploy: not checked (no dashboard is in the repository).
`Schema.Defect` writes a non-default `name` when it encodes an error (`Schema.ts`, `Defect`), so a defect stored in a
workflow step's result would hold the new text; nothing reads it back as a key. Whether any stored step holds a
defect was not checked.

**Service keys, middleware keys.** The 61 literal keys change value (`@inventory/catalog-domain/Answer/Answerer.port/Answerer`
becomes `@inventory/catalog-domain/Answerer`). A `Context` lives in one process; no key found on the wire. Whether an
RPC middleware's key is ever sent by Effect's RPC protocol was not checked.

## 4. Names that repeat, and what a person debugging loses

**Ten of the 28 repeated names** (the census lists all; `dups.tsv` was not kept in the repository):

| Package | Name | Where | New name it would need |
| --- | --- | --- | --- |
| catalog-domain | `State` ×4 | `Item.state.ts:101`, `Import.state.ts:321`, `Row.state.ts:137`, `Group.state.ts:146` | `ItemState`, `ImportState`, `RowState`, `GroupState` |
| catalog-domain | `Outcome` ×4 | `Item/commands/{Create,Remove,Restore}Item.command.ts`, `Import/commands/AuthorizeConfirmPlanExpiry.command.ts` | `CreateItemOutcome`, … |
| catalog-domain | `Decided` ×3 | `Row/Row.state.ts:96`, `Group/Group.state.ts:94`, `Import/values/Decided.value.ts:69` | `RowDecided`, `GroupDecided`, `Decided` |
| catalog-domain | `TakenBack` ×3 | `Import/Import.state.ts:243`, `Import/values/TookBack.value.ts:24` (local), `Import/values/TakenBack.value.ts:27` | `ImportTakenBack`, `TookBack`, `TakenBack` |
| catalog-domain | `Row` ×2 | the aggregate and `Reading/values/Row.value.ts:16` | the schema: `ReadingRow` |
| catalog-domain | `Patch` ×2 | `values/Patch.value.ts:13`, `Review/values/Patch.value.ts:26` | `ReviewPatch` |
| catalog-host | `OwnerRow` ×2 (both local classes) | `DraftStore.adapter.ts:75`, `ImportBatchStore.adapter.ts:62` | `DraftOwnerRow`, `BatchOwnerRow` |
| ui | `SearchText` ×2 | `values/SearchText.value.ts:15`, `TableSearch.runtime.ts:28` (local `S.Class`) | `TableSearchText` |
| repo-cli | `PackageManifest` ×2 (both `S.Class`: a run-time marker clash) | `commands/Alchemy/Alchemy.schema.ts:94`, `commands/ConfigSync/ConfigSync.task.ts:75` | `AlchemyPackageManifest`, `ConfigSyncPackageManifest` |
| repo-cli | `Role` ×2 | `commands/Pr/Provenance.schema.ts:382`, `commands/Infra/InfraSetup.schema.ts:42` | `ProvenanceRole`, `InfraRole` |

Only an `S.Class`, `S.TaggedError` or service pair collides at run time (the class marker, the Context slot); an
`S.Opaque` or plain schema pair only shares a name in messages and JSON Schema. `RowOutcome`, research's catalog
repeat, disappears: its const is `ReviewOutcome`, and the law names it so.

**Ten of the 177 `create` segments that do not name their file** (my rule: the segment is not the file's path under
`src` with or without its kind suffix, nor its stem; research 02 counted 185 by its own rule):

| File | Segment today | Identifier today → new | `rg -w` in the package / declarations | Composer call with that literal |
| --- | --- | --- | --- | --- |
| `review/src/SavedProgress/values/FileKeeping.value.ts` | `SavedProgress` | `…/review/SavedProgress/FileKeeping` → `@inventory/review/FileKeeping` | 10 / 1 | 1 |
| `form/src/values/ErrorMessage.value.ts` | `FormHook` | `…/form/FormHook/MessageError` → `@inventory/form/MessageError` | 3 / 1 | 1 |
| `review/src/Region/values/Layout.value.ts` | `parts` | → `@inventory/review/Layout` | 27 / 2 | 1 |
| `review/src/Draft/Act.rules.ts` | `ReviewDraft` | → `@inventory/review/TravelWay` | 11 / 2 | 1 |
| `openrouter/src/OpenRouter.schema.ts` | `OpenRouterModel` | → `@beep/openrouter/ModelId` | 40 / 2 | 1 |
| `ontology/src/internal/terms.ts` | `PropertyRead` | → `@inventory/ontology/PropertyKind` | 3 / 1 | 1 |
| `usage/contract/src/Allowance/values/ModelCallPurpose.value.ts` | `Allowance/ModelCall` | → `@inventory/usage-contract/ModelCallPurpose` | 9 / 2 | 1 |
| `access/domain/src/Session/values/SignUpSetting.value.ts` | `Session/SignUp` | → `@inventory/access-domain/SignUpWords` | 4 / 1 | 1 |
| `access/domain/src/People/values/Account.value.ts` | `People/PeopleStore` | → `@inventory/access-domain/Account` | 12 / 1 | 1 |
| `access/contract/src/values/AccountEmail.value.ts` | `Session/SessionState` | → `@inventory/access-contract/AccountEmail` | 19 / 2 | 1 |

Command for each row, from the repository root (`d` the package folder, `n` the name):
`rg -w -g '*.{ts,tsx}' "$n" $d/src | wc -l`; `rg -n -g '*.{ts,tsx}' "(class|const|function|interface|type) $n\b" $d/src`;
`rg -n -g '*.{ts,tsx}' "(annoteSchema|annote|annoteError)(<[^>]*>)?\(\"$n\"|\\\$I\`$n\`|identifier: \"$n\"" $d/src`.

**Does `<package>/<Name>` lose what a person debugging needs?** It loses the file, but today's middle segment does
not reliably give it: in all ten rows above it names a group, a sibling or a hook, not the file the declaration is
in, and a person who trusts it opens the wrong file. Given only the new identifier, the way in is two searches: the
package's folder (`rg -l '"name": "@inventory/access-domain"' -g package.json`, one hit) and the literal
(`rg '\$I\.(id|annotate|named)\("Account"' packages/access/domain/src`), which the law's uniqueness rule makes exactly
one hit. Today the composer literal is also one hit in each row; the declarations search gives 1 or 2 (a type of the
same name), and a whole-repository word search gives up to 102 (`ModelId`). For the names that repeat today
(`State`: 232 word hits and 8 declarations in catalog-domain) the identifier alone cannot find the file until H1
renames them.

## 5. Daily use: fifteen declarations as a newcomer writes them

`newcomer.ts` writes the three forms research 01 counts most (an exported schema const, an `S.Opaque` class, a tagged
error) five times each; `newcomer.test.ts` runs what each does. "Law" is the law as `Identity.ts` sketches it: the
name equals its declaration, a name is given once in a package, the package name equals `package.json`, a class or
error record has a description.

| Slip | Type | Law (sketched) | Run time |
| --- | --- | --- | --- |
| A2 name ≠ const (`Bay` / `"Bays"`) | through | refuses | wrong identifier |
| A3 `.annotate({ identifier: $I.id("Level"), description })` | through | refuses only if it refuses the `identifier` **key** | right identifier, a second spelling |
| A4 `pipe($I.annotate("Shelfmark", …), S.check(…))` | through | **through** | **unnamed** (`resolveIdentifier` reads the last check, `annotations.ts:6-8`) |
| A5 `{ description: "" }` | through | **through** | empty description |
| B2 class `Crate` named `"Crates"` | through | refuses | wrong identifier |
| B3 `$I.annotate("Pallet", …)` on a field, not the struct | through | **through** unless it reads the call's position | class **unnamed**, field named `Pallet` |
| B4 `S.Struct(…).annotate($I.named("Tote", …))` | through | **through** unless it names positions | same identifier; a tagged union's `cases` dropped (run) |
| B5 Effect's own `.annotate({ description })` | through | refuses | unnamed |
| C2 `S.TaggedError<…>()("CrateMissing", …)` as Effect's docs write it | through | refuses | named by the bare tag |
| C3 `$I.named(…)` as the error's record | through | **through** (it has a description) | same identifier, the name once more; against the plain-record decision |
| C5 record left out | through | refuses | no description |
| `$I.id("TagFromId")` given as the **tag** (`reach.ts`) | through | refuses if it requires a literal tag | `_tag` is the whole identifier; `catchTag("TagFromId")` then fails to type |
| A class record with its own `identifier` (`reach.ts`, `RecordOverride`) | through | refuses (hand identifier) | AST says `Elsewhere`, `.identifier` says the composer's |
| a name with a no-break space or a carriage return | through (`NameProblem` checks space, `\n`, `\t`) | through | a name nobody can type |
| refused, as it should be: no description, a space, `/`, `S.Opaque<X>()($I.id("X"))` | refuses | | |

Correct declarations the design refuses: C4 (a name from a literal-typed const: the type takes it, the law cannot);
every H1 to H4 name; a check whose const is camel case, under strict equality.

The live count of the worst slip, A4, is **0**: of 1,250 `.pipe(...)` calls in owned `src` that hold a composer
annotation today, 32 continue after it, with `S.toTaggedUnion` (24), `withStatics` (6) and `S.annotateEncoded` (2),
none of which hides the identifier; none is followed by `.check`. So the law can start with the position rule green.

**The one surface change that would help most.** Make `annotate` data-first only: `$I.annotate(schema, "Name", { … })`
wraps the whole expression, so the name is applied last by construction (A4 cannot be written without a visible
`.check` on the call's result), and it cannot be dropped on a field inside a struct by habit as easily (B3).
Against it: the measured A4 count is 0, so it prevents a slip nobody has made; it moves the name from beside
`const X =` to the end of an expression for 1,250 sites; B3 stays writable; and the decision kept the pipe form so
`annoteSchema` calls convert in place. A law rule closes A4 and B3 for nothing at the call site: "the composer call
is the last step of the outermost chain of the declaration's initializer or class argument". So I do not offer the
surface change; I offer three law rules instead, and one change to `Identity.ts`:

1. `annotate` stands last in the outer chain of the declaration it names (A4, B3).
2. Each verb in its position only: `id` as the identifier argument, never a tag; `named` as the record argument of a
   check, `S.declare` or a block, never a class or error record (that is the plain-record decision) nor Effect's
   `.annotate`; `annotate` as a pipe step or data-first. One form for `S.declare` (B4, C3, `CentsBy*`).
3. The `identifier` key is refused anywhere in `src`, whatever its value (A3, `RecordOverride`).
4. `Identity.ts`: `NameProblem` refuses any white space (`\s`, which covers no-break space and `\r`), not three
   characters.

## Not checked

- No screen was looked at; nothing here changes what a person sees except the 400 message text research 04 names.
- The tsgo language service was run over this folder (`scratch:check`), not over the repository's packages.
- Cloudflare's deploy behaviour for hibernated WebSockets and for version overlap between a Worker and its Durable
  Objects.
- Whether Effect's RPC protocol sends a middleware key; whether any stored workflow step holds an encoded defect.
- The census is syntactic: a schema const not rooted at `S.*`, `LiteralKit` or a piped schema is missed, and a
  `schema?` row may be a non-schema value; the 62/28 and 32 counts carry that error.
- `apps/inventory/cli/src` is a second `src` of `@inventory/app` with no `package.json` of its own: whether it gets its
  own `internal/identity.ts` and how the once-per-package rule spans both folders is a law question not settled here.
