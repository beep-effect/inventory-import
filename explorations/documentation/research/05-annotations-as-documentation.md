---
type: Research
title: "Annotations as documentation: what a schema or a block carries, who reads it, and one source of truth"
description: "Every documentation annotation an Effect 4 schema and an @alchemy.run/domain block can carry, what reads each one at run time and how to read them back at build time; how this repository annotates today and what the identity exploration has decided; how often a JSDoc summary and an annotation say the same thing; four ways to keep one source, with a recommendation."
from: explorations/documentation
---

# Annotations as documentation

Lane 05 of the documentation exploration. The question: which documentation can live on a value (a schema's
annotations, a model block's annotations) instead of in a comment, who reads it there, and how to avoid writing the
same sentence twice.

Sources and versions:

- Effect: the reference checkout `/home/elpresidank/YeeBois/references/effect/effect/packages/effect/src`, commit
  `07c9262e73` (2026-12-03), `package.json` version `4.2.0`, the same version the repository installs. Paths below
  that start with `Schema.ts`, `SchemaAST.ts`, `internal/`, `http-api/`, `ai/`, `cli/` are relative to that `src/`.
- `@alchemy.run/domain` and `alchemy`: the worktree has no `node_modules`, so the primary clone's
  `/home/elpresidank/YeeBois/opportunities/inventory-import/node_modules` was read, read-only. Both report
  `2.0.0-beta.88`; the worktree's `bun.lock` pins `vendor/alchemy/alchemy.run-domain-3b8fa1b.tgz`. Paths below that
  start with a capitalised library file (`Annotations.ts`, `Cli.ts`) are relative to
  `node_modules/@alchemy.run/domain/src`.
- This repository: the worktree `.claude/worktrees/documentation` at `79d29c24` (behind `origin/main` by 9 commits
  when written; 33 at the check, `git rev-list --count HEAD..origin/main`).
- The identity exploration is **not in this worktree or on `origin`**: it is committed only on the local branch
  `identity/exploration` (`89cd2ccb` when written, `56737896` at the check, with no change under
  `explorations/identity` between them: `git diff --stat 89cd2ccb 56737896 -- explorations/identity` is empty; 21
  tracked files under `explorations/identity`, `git -C <primary clone> ls-files explorations/identity | wc -l`). It
  was read from the primary clone's working tree, read-only.

## Findings in short

1. Effect 4 has **ten documentation keys** on a schema (`title`, `description`, `documentation`, `expected`,
   `examples`, `default`, `identifier`, `message`, `messageMissingKey`, `messageUnexpectedKey`), declared at
   `Schema.ts:18801-18876` and `Schema.ts:19023-19034`. One of them, **`documentation`, has no reader anywhere in
   Effect** (`rg 'documentation\??:|\.documentation\b|"documentation"' src`: 1 line, the declaration at
   `Schema.ts:18804`).
2. **`description` is the one key every documentation consumer reads**, the error text aside (the issue formatter
   reads `message`, `expected` and `identifier`, never `description`: `rg -n description SchemaIssue.ts` has 0 hits):
   JSON Schema (`internal/schema/toJsonSchemaDocument.ts:31`),
   OpenAPI response descriptions (`http-api/OpenApi.ts:999-1000`), AI tool descriptions (`ai/Tool.ts:1993-1998`), MCP
   argument descriptions (`ai/McpServer.ts:4466`), and alchemy's OpenAPI, CLI help and agent tools
   (`ReadRpcs.ts:248-252`, `Cli.ts:159-163`, `Mention.ts:57`). Effect's own CLI (`cli/`) and `Config` read **no**
   schema annotation (0 hits for `resolveDescription|SchemaAST.resolve|annotations?.` in each).
3. `examples` and `default` reach JSON Schema and OpenAPI only (`toJsonSchemaDocument.ts:46-49`); the arbitrary
   generator does not read them (`internal/arbitrary/schema.ts`: 0 hits).
4. Reading annotations back at build time is public API: `SchemaAST.resolve`, `resolveAt`, `resolveDescription`,
   `resolveTitle`, `resolveIdentifier` (`SchemaAST.ts:5250-5307`), `Schema.resolveAnnotations` and
   `resolveAnnotationsKey` (`Schema.ts:18684`, `Schema.ts:18698`), the AST node guards (`SchemaAST.ts:112`, `:385`,
   `:394`), and `SchemaRepresentation.toRepresentation(s)` (`SchemaRepresentation.ts:2637`, `:2659`), a serialisable
   document whose nodes keep their annotations (`SchemaRepresentation.ts:219`).
5. `@alchemy.run/domain` says in its own header that annotations are "Data a declaration carries for what is built on
   top of a model: tool lists, CLI help, API docs, diagrams, code generators" (`Annotations.ts:1-3`). It types two keys,
   `description` and `httpApiCacheControl` (`Annotations.ts:27-53`), and invites augmentation. A model is walkable at
   run time through its statics (`Model.ts:672-713`: `annotations`, `modelName`, `aggregates`, `views`, `queries`, ...).
   It ships **no catalogue or documentation projection** of a model beyond OpenAPI, CLI and agent tools; its own
   `Model.make` doc shows the walk as the intended way to build one (`Model.ts:608-619`: "A model lists its
   declarations, so tooling can walk them and read each one's annotations", with a one-line glossary from
   `Bank.commands`).
6. Stories (`Story.make`, `Story.ts:2285`) take no name or description; a story's only label is the test's name.
7. In this repository's `src`, line counts by `rg -c`: `.annotate(` 1,024, `annotateKey(` 3,713, composer calls
   (`annote`, `annoteSchema`, `annoteError`) 1,369, `description:` 6,332, `identifier:` 435, `title:` 173,
   `examples:` 106, `default:` 50, `message:`/`expected:` 706, `documentation:` **0**.
8. The app already publishes a reference generated from annotations: an OpenAPI document with a Scalar page in
   development (`apps/inventory/src/server/App.layer.ts:80-82`), plus 78 hand-written `OpenApi.Description`,
   `Summary` and `Title` lines in three contracts.
9. The identity exploration has decided: a description is required **by the type** wherever the composer names a
   schema, an error or a block; an `S.Class` or `S.TaggedError` record stays plain and **the identity law** holds its
   description; the composer adds **no title**; the law reads `src` only. A documentation packet must not reopen any
   of these.
10. **Duplicates, counted:** of 2,378 schema-like exported declarations, 1,079 carry both a JSDoc summary and a
    description in their own composer call. 246 of those say the same first sentence (57 identical, 36 the same
    first sentence, 153 one containing the other), 148 more share at least half their words, and the 685 that the
    word test calls different are, in every sample read, the same idea worded twice.
11. Neither Effect's docgen nor beep-effect's extension reads a runtime annotation: docgen parses JSDoc with
    `doctrine` (`packages/tools/docgen/src/Parser.ts:64`); Effect's `packages/tools/ai-docgen/src` and beep-effect's
    two docgen folders (`packages/tooling/tool/docgen/`, `packages/tooling/tool/cli/src/commands/Docgen/`) have 0
    hits for `resolveDescription|SchemaAST|.annotations`.
12. Recommendation: option 4 with a generated hover. For schemas and model blocks the annotation `description` is
    the only hand-written summary, and a fixer writes it as the JSDoc's first line (a check refuses drift); functions,
    types and services keep JSDoc as their source; the reference generator imports the modules and reads the runtime
    model.

## Part A. Effect 4 schema annotations that are documentation

### The keys

`Schema.Annotations` is a namespace (`Schema.ts:18736`); its base is an open record, `readonly [x: string]: unknown`
(`Schema.ts:18779-18781`), so any key is accepted and declaration merging adds a type for a custom one
(`Schema.ts:18753-18757`). The layers, each extending the one before:

| Interface | Line | Documentation keys it adds | Type |
| --- | --- | --- | --- |
| `Augment` | `Schema.ts:18789` | `expected` 18801, `title` 18802, `description` 18803, `documentation` 18804, `format` 18807 (plus `readOnly`, `writeOnly`, `content*`) | `string` (`boolean` for read/write) |
| `Documentation<T>` | `Schema.ts:18818` | `default` 18819, `examples` 18820 | `T`, `ReadonlyArray<T>`: typed against the schema's own type |
| `Key<T>` | `Schema.ts:18830` | `messageMissingKey` 18834 | `string` |
| `Bottom<T, TP>` | `Schema.ts:18845` | `message` 18857, `messageUnexpectedKey` 18861, `identifier` 18876 | `string` |
| `Declaration<T, TP>` | `Schema.ts:18915` | none for documentation (`toArbitrary` 18975, `toFormatter` 18977 are behaviour) | |
| `Filter` | `Schema.ts:18993` | `message` 19023, `identifier` 19034 | `string` |

`examples` and `default` are the only documentation keys checked against the schema's type, so an example that is not
a value of the schema fails to compile. `Augment`'s own doc comment says these keys "map to common JSON Schema /
OpenAPI fields" (`Schema.ts:18783-18784`).

### Who reads each key

| Key | Reader | Where |
| --- | --- | --- |
| `title`, `description`, `format`, `content*`, `readOnly`, `writeOnly` | JSON Schema output, copied as is | `internal/schema/toJsonSchemaDocument.ts:31-39`; the key list `internal/schema/annotations.ts:28-39` |
| `default`, `examples` | JSON Schema, when the value is JSON | `toJsonSchemaDocument.ts:46-49` |
| `expected` | the issue formatter, "Expected <expected>" for a failed filter | `SchemaIssue.ts:1322-1340` |
| `expected` | JSON Schema `description`, only with `generateDescriptions: true` and no description | `toJsonSchemaDocument.ts:41-44`; option `Schema.ts:17943` |
| `message`, `messageMissingKey`, `messageUnexpectedKey` | the issue formatter replaces the whole message | `SchemaIssue.ts:1472-1474`; doc `Schema.ts:18846-18857` |
| `identifier` | the expected label in a failure, `$defs` names, OpenAPI component names, a structured-output name | `internal/schema/annotations.ts:42`, `:54`; `SchemaIssue.ts:1190`; `ai/LanguageModel.ts:2648-2652` |
| `description` (else `identifier`) | an OpenAPI response's description | `http-api/OpenApi.ts:638`, `:879`, `:999-1000` |
| `description` of a tool's parameters schema | the AI tool's description when the tool has none | `ai/Tool.ts:1993-1998` |
| `description` of each parameter field | an MCP prompt argument's description | `ai/McpServer.ts:4466` |
| any other key | JSON Schema, only through `includeAnnotationKey` | `toJsonSchemaDocument.ts:55-63`; option `Schema.ts:17986` |
| `documentation` | nothing | declared at `Schema.ts:18804`, no other line in `src` |

What reads **no** schema annotation, checked by `rg -n 'resolveDescription|resolveTitle|resolveIdentifier|SchemaAST\.resolve|annotations\?\.'`:

- **Effect's CLI** (`cli/`, the top-level module in this checkout; there is no `unstable/` folder). Help text comes
  from `Flag.withDescription` (`cli/Flag.ts:510`), `Command.withDescription` (`cli/Command.ts:1362`),
  `Command.withExamples` (`cli/Command.ts:1593`), and `annotate` with a `Context.Key` (`cli/Flag.ts:705`,
  `cli/Command.ts:1485`). A schema given to `Flag.withSchema` (`cli/Flag.ts:1333`) contributes no help.
- **`Config`**: `Config.schema(codec, path)` (`Config.ts:870`) reads no annotation; a failure is a `SchemaIssue`
  (`Config.ts:26`, `:885`), so `message`, `expected` and `identifier` reach the error text through the formatter.
- **The arbitrary generator** (`internal/arbitrary/schema.ts`): no `examples`, `default` or `description`.
- **`Formatter`** (`Formatter.ts:1-8`) formats values for logs; it is not about annotations. `toFormatter` is a
  behaviour annotation.

OpenAPI has a second annotation system beside the schema's: `OpenApi.Title`, `Description`, `Summary`, `Version`,
`Deprecated`, `ExternalDocs`, `Override`, `Exclude`, `Transform` (and `Identifier`, `License`, `Servers`, `Format`)
are `Context` keys put on an `HttpApi`, a group or an
endpoint (`http-api/OpenApi.ts:42-169`), never on a schema.

### Reading annotations back at build time

| API | Line | Gives |
| --- | --- | --- |
| `SchemaAST.resolve(ast)` | `SchemaAST.ts:5250` | the annotations of the node, or of its last check when it has checks |
| `SchemaAST.resolveAt<A>(key)` | `SchemaAST.ts:5265` | one key, same lookup |
| `SchemaAST.resolveIdentifier`, `resolveTitle`, `resolveDescription` | `SchemaAST.ts:5281`, `:5294`, `:5307` | the three named keys |
| `Schema.resolveAnnotations(schema)` | `Schema.ts:18684` | typed: `Annotations.Bottom<S["Type"], ...>` |
| `Schema.resolveAnnotationsKey(schema)` | `Schema.ts:18698` | the key-level annotations from `annotateKey`, kept on `ast.context` |
| `SchemaAST.isObjects`, `isUnion`, `isDeclaration`; `Objects.propertySignatures` | `SchemaAST.ts:385`, `:394`, `:112`, `:2850-2852` | the walk: fields of a struct, members of a union |
| `SchemaRepresentation.toRepresentation(ast)` / `toRepresentations` | `SchemaRepresentation.ts:2637`, `:2659` | a `Document` (`:593`) whose nodes carry `annotations` (`:219`) and whose shared references are named by `identifier` by default (`:2600-2609`) |
| `Schema.toJsonSchemaDocument` | `Schema.ts:18060` | the JSON Schema the OpenAPI document uses |

The resolve lookup has one trap a generator must respect: a schema with checks answers with the **last check's**
annotations (`Schema.ts:18675-18678`). In this repository the composer's annotation comes last in every pipe it was
seen in, so this matches the intent, but a generator should read through `resolve`, never `ast.annotations`.

## Part B. `@alchemy.run/domain` and `alchemy`

The identity exploration's research 03 (`explorations/identity/research/03-alchemy-domain-naming.md`, on the
`identity/exploration` branch) tabulated every block's signature against `2.0.0-beta.87`. Its table holds for the
installed `beta.88` on the points re-read here; it is not repeated. What matters for documentation:

- **Every block but Relation and RequestContext takes one record, `Annotations`, as its last argument**; Event and
  Rejection also take Effect's declaration annotations and pass the whole record to the schema (research 03, section
  1). The record has two typed keys (`Annotations.ts:27-53`): `description`, documented as "What the declaration is or
  does, for the people and agents who use it. An Api's MCP tools, CLI help and OpenAPI document show it"
  (`Annotations.ts:28-31`), and `httpApiCacheControl`. Its header's own example augments it with `examples`
  (`Annotations.ts:8-19`).
- **Who reads `description`:** `operationsOf` (`ReadRpcs.ts:243-265`) takes a command's annotation, falling back to
  its schema's (`ReadRpcs.ts:248-249`), and the annotation of a query, view, stream or aggregate (`ReadRpcs.ts:252`).
  That becomes the OpenAPI operation description (`Http.ts:330-336`), the CLI subcommand help (`Cli.ts:323-324`) and
  the agent tool description (`Mention.ts:57`, `:70`, `:128`). An Api's description becomes the OpenAPI document's
  and group's (`Http.ts:465-470`) and the CLI root help (`Cli.ts:541`). CLI flags take each input field's schema
  `description` (`Cli.ts:159-163`, `:202`), so field-level `annotateKey` descriptions reach the generated CLI.
- **Nobody in the library reads** the description of a Model, Policy, Saga, Projection, Decision, Compaction, Rewrite
  or ExternalSystem (research 03, section 3). It is still the only place a person-readable sentence about them lives.
- **Names are not labels**: aggregate, event, view, saga and model names are stored (research 03, section 2), so a
  documentation tool may read them but never rewrite them.
- **Introspection:** the library offers no catalogue, diagram or documentation projection. What exists is runtime
  structure: `Model` statics (`Model.ts:672` `annotations`, `:673` `modelName`, `:698` `aggregates`, `:707` `views`,
  `:713` `queries`, and `decisions`, `commands`, `streams`, `sagas`, `invariants`, `relations` between them),
  `Aggregate` statics (`Aggregate.ts:993-995`: `annotations`, `aggregateName`, `definition`), and `operationsOf`,
  which lists every call an Api serves with its description. Invariants are named by their record key only, with no
  description (`Aggregate.ts:169`).
- **Stories** (`Story.ts:2285`, the `story(...steps)` function at `Story.ts:1275`) carry no name or description;
  step summaries are generated (`StepReport.summary`, `Story.ts:38`).
- `EffectUI.ts` binds the domain to `effect/ui` (`EffectUI.ts:14`: `import { Command, Query, Subscription } from
  "effect/ui"`): the same `effect/ui` module family the reference site would be built with. Not read further.
- **`alchemy`** (infrastructure resources): no documentation annotations; `description` appears only on interactive
  prompts (`node_modules/alchemy/src/Interaction.ts:63`, `:95`).
- **This repository's patches** (there is no root `patches/` folder; `packages/patches/alchemy-domain/`, seven patch files; `alchemy-domain.patch`, 17 file
  diffs) touch the prover, the lock, Explore and `Query.ts`; none touches annotations or descriptions
  (`grep -n -i 'annotations\|description' packages/patches/alchemy-domain.patch`: 2 hits, both
  `representationOf(ast.annotations)` in the prover). The four `docs/upstream-*.md` notes are about the prover, the
  lock and the vendored packages' internals; none concerns documentation.

## Part C. This repository

### Annotation use per package

`rg -c <pattern> <package>/src`, summed by package. A line counts once per pattern. `description:` and `title:` also
match non-schema objects (CLI flag options, React props, alchemy blocks), so read them as upper bounds.

| Package | `.annotate(` | `annotateKey(` | composer `annote*(` | `description:` | `title:` | `identifier:` | `examples:` | `default:` | `message:`/`expected:` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| tooling/tool/cli | 131 | 1707 | 636 | 2394 | 32 | 0 | 1 | 11 | 304 |
| catalog/domain | 311 | 516 | 0 | 963 | 8 | 172 | 5 | 6 | 90 |
| catalog/contract | 242 | 239 | 0 | 503 | 10 | 149 | 80 | 0 | 21 |
| review | 3 | 228 | 117 | 360 | 13 | 5 | 4 | 2 | 4 |
| ontology | 1 | 142 | 75 | 234 | 3 | 3 | 0 | 0 | 11 |
| foundation/modeling/xlsx | 0 | 113 | 95 | 218 | 5 | 0 | 0 | 4 | 18 |
| catalog/web | 108 | 85 | 0 | 217 | 29 | 13 | 0 | 0 | 38 |
| foundation/modeling/csv | 0 | 105 | 78 | 187 | 0 | 0 | 0 | 4 | 8 |
| foundation/modeling/vocabulary | 1 | 104 | 75 | 180 | 1 | 0 | 0 | 0 | 7 |
| infra | 0 | 45 | 45 | 104 | 0 | 0 | 0 | 0 | 6 |
| catalog/host | 81 | 3 | 0 | 92 | 0 | 13 | 0 | 0 | 24 |
| foundation/modeling/identity | 6 | 32 | 48 | 90 | 29 | 43 | 0 | 0 | 28 |
| access/host | 0 | 46 | 21 | 72 | 2 | 2 | 0 | 1 | 12 |
| kernel | 0 | 53 | 28 | 72 | 0 | 2 | 6 | 0 | 4 |
| apps/inventory | 40 | 38 | 0 | 71 | 7 | 6 | 2 | 5 | 19 |
| access/contract | 26 | 37 | 20 | 67 | 0 | 0 | 4 | 0 | 0 |
| client | 30 | 27 | 0 | 66 | 7 | 8 | 0 | 0 | 5 |
| drivers/openrouter | 0 | 35 | 22 | 65 | 1 | 1 | 0 | 1 | 4 |
| access/web | 2 | 25 | 28 | 62 | 11 | 1 | 0 | 0 | 22 |
| foundation/ui-system/ui | 22 | 32 | 0 | 61 | 7 | 9 | 0 | 16 | 19 |
| drivers/better-auth | 0 | 31 | 22 | 60 | 1 | 1 | 0 | 0 | 13 |
| access/domain | 0 | 15 | 25 | 41 | 1 | 1 | 0 | 0 | 3 |
| usage/domain | 7 | 16 | 0 | 33 | 0 | 1 | 0 | 0 | 1 |
| foundation/modeling/schema | 3 | 9 | 5 | 25 | 4 | 0 | 0 | 0 | 7 |
| foundation/modeling/utils | 2 | 6 | 4 | 22 | 0 | 0 | 0 | 0 | 17 |
| foundation/ui-system/form | 1 | 2 | 8 | 20 | 0 | 0 | 0 | 0 | 6 |
| usage/contract | 0 | 10 | 6 | 18 | 0 | 0 | 0 | 0 | 0 |
| drivers/d1 | 0 | 8 | 4 | 16 | 2 | 2 | 0 | 0 | 2 |
| apps/model | 7 | 4 | 0 | 11 | 0 | 3 | 1 | 0 | 7 |
| foundation/primitive/observability | 0 | 0 | 7 | 8 | 0 | 0 | 3 | 0 | 5 |
| **Total (34 workspaces with `src`)** | **1,024** | **3,713** | **1,369** | **6,332** | **173** | **435** | **106** | **50** | **706** |

Four workspaces have none of these (`browser`, `types`, `test-throw`, `unsafe-assert`). The table leaves out
`apps/inventory/cli/src`, which has no `package.json` of its own: it adds `.annotate(` 2, `annotateKey(` 34,
`description:` 36, `identifier:` 0 (`rg -c <pattern> -g '**/src/**' packages apps` gives 1,026, 3,747, 6,368, 435).
The `message:`/`expected:` total is `rg -c '\b(message|expected):'`; without the `\b` it is 709. `documentation:` is 0 in every
package. `examples:` is concentrated: 80 of 106 in `catalog/contract`, for example
`packages/catalog/contract/src/values/RowNumber.value.ts:22` (`examples: [7]`) and
`packages/kernel/src/Role.schema.ts:27` (`examples: ["editor"]`).

The standard already ties description to the generated JSON Schema: SF-1 places the key annotation first in a field's
pipe because "after `S.OptionFromOptionalKey` or a decoding default it is dropped from the generated JSON Schema"
(`docs/standards/schema-first.md:26-27`), and records that array, union and record member descriptions do not reach
JSON Schema, "so there it is documentation for the reader of the code" (`docs/standards/schema-first.md:42-48`).

### What already reads them

- **The served API reference.** `HttpApiScalar.layer(Api, ...)` at `/api/v1/docs` in a development build
  (`apps/inventory/src/server/App.layer.ts:80-82`), over the OpenAPI document that `OpenApi.fromApi` builds from the
  schemas' `identifier` and `description`. `OpenApi.Transform` adds what the types cannot say
  (`apps/inventory/src/api/v1/Document.rules.ts:1-4`, applied at `apps/inventory/src/api/v1/Api.contract.ts:199`).
  Endpoint and group text is hand-written as `OpenApi.Description`, `Summary`, `Title`: 78 lines in
  `packages/catalog/contract/src/Catalog.contract.ts` (48), `packages/access/contract/src/Access.contract.ts` (22) and
  `apps/inventory/src/api/v1/Api.contract.ts` (8).
- **Tests** read descriptions back with `S.resolveAnnotationsKey(...)?.description` (for example
  `packages/usage/contract/test/AllowanceAnswer.test.ts:39-49`, `apps/model/test/Spans.test.ts:18`) and
  `S.toJsonSchemaDocument` (`packages/kernel/test/Wire.test.ts:108-125`).
- **No `src` file** calls `SchemaAST.resolveDescription`, `Tool.make` or `Toolkit.make`, or reads
  `.annotations.description` of a block (`rg` over `**/src/**`: 0 for each).
- JSDoc tags: `@category` 3,622 lines and `@since` 1,486 lines across every `src` under `packages` and `apps`
  (`rg -c '@category' -g '**/src/**' packages apps`, summed); over the 34 workspaces of the table above, without
  `apps/inventory/cli/src`, `@category` is 3,490.

### What the identity exploration has decided

Read from `explorations/identity/README.md` and the 12 files of `explorations/identity/decisions/` (all dated
2026-12-03, all `answered`). The ones that bind documentation:

| Decision file | What it settles | What the documentation packet must not do |
| --- | --- | --- |
| `2026-12-03-a-description-is-required-by-the-type.md` | Wherever the composer names a schema, an error or a block, `description` is required by the annotation's type; the 61 places without one get one when converted. A service key stays a bare string: `Context.Service` takes no annotations. | Treat the description as optional, or propose a second required summary field for these declarations. |
| `2026-12-03-a-class-or-error-record-is-plain-and-the-law-holds-its-description.md` | An `S.Class` or `S.TaggedError` takes a plain `{ description }` record; **the identity law** refuses one without a description (about 230 declarations). | Add a second law for the same fact; a docs check may read the law's result, not repeat it. |
| `2026-12-03-the-composer-adds-no-title.md` | The composer writes no `title`; JSON Schema and OpenAPI lose the title they get today. | Rely on `title` as a reference-page heading, or ask the composer for it. |
| `2026-12-03-three-verbs-on-the-composer.md` | `$I.id`, `$I.annotate(name, { description })`, `$I.named(name, { description })`; Effect's constructors stay at the call site. | Propose a documentation wrapper maker around Effect's or alchemy's constructors (the `makers` candidate was ruled out). |
| `2026-12-03-classes-and-exports-take-their-name-from-the-composer.md` | Every schema class and every exported schema const is named by the composer (1,013 places); a module-local const may stay unnamed. | Require descriptions on module-local consts through a docs rule. |
| `2026-12-03-every-owned-workspace-has-identity-ts.md` | Every owned workspace, the four catalog packages, `usage/domain`, `client`, `ui` and the apps included, gets `src/internal/identity.ts`, and the law refuses a workspace that declares a schema, a service or a block without one. | Plan a reference that treats catalog's plain `.annotate({ description })` schemas (0 composer calls today) as a lasting second form: they move onto the composer in the sweep. |
| `2026-12-03-the-law-reads-src-only.md` | The identity law reads `src`, never a test. | Expect test fixtures to carry descriptions. |
| `2026-12-03-an-identifier-is-the-package-and-a-name.md`, `...-starts-with-the-packages-npm-name.md` | Identifiers read `@inventory/access-web/Name`; OpenAPI component names change with them. | Key reference pages by today's `@beep/inventory/...` strings. |
| `2026-12-03-the-law-covers-a-package-from-its-sweep.md` | The identity law covers packages one sweep pull request at a time. | Assume every package has required descriptions before its sweep. |

The README states the stage as `shape`, next "the chosen design is proved on real files ... then the brief goes to
Benjamin" (`explorations/identity/README.md:6-7`). Research 03 found the block annotation record a bare literal on all
106 production blocks that take one, with a literal description in all 106.

## Part D. Saying it twice

### The count

A throwaway Python walk (in the session scratchpad, not in the repository) over every `.ts`/`.tsx` under a `src`
folder in `packages` and `apps`, tests and `node_modules` excluded. It takes each `export class|const` whose next 60
lines mention `S.`, `Schema.`, `annote`, `$I.` or a `Domain.<Kind>(` call (2,378 declarations), the JSDoc block right
above it (text before the first tag), and the description in the declaration's **own** composer call
(`annote*("<its name>", { description: "..." })`). Both texts are compared after removing backticks, `{@link}` and
the final full stop.

| Band | Declarations |
| --- | --- |
| JSDoc summary and own composer description, both present | 1,079 |
| identical | 57 |
| same first sentence | 36 |
| one contains the other | 153 |
| at least half the words of the first sentences shared | 148 |
| below that word overlap | 685 |
| JSDoc only (includes classes whose record is a plain literal, which the match above does not read) | 1,227 |
| own composer description only | 25 |
| neither (by subtraction: 2,378 − 1,079 − 1,227 − 25) | 47 |

Re-run by the checker with a separate walk of the same rules: both present 1,076, identical 56, composer
description only 25; its declaration filter was looser (2,911 declarations), so the "JSDoc only" band is not
comparable. The "both present" figure holds to within 3.

The 685 "below overlap" are not different content: in every one of the 12 sampled they describe the same thing in
other words, and in several the JSDoc carries a rule the annotation lacks. 1,079 is a floor for "both present",
because plain `{ description }` records on classes and blocks were not matched.

### Five examples

1. `LastAdmin`, `packages/access/contract/src/People/People.rejection.ts:47-56`: the JSDoc
   "The change would leave the organization with no admin, so nobody could manage it afterwards." and the
   `annoteError` description on line 56 are the same sentence without its full stop.
2. `ItemQuery`, `packages/catalog/contract/src/Item/values/ItemQuery.value.ts:15`: JSDoc and description both
   "Which page of the items, in what order, narrowed how" (the description is a plain `.annotate({ description })`
   on line 32, not a composer call, so the count above does not include this one).
3. `AccountEmail`, `packages/access/contract/src/values/AccountEmail.value.ts:14-21`: JSDoc "The email an account
   signs in with: at most 254 characters, one `@`, no spaces. Compared whatever its case."; description "The email an
   account signs in with". The rule part of the JSDoc restates the checks on line 19 (`S.isMaxLength(254)`,
   `S.isPattern(...)`), and the OpenAPI reader gets only the short half.
4. `ImportNotFound`, `packages/catalog/contract/src/Import/Import.rejection.ts:22`: same first sentence (in a plain
   `{ description }` record on line 28, outside the count); the JSDoc adds which organization the server looked in
   and why. The fact itself does reach OpenAPI, as the field's own description on line 26 ("The organization the
   server looked in: the caller's"); the reason (a tab whose session switched organization) reaches it nowhere.
5. `AuditTrail`, `packages/access/contract/src/Activity/AuditTrail.read.ts:22`: JSDoc "The organization's audit
   trail: at most its newest 500 lines, newest first."; description "The organization's audit trail, newest first".
   The 500-line cap is in the code (`S.isMaxLength(500)`, line 23) and restated in the comment, not in the
   description: change the cap, and the comment is stale unless someone edits it in the same diff.

Four wordings of one fact: `Ready`, `packages/access/contract/src/Session/SessionState.read.ts:113-130`: the JSDoc
"A member is ready to act.", its tag field's description on line 120 ("This session's state: a member is ready to
act"), its member description on line 129 ("A signed-in session with a member ready to act") and its own composer
description on line 130 ("A member is signed in and ready to act.").

### Four ways to keep one source

| | 1. Annotation is the source; generator projects it | 2. JSDoc is the source; codegen writes the annotation | 3. Both hand-written; a law compares | 4. JSDoc for functions and types, annotations for schemas and blocks; generator reads the runtime model |
| --- | --- | --- | --- | --- |
| Editor hover on a schema | nothing unless the generator also writes the JSDoc line; then the description | the JSDoc | the JSDoc | as 1: the description, written into the JSDoc by a fixer |
| Editor hover on a function or type | its JSDoc (annotations do not apply) | its JSDoc | its JSDoc | its JSDoc |
| OpenAPI, AI tools, CLI | the description | the generated description | the hand-written description | the description |
| Error text (Effect's issue formatter) | `message`, `expected` or `identifier`; never `description` (`SchemaIssue.ts:1190`, `:1472-1474`), the same under every option | same | same | same |
| Reference site | generated from the runtime: always equal to what OpenAPI says | generated from JSDoc; equal to runtime only while codegen has run | either; equal only while the law passes | runtime for schemas and blocks, JSDoc for the rest |
| What goes stale | a JSDoc summary if the projection is not enforced; nothing else | the annotation, whenever codegen was not run; a description that must be a literal for the identity law becomes generated text | nothing passes the law stale, but every edit is made twice | the hover line between a description edit and the fixer run; the check refuses a commit in that state |
| Conflicts with identity decisions | none: the description the type requires is the source | the type already requires a hand-written description at the composer call; codegen would have to write into a required argument the author writes | none, but adds a second law over the 1,079+ pairs the identity law already makes the author write once | none |
| Tooling | a docgen extension that imports modules and reads `SchemaAST.resolveDescription` and `Model` statics; a fixer for the JSDoc line | a TypeScript transform or a source rewriter from JSDoc into composer arguments; runs before every type-check | a syntactic law pairing each JSDoc with its composer literal; a normaliser for punctuation | 1's generator and fixer; the existing docgen for functions and types |
| Cost of the long form (When to use, Details, Gotchas, Example) | must stay in JSDoc or go into `documentation`/`examples`, which ships to the browser bundle | JSDoc | JSDoc | JSDoc; `examples` as values where a schema has them |

Points that decide it:

- The identity decisions already make the annotation description **required and hand-written** at every composer
  call and on every class record. Option 2 fights that; option 3 doubles it.
- The description is what four runtime readers show (OpenAPI, alchemy CLI, agent tools, Effect AI tools), and the
  app already serves one of them as a reference page. A reference generated from the runtime cannot disagree with what
  the API serves.
- Editor hover reads JSDoc only (TypeScript language service behaviour; not run here), so dropping the JSDoc summary
  (pure option 1) costs every reader in WebStorm the first line. A fixer that writes the description into the JSDoc's
  first line keeps the hover and makes it derived text, checked like a generated file.
- Long-form documentation should not move into annotations: every annotation string is a runtime value in the bundle
  that imports the schema, where a comment is stripped. Not measured: the bytes 6,332 description lines add to the
  browser bundle today.
- `examples` are the one long-form piece worth carrying as values: they are typed against the schema
  (`Schema.ts:18820`), reach JSON Schema and OpenAPI (`toJsonSchemaDocument.ts:48-49`), and a test can decode each one.

**Recommended: option 4, with the JSDoc summary of a schema or block generated from its description.** Functions,
types, services and layers keep JSDoc as their only source (the docgen path, with the strict section layout). For a
schema or a model block the description in the composer call or record is the summary; a `docs:fix` writes it as
the JSDoc's first line and `bun run check` refuses a file where they differ; the JSDoc below it holds When to use,
Details, Gotchas and Examples, which no runtime reader needs. The reference generator imports each package's modules
at build time and reads `SchemaAST.resolve`, `resolveAnnotationsKey` and the `Model` statics, so a schema's page and
the OpenAPI document come from the same string.

## Not read or not checked

- Effect: `Schema.ts` lines 9718-9745, 10280-10296 and 10455-10490 (the JSDoc layout examples) are another lane's;
  `cli/HelpDoc.ts`, `cli/CliOutput.ts`, `http-api/HttpApiSchema.ts` (status annotations), `rpc/OpenRpc.ts`, `ai/Skill.ts`
  and `effect/ui` were not read. Whether `effect/ui` can render a `SchemaRepresentation.Document` is not checked.
- `@alchemy.run/domain`: `Explore.ts`, `Ai.ts`, `Foldkit.ts`, the Cloudflare and Rivet hosts. Research 03's per-block
  signatures were re-read for `Model`, `Aggregate`, `Annotations`, `ReadRpcs`, `Cli`, `Mention` and `Http` only.
- The identity exploration's research 01, 02 and 04 to 06, its `CAPTURE.md` and the scratchpad experiment were not
  read; research 03 in full and research 07 to its "Tracing" section.
- The duplicate count is a text heuristic, not a parse: it misses plain `{ description }` records on classes and
  blocks, may pair a JSDoc with a different declaration where two share a 60-line window, and its "different" band
  was sampled (12), not read in full.
- Editor hover behaviour and bundle size were not measured.
- beep-effect's docgen extension was searched for annotation reading only, not read.

Checker's pass (2026-12-03): re-derived the Effect version and commit, the ten keys and their lines, the
`documentation` count, the JSON Schema, OpenAPI, Tool, McpServer and issue-formatter readers, the CLI, `Config` and
arbitrary non-readers, every build-time read API line, the alchemy `Annotations`, `operationsOf`, CLI, Mention, Http,
`Model`, `Aggregate` and `Story` lines, the patch counts, the Part C totals, the 78 OpenAPI lines, the Scalar layer,
the identity decisions against their files, the duplicate count (re-run) and all five examples. Corrected in place:
finding 2 (error text), finding 5 (the documented walk), finding 11 (folders), the Part C scope, the identity table
(one decision missing), examples 2 and 4, the `Ready` wordings, the options table's error-text row, and questions 1,
3 and 4.

## Questions for Benjamin

1. **What is the one hand-written summary of a schema or a model block?**
   - The annotation's `description`; a fixer writes it as the JSDoc's first line and the check refuses drift
     (Recommended): the identity decisions already require it by type, and it is what OpenAPI, the CLI and agent
     tools show.
   - The annotation's `description`; the JSDoc keeps no summary line: no derived text, but hover in the editor loses
     the summary.
   - Both written by hand, and a law compares them: no tooling beyond the law, but every edit is made twice across
     1,079 or more declarations.

   (Dropped by the checker: "the JSDoc, with codegen writing the annotation". The identity decision
   `2026-12-03-a-description-is-required-by-the-type.md` already has the author write the description at the call,
   so it is not open here.)
2. **Where does a schema's long form (When to use, Details, Gotchas) live?**
   - JSDoc only (Recommended): no runtime reader needs it, and comments are stripped from the browser bundle.
   - The `documentation` annotation, which Effect declares and nothing reads: one place for the reference generator
     to read, at the cost of shipping it to every bundle that imports the schema.
3. **How are a schema's examples written?**
   - As `examples` annotation values, each decoded by a test (Recommended): typed against the schema, shown in
     OpenAPI and JSON Schema today (106 lines already, 80 in `catalog/contract`).
   - As `**Example**` code blocks in JSDoc, as for functions: one form everywhere, but OpenAPI shows none and nothing
     checks them against the schema.
   - Both, the JSDoc example generated from the annotation by the same fixer as the summary line: hover shows the
     examples too, at the cost of a second generated block in every schema's JSDoc.
4. **How does the reference generator read schemas and blocks?**
   - It imports each package's modules at build time and walks the runtime model (`SchemaAST.resolve`, `Model`
     statics) (Recommended): the page equals what OpenAPI serves, and it sees field descriptions and the structure
     (fields, union members, a model's blocks) without re-implementing the walk. Cost not checked: importing a host
     or web package's modules outside Workers or the browser.
   - It reads literals from the syntax tree, as the identity law and the block-files law do: no module is executed.
     Today it would miss no summary (identity research 01: all 1,458 composer calls pass a literal description;
     research 03: all 106 block descriptions are literals), but it must rebuild the field and member structure
     itself.
   - Both: syntax for the editor fixer, runtime for the site.
