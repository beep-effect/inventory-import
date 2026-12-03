---
type: Research
title: "What breaks if an identity string changes"
description: "Where the strings, symbols, IRIs, CURIEs, slugs and titles the identity composer makes flow to (storage, wire, telemetry, generated files, tests, runtime lookups), and the blast radius of three changes to their format."
from: explorations/identity
---

# What breaks if an identity string changes

Lane 04 of the identity exploration. The decision
`explorations/ideal-architecture/decisions/2026-11-29-identity-ts-is-the-one-file-internal-holds-in-a-ui-package.md`
says identity strings are what "a person's stored data and the telemetry names are built from". This report follows
every value the composer makes to where it ends up, so the redesign knows what a format change costs.

The short answer: **no stored value in D1 or in the browser is an identity string, and nothing written to storage is
built from one.** The strings reach four places a change would touch: the OpenAPI document's component names, the
text of a 400 problem's `errors[].message`, one log annotation (`error.type` on a refusal line), and about 45 test
lines that pin the literal strings. IRIs and CURIEs have no consumer outside the identity package.

All counts exclude `node_modules`, `dist`, `.claude/worktrees` and `.scratch`. The command for each is given so it can
be re-run from the repository root.

## 1. What the composer makes today

### The 18 composers

`fd -H -E node_modules -E .claude -E .scratch -E dist -p 'internal/identity.ts$' .` finds 18 files. They fall into
two roots:

| Root | Packages (npm name) | IRI and CURIE |
| --- | --- | --- |
| `Id.make("inventory").$InventoryId.compose(...)`, giving `@beep/inventory/...` | `@inventory/access-contract`, `-domain`, `-host`, `-web`, `@inventory/form`, `@inventory/kernel`, `@inventory/ontology`, `@inventory/review`, `@inventory/usage-contract` (9) | none: `make` is called without a binding |
| `$I.compose(...)` from `@beep/identity/packages`, giving `@beep/<name>/...` | `@beep/better-auth`, `@beep/d1`, `@beep/openrouter`, `@beep/browser`, `@beep/csv`, `@beep/vocabulary`, `@beep/xlsx`, `@beep/observability`, `@beep/infra` (9) | yes, under `https://beep-effect.com/ns/` |

`$I` is `Identity.make("beep", { authority: IdentityAuthority, prefix: "beep" }).$BeepId`
(`packages/foundation/modeling/identity/src/packages.ts:53`), so every composer derived from it carries the binding.
The `Id.make("inventory")` composers do not (`packages/access/web/src/internal/identity.ts`, the line Benjamin quoted).
`createComposer` only computes `iri` and `curie` when a binding is present
(`packages/foundation/modeling/identity/src/Id.ts:1683-1692`).

The tooling CLI (`@beep/repo-cli`) takes `$RepoCliId` from `@beep/identity/packages` in 160 files, and the vendored
`@beep/schema` and `@beep/utils` take `$SchemaId`, `$UtilsId`, `$RepoUtilsId` and `$BeepId`
(`packages/foundation/modeling/schema/src/internal/SchemaId.ts:26`, `packages/foundation/modeling/utils/src/Path.ts:20`).
Counted with `rg --no-filename -o 'import \{[^}]*\} from "@beep/identity/packages"' packages apps | grep -o '\$[A-Za-z]*'
| sort | uniq -c`.

For each `@beep/*` package the identity root already equals the npm name. For each `@inventory/*` package it does
not: `@inventory/access-web` mints `@beep/inventory/access/web/...`. The vendored `make` refuses an `@inventory` base:
`Id.make("@inventory/access-web")` throws `Schema validation failed` (checked with `bun -e`), which is why the
2026-11-18 "kernel identity" decision (`explorations/ideal-architecture/DECISIONS.md:195-199`) chose
`@beep/inventory/kernel/...`.

### Packages with no composer

The four `catalog` packages, `@inventory/client`, `@inventory/usage-domain`, `@inventory/ui`, `@inventory/app` and
`@inventory/model-app` import nothing from `@beep/identity` (`rg -l --glob '!node_modules' '@beep/identity'
packages/catalog` prints nothing). They write identifiers by hand in three shapes:

- bare names: 413 `identifier: "..."` literals with no `@` root, most in `packages/catalog/contract` (67 files) and
  `packages/catalog/domain` (67 files), e.g. `identifier: "KeptLevel"`
  (`packages/catalog/domain/src/values/LevelState.value.ts:92`);
- npm-name roots: `@inventory/client/Model/Sent` (`packages/client/src/Model.schema.ts:22`) and
  `@inventory/model-app/HostedModel/HostedModel` (`apps/model/src/HostedModel.schema.ts:30`), 13 literals;
- file-name roots for Context keys: `"@inventory/catalog-domain/Catalog.memory/CatalogMemoryRef"`
  (`packages/catalog/domain/src/Catalog.memory.ts:121-122`).

Counted with `rg -o --glob '!node_modules' --glob '!**/dist/**' -g '*.ts' -g '*.tsx' 'identifier: "[^"]*"' packages
apps`, grouped by root. Context and middleware keys written as a string literal: 88 (65 rooted, 23 bare, the bare ones
all fixtures in `packages/tooling/tool/cli/test`); keyed by a composer template (`$I\`Name\``): 41. Counted with
`rg -U -o ... '(Context\.(Service|Reference)|Middleware\.Service)<[^(]*?\(\)?\(\s*["\`][^"\`]*["\`]'`. That regex misses
a declaration whose type argument itself contains `()`, so these two numbers are lower bounds.

The decision `2026-12-03-identity-ts-is-the-generators-and-no-law-requires-it.md` says `packages/catalog/domain` "takes
its composer from `@beep/identity/packages` directly". The current checkout does not bear that out: the package takes
no composer at all.

Hand-written bare identifiers already collide: `identifier: "RowPart"` is declared in
`packages/catalog/domain/src/Review/values/RowPart.value.ts:14` and `packages/catalog/contract/src/values/RowPosition.value.ts:19`;
`"RowOutcome"` in `packages/catalog/contract/src/Import/values/RowOutcome.value.ts:91` and
`packages/catalog/contract/src/Import/values/ReviewOutcome.value.ts:16`. Found with
`rg -o --no-filename ... --glob '!**/test/**' 'identifier: "[^"]*"' packages apps | sort | uniq -d`.

### How often the composer is called

`rg -o --glob '!node_modules' '\$[A-Z][A-Za-z]*Id\.[a-zA-Z]+\(' packages apps` (outside the identity package): 458
`.create(`, 18 `.compose(`, 14 `.annoteSchema(`, 3 `.make(`. On the per-module `$I`: 1270 `$I.annoteSchema`, 172
`` $I` `` templates, 92 `$I.annote`, 65 `$I.annoteError`, 17 `$I.annoteKey`, 12 `$I.compose`, 6 `$I.make`.

Identity-minting call sites (`$I` template or `$I.annote*`/`$I.make`), `src` and `test`, per package:

| `@beep/inventory/...` packages | src | test | `@beep/...` packages | src | test |
| --- | --- | --- | --- | --- | --- |
| access/contract | 22 | 4 | drivers/better-auth | 29 | 1 |
| access/domain | 28 | 1 | drivers/d1 | 8 | 10 |
| access/host | 22 | 8 | drivers/openrouter | 25 | 4 |
| access/web | 37 | 1 | modeling/csv | 78 | 1 |
| ui-system/form | 17 | 17 | modeling/vocabulary | 75 | 3 |
| kernel | 41 | 0 | modeling/xlsx | 86 | 2 |
| ontology | 88 | 13 | primitive/observability | 7 | 1 |
| review | 113 | 5 | infra | 58 | 0 |
| usage/contract | 9 | 0 | tooling/tool/cli (`@beep/repo-cli`) | 711 | 11 |

Command, per package directory `$d`: `rg -o --glob '!node_modules'
'\$I(\.(annoteSchema|annote|annoteError|annoteKey|annoteClass|annoteHttp|make)\(|\`)' $d/src | wc -l`.

### Twenty-one identifiers, computed

Read at runtime with `bun -e` from the repository root, one import per row (`S.resolveAnnotations(X)` for a schema,
`X.key` for a Context service):

```ts
import * as S from "effect/Schema"
import { NotSignedIn } from "./packages/kernel/src/AccessError.errors.ts"
const a = S.resolveAnnotations(NotSignedIn)
console.log(a?.identifier, a?.iri, a?.curie, a?.title, String(a?.schemaId))
```

| Declaration | Kind | Identifier (key) | IRI / CURIE |
| --- | --- | --- | --- |
| `packages/kernel/src/AccessError.errors.ts` `NotSignedIn` | error | `@beep/inventory/kernel/AccessError/NotSignedIn` | none |
| same file, `Forbidden` | error | `@beep/inventory/kernel/AccessError/Forbidden` | none |
| `packages/kernel/src/SessionLookup.port.ts` `SessionLookup` | service | `@beep/inventory/kernel/SessionLookup/SessionLookup` | none |
| `packages/kernel/src/Actor.context.ts` `CurrentActor` | service | `@beep/inventory/kernel/Actor/CurrentActor` | none |
| `packages/access/web/src/Access.runtime.ts` `AccessClient` | service | `@beep/inventory/access/web/Access/AccessClient` | none |
| `packages/access/web/src/Session/Session.runtime.ts` `SessionUnreadable` | error | `@beep/inventory/access/web/Session/SessionUnreadable` | none |
| `packages/access/contract/src/Session/SessionState.read.ts` `SignedOut` | schema | `@beep/inventory/access/contract/Session/SessionState/SignedOut` | none |
| `packages/access/domain/src/internal/memory.ts` `MemoryAccount` | schema | `@beep/inventory/access/domain/internal/memory/MemoryAccount` | none |
| `packages/review/src/SavedProgress/values/SavedProgress.value.ts` `SavedProgress` | schema | `@beep/inventory/review/SavedProgress/SavedProgress` | none |
| `packages/foundation/ui-system/form/src/values/NoBoxIssues.value.ts` `NoBoxIssues` | schema | `@beep/inventory/form/Form/NoBoxIssues` | none |
| `packages/ontology/src/Write.rules.ts` `WriteRefused` | error | `@beep/inventory/ontology/Write/WriteRefused` | none |
| `packages/usage/contract/src/Allowance/ModelAllowance.port.ts` `ModelAllowanceGateway` | service | `@beep/inventory/usage/contract/Allowance/ModelAllowance/ModelAllowanceGateway` | none |
| `packages/drivers/d1/src/D1.errors.ts` `D1Error` | error | `@beep/d1/D1Error/D1Error` | `https://beep-effect.com/ns/d1/D1Error/D1Error`, `beep:d1/D1Error/D1Error` |
| `packages/drivers/openrouter/src/OpenRouter.service.ts` `OpenRouter` | service | `@beep/openrouter/OpenRouter/OpenRouter` | (a key has none) |
| `packages/drivers/better-auth/src/BetterAuthClient.schema.ts` `Credentials` | schema | `@beep/better-auth/BetterAuthClient/Credentials` | `.../ns/better-auth/BetterAuthClient/Credentials` |
| `packages/foundation/modeling/csv/src/CsvDiagnostic.schema.ts` `UnterminatedQuote` | schema | `@beep/csv/CsvDiagnostic/UnterminatedQuote` | `.../ns/csv/CsvDiagnostic/UnterminatedQuote` |
| `packages/foundation/modeling/xlsx/src/XlsxWorkbook.schema.ts` `XlsxRow` | schema | `@beep/xlsx/XlsxWorkbook/XlsxRow` | `.../ns/xlsx/XlsxWorkbook/XlsxRow` |
| `packages/foundation/modeling/vocabulary/src/Rules.rules.ts` `Finding` | schema | `@beep/vocabulary/Rules/Finding` | `.../ns/vocabulary/Rules/Finding` |
| `packages/infra/src/StagePlan.rules.ts` `UnknownStage` | error | `@beep/infra/StagePlan/UnknownStage` | `.../ns/infra/StagePlan/UnknownStage` |
| `packages/client/src/Model.schema.ts` `Sent` | schema, by hand | `@inventory/client/Model/Sent` | none |
| `packages/catalog/domain/src/values/LevelState.value.ts` `KeptLevel` | schema, by hand | `KeptLevel` | none |

Every composed annotation also carries `schemaId: Symbol.for(identifier)` and `title` = the last segment
(`Id.ts:1720-1734`). An error's `name` is its identifier: `new NotSignedIn(...).name` prints
`@beep/inventory/kernel/AccessError/NotSignedIn` while its `_tag` is `NotSignedIn`.

## 2. Persistence: nothing stored is an identity string

### D1

`rg -n '@beep|@inventory|beep-effect\.com|Symbol\.for' apps/inventory/migrations` matches one line, a comment
(`apps/inventory/migrations/0001_init.sql:84`). The 14 migrations create 31 tables. The values that look like names are
literals unrelated to the composer:

- `projectionMarker.projection` holds `"ItemRows"`, `"ImportBatches"` and `"DraftRows"`
  (`packages/catalog/host/src/ItemRowStore.adapter.ts:43`, `ImportBatchStore.adapter.ts:60`,
  `DraftStore.adapter.ts:110`).
- `projectionMarker.stream` holds a stream such as `Import/0190a5c2-...`, from the domain block name `"Import"`; a batch
  line id is `nameUuidOf("ImportBatches:<stream>:<seq>")`
  (`packages/catalog/domain/src/Draft/ImportBatches.rules.ts:245-246`).
- JSON columns (`payload`, `headJson`, `rowsJson`, `decisionJson`, `choicesJson`, `movesJson`, `takenBackJson`,
  `draftUploadJson`) hold values encoded by their Schemas. Effect's JSON encoding writes fields and the literal `_tag`,
  never `identifier` or `schemaId`. `_tag` comes from the second argument of `S.TaggedError(identifier)(tag, ...)`
  (e.g. `"NotSignedIn"`, `packages/kernel/src/AccessError.errors.ts:57-58`) or `Domain.Event(tag, ...)`, which passes
  `tag` to `Schema.TaggedClass` (`node_modules/@alchemy.run/domain/src/Event.ts:84-89`).
- Model and block names are literals: `Domain.Model("Catalog", ...)` (`packages/catalog/domain/src/Catalog.model.ts:96-97`),
  `Domain.Model("Usage", ...)` (`packages/usage/domain/src/Usage.model.ts:19-20`).

No D1 query, migration or adapter reads an identifier. `rg -n --glob '!node_modules' --glob '!**/test/**'
'\bschemaId\b|\.identifier\b|resolveIdentifier|Symbol\.for\(|IdentityRegistry' packages apps` (outside the identity
package) prints nothing.

### Browser storage

Every key is a literal or built from ids, never from an identifier:

| Store | Key | Where |
| --- | --- | --- |
| localStorage | `progress:v1:<org>:<member>:<screen>` | `packages/review/src/SavedProgress/SavedProgress.rules.ts:39-40` |
| localStorage | the same, with `screen` = `import:<id>:takenBack` or `notices:<tab>` | `packages/catalog/web/src/Draft.atoms.ts:426-427`, `packages/catalog/web/src/Notices/Notices.rules.ts:26-27` |
| localStorage | `review-density` | `packages/review/src/Grid/Density.atoms.ts:19` |
| localStorage | `theme` | `packages/foundation/ui-system/ui/src/Theme.atoms.ts:26` |
| local/sessionStorage | `signed-in`, `signed-out-here`, `session-ended` | `packages/access/web/src/Session/Session.browser.ts:39,40,95` |
| IndexedDB | database `saved-progress`, store `files` | `packages/review/src/SavedProgress/SavedFile.browser.ts:23-24` |

`Atom.kvs` uses the given key verbatim (`node_modules/effect/src/reactivity/Atom.ts:2849,2855`). The stored text is the
encoded value: the pinned example in `packages/review/test/SavedProgress/StoredKeys.test.ts` reads
`{"version":1,"step":"upload","file":null,...}` with no identifier in it.

`StoredKeys.test.ts` nevertheless pins about 80 identifiers byte for byte (lines 217-318), under the comment "The
schemas' names as each was made before any moved: a moved file keeps the identity it had." Its own header gives the
risk as "a move that changes a key orphans what the person kept, and a change to the stored text makes it read as none".
Neither the keys nor the stored text contain an identifier, so these assertions guard a policy, not a storage
dependency. Nothing found in the code makes saved progress unreadable when an identifier changes.

### Durable objects, workflows, event stores

`apps/inventory/wrangler.jsonc` binds only D1 (line 12). `apps/model` runs the domain library on Durable Objects
(`apps/model/src/ModelWorker.main.ts:14-26`), keyed by the domain's block names and tags. The domain library reads no
schema identifier: `rg -n '\.identifier\b|resolveIdentifier|schemaId' node_modules/@alchemy.run/domain/src` matches
only `Http.ts:428`, which is an `HttpApi`'s own name. Its `Annotations` interface holds `description` and
`httpApiCacheControl` (`node_modules/@alchemy.run/domain/src/Annotations.ts`). For an `Event` or a `Rejection` the
annotations become the Schema's annotations too (`Event.ts:60-61`), so an identity annotation there names the schema
in JSON Schema and OpenAPI but does not change what is stored.

## 3. Wire

### Paths, RPC names, `_tag`

The 35 HTTP endpoints are named with string literals (`rg -c 'HttpApiEndpoint\.(get|post|put|patch|delete)\("'`), and
no `HttpApiGroup.make`, `HttpApiEndpoint.*`, `Rpc.make` or `Domain.*` call takes a composer value as its name
(`rg -n '(HttpApiGroup\.make|...|Domain\.(Command|Event|...))\(\s*(\$|\`\$\{)' packages apps` prints nothing). Error
payloads carry the literal `_tag`. A deployed browser and server agree on paths, tags and field names, none of which
come from the composer.

### OpenAPI component names

Effect names a component schema by its identifier, sanitized with `s.replace(/[^a-zA-Z0-9._-]/gu, "_")`
(`node_modules/effect/src/JsonSchema.ts:811`). Generated for access and catalog together
(`OpenApi.fromApi(HttpApi.make("all").add(IdentityApi).add(PeopleApi).add(ImportsApi).add(ItemsApi).add(AssistantApi))`
under `bun -e`), the raw document has 154 components, 33 of them named by a full identity path, for example:

```text
_beep_inventory_kernel_AccessError_NotSignedInEncoded
_beep_inventory_kernel_Role_Role
_beep_inventory_access_contract_People_Person_Person_1
```

The app's document is then renamed by `apps/inventory/src/api/v1/Document.rules.ts:168`:

```ts
const plain = O.match(nameGroup(unsuffixed, /^_beep_(?:[A-Za-z0-9]+_)+([A-Za-z0-9]+)$/), {
```

which keeps the last segment (`Forbidden`). `apps/inventory/test/server/Security.test.ts:309` asserts the served
document has no component matching `/_\d+$|^_beep_/`. The document is served in production at
`${apiPrefix}/openapi.json` (`apps/inventory/src/api/v1/Api.contract.ts:16`). The served names therefore depend on the
`@beep` prefix and on segments with no hyphen; they do not depend on the middle segments.

### 400 problem messages

The API answers a request that fails its Schema with a problem document listing each issue's `message`
(`HttpApiMiddleware.ProblemDetails`, `node_modules/effect/src/http-api/HttpApiMiddleware.ts:567-569`; installed at
`apps/inventory/src/api/v1/Api.contract.ts:178`). Effect's message names the schema by its identifier:

```text
Role => Expected @beep/inventory/kernel/Role/Role
Sentence => Expected @beep/inventory/kernel/Text/Sentence
```

(`S.decodeUnknownSync(Role)("boss")` under `bun -e`.) So the identity string is in a 400 body's text. No test found
asserts a 400 body with an `@beep/inventory` identifier (`rg 'Expected @beep|Expected @inventory'` finds only
`packages/foundation/primitive/observability/test/Keys.test.ts:72` and `packages/client/test/StatusMayPass.test.ts:44`,
both decoding tests).

### JSON Schema sent elsewhere

`S.toJsonSchemaDocument` keys `definitions` by identifier; tests read them so
(`packages/review/test/Draft/ReviewDecision.property.test.ts:245`,
`packages/drivers/openrouter/test/OpenRouterSchemas.property.test.ts:150,163`). The model call asks for structured
output with `strictJsonSchema: true` (`packages/drivers/openrouter/src/OpenRouter.service.ts:108`), so any named schema
in an answer schema reaches the provider as a definition name. Which answer schemas contain composer-named schemas was
not traced.

## 4. Telemetry

- Span names: 1093 `Effect.fn("...")` calls name their span with a literal; none uses a composer value
  (`rg -n -U '(Effect\.fn(Untraced)?|withSpan|annotateLogs|annotateCurrentSpan|Metric\.(counter|...))\(\s*(\$|...)'`
  prints nothing).
- Metric names are literals (`app_refusals`, `http_requests`, `gen_ai_calls`, `import_rows`, ...).
- `error.type` on a span and on the `app_refusals` metric is the **last segment** of the error's name:
  `packages/foundation/primitive/observability/src/Span.rules.ts:153-169` and `Logging.ts:159-160,218`.
- `error.type` as a **log annotation** is the **whole name**: `Effect.annotateLogs({ ..., "error.type": error.name })`
  (`packages/foundation/primitive/observability/src/Logging.ts:216`). `apps/inventory/test/server/RefusalLines.test.ts:74`
  asserts `'"error.type":"@beep/inventory/kernel/AccessError/Forbidden"'`, and `docs/qa/QA.md:816,820` records two such
  lines from a QA run.
- No dashboard is checked in: `apps/inventory/telemetry/` holds only `compose.yaml`, which has no `error.type` or `@beep`
  (`rg -n -i 'error.type|@beep' apps/inventory/telemetry/compose.yaml`).

## 5. Generated and locked artefacts

| Artefact | Embeds composer output? | Evidence |
| --- | --- | --- |
| `packages/ontology/generated/inventory.owl.ttl`, `inventory.skos.ttl` | no; IRIs are `https://example.org/inventory-import...` (23 hits) plus W3C and gist | `rg -o 'https?://...' packages/ontology/generated`; base set at `packages/kernel/src/Terms.vocab.ts:29` |
| `packages/ontology/enrolment.json` | no; file and export pairs | file head |
| `packages/ontology/robot.lock.json` | no; ROBOT jar hash | file |
| `packages/ontology/RELEASES.md`, `fixtures/`, `exceptions/`, `ledgers/` | no | `rg -l '@beep/inventory\|@beep/\|beep-effect.com/ns' ...` prints nothing |
| `packages/catalog/domain/test/Catalog.lock.json`, `packages/usage/domain/test/Usage.lock.json` (prover locks) | no; keyed by block and rule names | `rg -c '@beep\|@inventory\|identifier'` gives 0 for both |
| 67 `ledgers/*.json` files | no | `rg -l '@beep/inventory\|@beep/[a-z-]+/[A-Z]\|beep-effect.com/ns'` over them prints nothing |
| `packages/foundation/modeling/identity/src/internal/generated/Registry.data.ts` | yes; 136 hits of `${IdentityAuthority}...` vocab namespaces and `@beep/...` | read only by `IdentityRegistry.ts:18` and, as a type, `Id.ts:51` |
| `packages/foundation/modeling/identity/test/shape-stable.test.ts` | yes; pins `$I: "@beep"`, `$IdentityId: "@beep/identity"`, ... (lines 142-146) | vendored test |
| `packages/foundation/modeling/identity/vendor.json` | hashes of every identity file | any edit fails `bun run beep vendor check` |
| `packages/foundation/modeling/schema/vendor.json`, `.../utils/vendor.json` | hashes of files that import `@beep/identity/packages`, `/Root`, `/Defect` | 5 and 8 importing files |
| Docs and packets | prose only: `docs/qa/QA.md:816,820`, `Document.rules.ts:122`, `goals/kernel-drivers/PLAN.md:36`, 10 more `.md` files under `goals/` and `explorations/` | `rg -l '@beep/inventory/' -g '*.md'` |

The create-package generator writes the root: `identifierRootOf` gives `@beep/inventory/${context}/${layer}` and
`@beep/inventory/${name}` for ui-system (`packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.rules.ts:359-365`),
pinned by `packages/tooling/tool/cli/test/CreatePackage.test.ts:76,84,130,366`.

## 6. Tests that assert a literal identifier

Counted as test lines holding a composer-shaped literal (`@beep/inventory/`, `@beep/<package>/<Upper>`,
`beep-effect.com/ns`, `"beep:`), with import, mock and comment lines removed:

```sh
rg -n --glob '!node_modules' -g '**/test/**' -e '@beep/inventory/' \
  -e '@beep/(csv|xlsx|d1|better-auth|openrouter|browser|vocabulary|observability|infra|repo-cli|schema|utils)/[A-Za-z]' \
  -e 'beep-effect\.com/ns' -e '"beep:' packages apps | grep -v 'from "@beep\|import("@beep\|vi\.mock\|:\s*\*\|:\s*//'
```

| Package | Lines | What they pin |
| --- | --- | --- |
| identity (vendored) | 70 | `IriBinding.test.ts` 42, `Identity.test.ts` 39 (broader count), `shape-stable`, `PnLocal`, `OntologyEntrypoints`, `AnnoteError`, `SchemaStatics` |
| review | 18 | `StoredKeys.test.ts:217-318` (about 80 names through loops), `ReviewDecision.property.test.ts:245` |
| access/web | 17 | `Session/Schemas.property.test.ts:43-62`, 16 schema identifiers and `AccessClient.key` |
| tooling/tool/cli | 12 | 4 create-package roots; the rest are hand-written `@beep/repo-cli/test/...` fixture keys and specifiers |
| observability | 4 | `Span.test.ts:206,211` (input fixtures; they assert the short name `Forbidden`), `Keys.test.ts:72`, `Identity.test.ts:14` |
| drivers/openrouter | 2 | JSON Schema `definitions` keys |
| vocabulary | 1 | `Vocabulary.test.ts:171` |
| browser | 1 | `Identity.test.ts:14` |
| apps/inventory | 1 | `RefusalLines.test.ts:74` |
| access/host | 1 | `AuthSettings.property.test.ts:128`, built from the composer, so it follows any change |

`packages/client/test/Model.property.test.ts:42-45` pins four hand-written `@inventory/client/...` identifiers; they
are not composer output.

## 7. Runtime identity semantics

- **Context keys.** Effect looks a service up by its key string (`node_modules/effect/src/Context.ts:1418,1488,1611`).
  Two services with one key are one service. Composer keys cannot collide across packages while each package has its
  own root; hand-written keys can.
- **Class schemas.** Effect brands a class instance with `~effect/Schema/Class/${identifier}` and accepts any value
  carrying it (`node_modules/effect/src/Schema.ts:17449-17468`). Two classes with one identifier accept each other's
  instances. This makes identifier uniqueness matter; the bare catalog duplicates in section 1 are the live risk.
- **`schemaId` symbol.** `Symbol.for(identifier)` is set on every composed annotation; no code outside the identity
  package reads `schemaId`, `iri`, `curie` or `title` (`rg ... '(Annotations|annotations|resolveAnnotations\([^)]*\))\??\.(iri|curie|schemaId|identifier|title)\b'`
  finds only test reads of `identifier`). No runtime code calls `S.resolveAnnotations` outside a comment
  (`packages/foundation/modeling/vocabulary/src/Pointer.ts:737`).
- **`IdentityRegistry`.** 374 lines; `rg -l 'IdentityRegistry' packages apps docs` lists only the identity package's own
  files, its `vendor.json` and `package.json`. No consumer.
- **`slug`.** No consumer of a composer's `slug`; the `slug` reads in `SignIn.form.test.ts` and `Scratch.task.ts` are
  other fields.
- **Error names.** `error.name` is the identifier; the short name (last segment) is what spans, the metric and the
  OpenAPI rename read.

## 8. The IRI authority and its consumers

`IdentityAuthority = "https://beep-effect.com/ns/"` (`packages/foundation/modeling/identity/src/Authority.ts:39`) roots
the IRIs of the 9 `@beep/*` composer packages, the tooling CLI and the vocab namespaces in `Registry.data.ts`.
Consumers outside the identity package: none.
`rg -n 'beep-effect\.com/ns|IdentityAuthority|RegistryVocab' packages apps --glob '!packages/foundation/modeling/identity/**'`
finds nothing (the `beep-effect.com` hits elsewhere are the production host name, `packages/infra/src/Stage.schema.ts:400-401`).
The repository's own ontology uses `https://example.org/inventory-import` (`packages/kernel/src/Terms.vocab.ts:29`) and
the identity package only as the type `Curie`/`VocabShape` from `@beep/identity/Vocab` (8 imports: `packages/kernel/src/Terms.rules.ts:11`,
`packages/foundation/modeling/vocabulary/src/Pointer.ts:27`, `Rdf.vocab.ts:11`, and tests). Subpath imports of
`@beep/identity` outside the package: 187 `/packages`, 10 `/Id`, 8 `/Defect`, 8 `/Vocab`, 2 `/Root`, 1 `/internal`.

## What this means for the redesign

### Blast radius of three changes

| | (A) every string byte for byte | (B) root follows the npm name (`@inventory/access-web/Foo`) | (C) segment shape changes too |
| --- | --- | --- | --- |
| Stored data (D1, browser, DO) | none | none found | none found |
| Migration or alias for storage | no | no | no |
| Wire paths, RPC names, `_tag` | none | none | none |
| OpenAPI served names | none | 33 raw components become `_inventory_kernel_...` and `_inventory_access-contract_...`; the rename regex (`Document.rules.ts:168`) no longer matches (prefix, and `-` is outside `[A-Za-z0-9]`), so they would be served under full paths unless the regex changes | as B; if the last segment changes, the served short names change too, which a generated client would see |
| 400 problem text | none | `Expected @beep/inventory/...` reads `Expected @inventory/...` | changes |
| Telemetry | none | refusal log annotation `error.type` value changes; span and metric `error.type` unchanged | as B; span and metric values change only if the last segment changes |
| IRIs / CURIEs | none | none for `@inventory/*` (they have none); `@beep/*` unchanged | change for every `@beep/*` schema; no consumer |
| Generated ontology, prover locks, ledgers | none | none | none |
| Vendor locks | redesign of the package itself breaks `identity/vendor.json` whatever the format | same | same, plus `schema` and `utils` hashes if their composers move |
| Tests to update | none | about 40 lines: `StoredKeys.test.ts` (18), `Schemas.property.test.ts` (17), `RefusalLines.test.ts:74`, `CreatePackage.test.ts` (4), `Security.test.ts:309` guard, `ReviewDecision.property.test.ts:245` | B plus the `@beep/*` ones (`OpenRouterSchemas`, `Vocabulary`, `Keys`, browser and observability smoke tests) and the identity package's own 70 |
| Generator | none | `identifierRootOf` (`CreatePackage.rules.ts:359-365`) | same |

### Options

1. **Treat the format as free to change.** The claim that stored data is built from identity strings has no code path
   behind it. The decision text could be corrected when the redesign lands, and `StoredKeys.test.ts`'s identifier block
   either kept as a deliberate policy or dropped.
2. **Choose B and make the OpenAPI rename root-agnostic.** Strip any leading `_<scope>_<package>_` path in
   `Document.rules.ts` instead of `_beep_`, and widen `Security.test.ts:309` to refuse any full-path name. Then the
   served document does not move with the prefix. B also makes composer output match the hand-written
   `@inventory/client/...` and `@inventory/catalog-domain/...` strings already in the tree.
3. **Keep the last segment as the declaration's own name** under any C. Three consumers read only that segment
   (span and metric `error.type`, OpenAPI rename), so a C that preserves it changes nothing a dashboard or a generated
   client sees.
4. **Decide the IRI authority separately from the string format.** No code reads `iri` or `curie`; the ontology already
   has its own base. Options: drop IRI and CURIE from the composer, keep them under `beep-effect.com/ns/`, or root them
   at a repository authority. Any of the three is free today.
5. **Enforcement matters more for uniqueness than for storage.** The two live risks found are bare hand-written
   identifiers that collide (`RowPart`, `RowOutcome`) and hand-written Context keys in four shapes. Both affect runtime
   semantics (class instance checks, service lookup) and OpenAPI naming, not stored data.
6. **The log annotation is the one telemetry value with the full string.** Either accept that it changes once, or log
   the short name there as the metric does (`Logging.ts:216` against `:218`).

## What was not checked

- Whether the browser shows a 400 problem's `message` to the person (`sayError`), which would put the identifier on
  screen.
- Which answer schemas sent to the model provider contain composer-named schemas, and so which definition names the
  provider sees.
- Whether an `S.Defect` encoding of a wrapped error carries its `name` into a stored value or a response
  (`apps/inventory/src/server/Security.rules.ts:95`, `packages/ontology/src/Reason.service.ts:388`).
- External telemetry backends (Workers Logs saved queries, any hosted dashboard) that might filter on `error.type`; only
  the checked-in `compose.yaml` was read.
- A full runtime census of every identifier for collisions: only literal duplicates were found statically; composed
  identifiers were sampled (21), not enumerated.
- The served `apps/inventory` document was not generated; the access and catalog contracts were, as a stand-in.
