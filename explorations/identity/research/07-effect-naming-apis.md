---
type: Research
title: "Effect 4 APIs that take a name, read from source"
description: "Every Effect 4.2.0 API this repository calls with a name, its exact signature, what the string does at run time, how collisions behave, and what a redesigned identity composer must output to write each name once."
from: explorations/identity
---

# Effect 4 APIs that take a name, read from source

Lane 07 of the identity exploration. Source read: `node_modules/effect/src` (package version 4.2.0, the `.ts` sources
ship in the package). The language-service rule was read in `node_modules/@effect/tsgo` (0.74.1: README and
`schema.json`) and in the reference checkout `beep-effect:.repos/effect-tsgo` (commit b095f822, 2026-12-03) for the
rule's Go source. Three behaviours were confirmed by running a throwaway file with bun against the installed package
(file deleted afterwards); those are marked "run".

## How the counts were made

All repository counts cover `packages/` and `apps/`, tests included, without `packages/foundation/modeling/identity`.
Import counts use tracked files only:

```sh
git grep -h -o 'from "effect/[^"]*"' -- 'packages/*.ts' 'packages/*.tsx' 'apps/*.ts' 'apps/*.tsx' \
  ':!packages/foundation/modeling/identity/**' | sort | uniq -c | sort -rn
```

Call-site counts use ast-grep, which skips comments and respects `.gitignore` (so `dist/` and `node_modules/` are out),
once with `-l ts` and once with `-l tsx`:

```sh
ast-grep run -l ts -p '<pattern>' --globs '!packages/foundation/modeling/identity/**' --json=stream packages apps
```

The first argument of each match was classified as a string literal, an identity tag (`` $I`X` ``), an identity call
(`$I.annoteX(...)`), an object literal or absent. Where ripgrep and ast-grep disagree (for example `Context.Service<`
132 by ripgrep, 101 by ast-grep), the difference is doc comments and the ast-grep number is the one used.

## The census of naming APIs in use

| API | Module imports | AST call sites | Name argument form |
| --- | --- | --- | --- |
| `S.Class<Self>(id)(fields, ann?)` | `effect/Schema` 1301 | 63 | 60 identity tag, 3 literal |
| `S.TaggedError<Self>(id?)(tag, fields, ann?)` | same | 163 | id absent 92, identity tag 66, identity call 4, literal 1; tag literal 162 |
| `S.TaggedClass` | same | 2 | no id, no annotations |
| `S.Error` | same | 1 (ripgrep) | not classified |
| `S.Opaque<Self>()(schema)` | same | 1194 | takes no name |
| `x.annotate(record)` (`S.annotate` included) | same | 999 (106 via `S.annotate`) | object literal 958 of 999 |
| `x.annotateKey(record)` (`S.annotateKey` included) | same | 4037 (3222 via `S.annotateKey`) | object literal 3917 of 4037 |
| `Context.Service<Self, Shape>()(key, opts?)` | `effect/Context` 190 | 101 | literal 61, identity tag 39, other 1 |
| `Context.Reference(key, opts)` | same | 12 | literal 9, identity tag 3 |
| `Effect.fn(name)` | `effect/Effect` 1234 | 1068 | literal 1051, template 3, none (bare generator) 14 |
| `Effect.withSpan(name, ...)` | same | 37 | literal 36 |
| `Layer.span(name)` | `effect/Layer` 336 | 1 (ripgrep) | literal |
| `Metric.counter` / `Metric.histogram` | `effect/Metric` 11 | 8 / 4 | literal |
| `HttpApi.make(id)` | `effect/http-api/HttpApi` 9 | 9 | literal |
| `HttpApiGroup.make(id)` | `effect/http-api/HttpApiGroup` 7 | 10 | literal |
| `HttpApiEndpoint.get/post/put/delete(id, path, ...)` | `effect/http-api/HttpApiEndpoint` 10 | 17 / 11 / 3 / 3 | literal |
| `HttpApiMiddleware.Service<Self>()(id, ...)` | `effect/http-api/HttpApiMiddleware` 8 | 2 | identity tag 2 |
| `RpcMiddleware.Service<Self>()(id, ...)` | `effect/rpc/RpcMiddleware` 12 | 4 | literal 4 |
| `Activity.make({ name, ... })` (effect/workflow) | `effect/workflow/Activity` 2 | 5 | literal and template |
| `Atom.kvs({ key, ... })` | `effect/reactivity/Atom` 148 | 3 | `key: "review-density"` and passed-through keys |
| `Model.Class<Self>(id)(...)` | `effect/schema/Model` 4 | 4 | literal |
| `Command.make(name, ...)` (effect/cli) | `effect/cli/Command` 67 | 193 (in the 67 files) | literal |

Not used by the repository, so not covered below: `Rpc.make`, `RpcGroup.make` (0 calls; only `RpcClientError`,
`RpcMiddleware`, `RpcClient`, `RpcMessage` are imported), `Workflow.make` (0; only `WorkflowEngine` and `Activity`),
`Atom.serializable` and `Atom.withLabel` (0), cluster `Entity` (0 imports), `PersistedCache` (0 imports),
`KeyValueStore.prefix` (0). `Atom.family` (69) takes no name. The three `effect/unstable/...` paths ripgrep finds are
string fixtures in `packages/tooling/tool/cli/test/*.test.ts`, not imports.

## Schema annotations

`Annotations` is declared at `node_modules/effect/src/Schema.ts:19053`. The base interface is an open record
(`Schema.ts:19096`):

```ts
interface Annotations {
  readonly [x: string]: unknown
}
```

Custom keys are added by declaration merging into `declare module "effect/Schema" { namespace Annotations { interface
Annotations { ... } } }` (the example at `Schema.ts:19071`). Because of the index signature, an unmerged key such as
`schemaId` or `httpApiStatus` is also accepted without merging; merging only adds a type.

The layers, each extending the one before:

| Interface | Line | Keys it adds |
| --- | --- | --- |
| `Augment` | 19106 | `expected`, `title`, `description`, `documentation`, `readOnly`, `writeOnly`, `format`, `contentEncoding`, `contentMediaType`, `contentSchema` |
| `Documentation<T>` | 19135 | `default`, `examples` |
| `Key<T>` | 19147 | `messageMissingKey` (no `identifier`) |
| `Bottom<T, TP>` | 19162 | `message`, `messageUnexpectedKey`, `identifier` (19193) |
| `Declaration<T, TP>` | 19232 | `representation`, `toCodec`, `toCodecJson`, `toCodecStringTree`, `toCodecIso`, `toCodecArbitrary`, `toEquivalence`, `toFormatter` |
| `Filter` | 19310 | `representation`, `toJsonSchema`, `message`, `identifier` (19351), `arbitraryConstraint` |

**`schemaId` is not an Effect key.** `rg schemaId node_modules/effect/src` finds nothing. It is this package's
addition: `Symbol.for(identifier)` (`packages/foundation/modeling/identity/src/Id.ts:86`, and `composer.symbol()` at
`Id.ts:1724`). No file outside the identity package reads it: `git grep -n '\bschemaId\b'` over `packages/` and
`apps/` outside the package returns zero lines.

**Who reads `identifier`** (resolved by `resolveIdentifier`, `node_modules/effect/src/internal/schema/annotations.ts:42`,
which reads the last check's annotations if the node has checks, else the node's own):

- Error messages: `getExpected` (`annotations.ts:54`) returns `identifier` before the structural label, and
  `SchemaIssue.ts:1190` builds "Expected <identifier>". Run: decoding `1` with
  `S.toType(S.Class<Foo>("@beep/inventory/x/Foo")(...))` prints `Expected @beep/inventory/x/Foo`.
- JSON Schema and representations: the default reference policy is `({ identifier }) => identifier`
  (`SchemaRepresentation.ts:2612`); schemas with an identifier become `$defs`, others stay inline. Encoded-side
  references get an `Encoded` suffix (`internal/schema/toRepresentation.ts:135`). Two candidates asking for one name get
  numeric suffixes in encounter order (`SchemaRepresentation.ts:2576`). The `$ref` is escaped as a JSON Pointer token
  (`internal/schema/toJsonSchemaDocument.ts:16`).
- OpenAPI component names: keys must match `/^[a-zA-Z0-9.\-_]+$/` (`JsonSchema.ts:802`); definitions are passed through
  `sanitizeOpenApiComponentsSchemasKey`, which turns every other character into `_` (`JsonSchema.ts:810`). Run: an
  endpoint whose success is a class with identifier `@beep/inventory/x/Foo` yields the component
  `_beep_inventory_x_FooEncoded`. Two classes both named `Same` yield `SameEncoded` and `SameEncoded_1` with no
  error. Schemas added through `HttpApi.AdditionalSchemas` do throw on a duplicate
  (`http-api/OpenApi.ts:684`).
- AI tool schemas: `ai/LanguageModel.ts:2648` uses a schema's `identifier` property as its name when present.

**`title` has no default.** The class factory sets only `identifier` (`Schema.ts:17478`); run: `Foo.ast.annotations.title`
is `undefined`. `title` is copied into JSON Schema output with the other keys of `jsonSchemaAnnotationKeys`
(`annotations.ts:28`). The identity composer's `toTitle(segment)` (`Id.ts:1732`) is therefore the only thing its
annotation records add that Effect would not otherwise produce, beside `schemaId`, `iri` and `curie`.

## Schema class APIs

| API | Signature (file:line) | Identifier | Annotations | Literal kept? |
| --- | --- | --- | --- | --- |
| `S.Class` | `<Self, Brand>(identifier: string) => (fields \| struct, annotations?: Annotations.Declaration<Self, [S]>)`, `Schema.ts:17654` | first call | second call, 2nd arg | no: `readonly identifier: string` (`Schema.ts:17248`) |
| `S.TaggedClass` | `<Self, Brand>(identifier?: string) => (tag, fields, annotations?)`, `Schema.ts:17745` | first call, defaults to the tag (`Schema.ts:17772`) | 3rd arg | tag yes (`Tag extends string`), identifier no |
| `S.Error` | `<Self, Brand>(identifier: string) => (fields, annotations?)`, `Schema.ts:17831` | first call | 2nd arg | no |
| `S.TaggedError` | `<Self, Brand>(identifier?: string) => (tag, fields, annotations?)`, `Schema.ts:17922` | first call, defaults to the tag (`Schema.ts:17950`) | 3rd arg | tag yes |
| `S.Opaque` | `<Self, Brand>() => (schema) => schema`, `Schema.ts:6699` | none: returns the schema unchanged | via the inner schema's `.annotate` | n/a |
| `S.declare` | `(is, annotations?: Annotations.Declaration<T>)`, `Schema.ts:590` | in the annotations | 2nd arg | n/a |
| `S.annotate` / `.annotate` | `(annotations: Annotations.Bottom<Type, TP>)`, `Schema.ts:684`, method `Schema.ts:210` | `identifier` key | record | n/a |
| `S.annotateKey` / `.annotateKey` | `(annotations: Annotations.Key<Type>)`, `Schema.ts:752` | not part of `Key` | record | n/a |
| `S.brand` | `<B extends string>(identifier: B & EnsureSingleBrandKey<B>)`, `Schema.ts:5370` | type only; "does not change the schema's runtime AST" (`Schema.ts:5358`) | none | yes, must be a single literal |
| `Model.Class` | `function Class<Self>(identifier: string)`, `schema/VariantSchema.ts:527` | first call | as `S.Class` | no |

`S.ErrorClass` and `S.TaggedErrorClass` do not exist in 4.2.0 (`grep -c ErrorClass Schema.ts` is 0). `S.TaggedError`
exists and is what the repository uses (163 sites); `S.Error` is the untagged form.

**The identifier argument already sets the `identifier` annotation.** `getClassSchemaFactory` builds the declaration
with `identifier` first and spreads the caller's annotations last (`Schema.ts:17477` to `17490`), so an annotation
record's `identifier` overrides the argument in the AST, while `static identifier` (`Schema.ts:17361`), `toString`
(`Schema.ts:17675`) and, for errors, the prototype's `name` (`Schema.ts:17855`) keep the argument. Run:
`S.Class<Bar>("Bar")({...}, { identifier: "Override" })` stores `Override` in the AST.

In this repository the two agree: all 59 `S.Class` sites that pass an identity call pass the same segment to the tag and
to the call, and the class name equals the segment. Counted by matching
`class $C extends S.Class<$$$T>($ID)($F, $A) { $$$B }` (and the `{}` body form), deduplicating by file and line, and
comparing the three strings: 59 "annote, same segment, class name = segment", 4 without an identity call. A typical site
writes the name five times (class name, `Self`, tag, annotation call; the brand is a separate symbol):

```ts
// packages/access/contract/src/People/People.rejection.ts:24
export class PersonNotFound extends S.TaggedError<PersonNotFound, { readonly brand: unique symbol }>(
  $I`PersonNotFound`
)(
  "PersonNotFound",
  { reason },
  $I.annoteError<PersonNotFound>("PersonNotFound", {
```

For `S.TaggedError` the combinations are (same deduplicated match, by identifier argument and annotation form):
identity tag with `annoteError` 56; no identifier argument and no annotations 48; no identifier with an object literal
23; no identifier with `$I.annote` 16 (25 `$I.annote` uses counted across all forms); identity tag with another
identity call 9; no identifier with `annoteError` 5; other identifier with `annoteError` 4; one each of the rest.

**A consequence of mixing the two**: where the identifier argument is absent and `annoteError` sets a full path, the
AST says `@beep/.../X` while `.name`, `static identifier` and `toString` say `X`. Where the argument is the identity tag,
`.name` is the full path (run: `S.TaggedError<E1>()("Nope", ...)` has `identifier` and `name` both `Nope`; with
`` $I`Nope` `` both would be the path).

**Duplicate class identifiers collide at run time.** Each class gets the marker `~effect/Schema/Class/${identifier}`
(`Schema.ts:17450`), and the declaration accepts any value that is `instanceof` the class or carries that marker
(`Schema.ts:17466`). Run: two unrelated classes both given `"Same"` make `S.is(A2)(new A1(...))` return `true`. The
marker exists for hot module reload; it makes the identifier a global name in practice.

## Context

| API | Signature | Key literal kept? |
| --- | --- | --- |
| `Context.Service<Id, Shape>(key)` | `(key: string, options?) => Service<Identifier, Shape>`, `Context.ts:263` | no |
| `Context.Service<Self, Shape>()(id, opts?)` | `<const Identifier extends string, ...>(id: Identifier, options?: { make? })`, `Context.ts:321` | yes: `ServiceClass<Self, Identifier, Shape>`, `readonly key: Identifier` (`Context.ts:134`) |
| `Context.Reference<S>(key, { defaultValue })` | `Context.ts:2306` | no |
| `Context.Key` | interface only, `readonly key: string` (`Context.ts:69`) | n/a |

What the key does: a `Context` is a `Map` keyed by `key.key` (`Context.make`, `Context.ts:991`; `add`, `Context.ts:1111`;
lookups at `Context.ts:1418`, `1611`). A missing service fails with `Service not found: <key>` (`Context.ts:1833`).
Layer memoisation does not use the key: `MemoMapImpl.map` is keyed by the `Layer` object (`Layer.ts:431`).

Collision: the docs say it plainly (`Context.ts:176`): "Reusing the same key string for unrelated services makes them
occupy the same slot in a `Context`." Run: two classes with key `"same"`; reading `B` from a context that holds `A`
returns `A`'s value, no error.

`HttpApiMiddleware.Service` and `RpcMiddleware.Service` are `Context.Service` classes under the hood
(`http-api/HttpApiMiddleware.ts:388`; `rpc/RpcMiddleware.ts:334` to `335`, `ServiceClass.key = id`), with a second key
`${id}/Client` for the client side (`HttpApiMiddleware.ts:640`, `RpcMiddleware.ts:369`). `HttpApiGroup.make` also mints
a Context key, `effect/http-api/HttpApiGroup/${identifier}` (`http-api/HttpApiGroup.ts:398`), so two groups named
alike in two APIs share a slot.

**Two key formats live side by side.** The 61 literal service keys use the package name and path
(`"@inventory/model-app/Models.host/HostedModels"`, `apps/model/src/Models.host.ts:60`; 60 start `@inventory/`, 31 are in
test files). The 39 identity-tagged keys produce `@beep/inventory/<segments>/<Name>` (the composer in
`packages/access/web/src/internal/identity.ts:10` starts `Id.make("inventory")`, and its rendered strings are
`@beep/inventory/...`). The `.annotate({ identifier })` records split the same way: 369 bare names (`"CatalogState"`,
`packages/catalog/domain/src/Catalog.memory.ts:80`; 167 in `packages/catalog/domain`) and 14 `@inventory/...` paths.

**The identity tag loses the literal.** The composer's tag signature is
`(strings: TemplateStringsArray, ...values: []): IdentityString<`${Value}/${string}`>` (`Id.ts:1496`): TypeScript cannot
infer the text of a template literal from `TemplateStringsArray`, so a key written `` $I`Fixture` `` types as
`"@beep/inventory/ontology/${string}" & brand`, where a literal or a `const`-generic call would keep the exact key that
`ServiceClass` carries.

## The language service already checks keys

`tsconfig.base.json:124` sets `"deterministicKeys": "error"`, with `keyPatterns` for targets `service` and `custom`,
pattern `default`, `skipLeadingPath: ["src/"]` (`tsconfig.base.json:82` to `93`), and `extendedKeyDetection: false`
(`tsconfig.base.json:95`). The formula (`beep-effect:.repos/effect-tsgo/internal/keybuilder/keybuilder.go:45`) is
`<package.json name>/<directory under the package, src/ stripped>/<file name without extension>`, plus `/<ClassName>`
when the file name differs from the class name. Patterns `package-identifier`, `default-hashed` and `identifier` also
exist (`node_modules/@effect/tsgo/schema.json:3152`); targets `error` and `taggedClass` exist but are not configured
here.

The rule compares only string literals: the class matcher records the key only `if ast.IsStringLiteral(arg)`
(`beep-effect:.repos/effect-tsgo/internal/typeparser/extends_context_service.go:94`) and the check returns early when
there is none (`internal/rules/deterministic_keys.go:93`). So the 61 literal service keys are checked and pass on
`main`, and the 39 identity-tagged keys escape the rule. The rule is fixable: the editor quick fix writes the expected
key.

Related rules switched on: `classSelfMismatch` ("Self type parameter matches the class name", `tsconfig.base.json:121`),
`schemaClassMissingBrand` with `brandedSchemaClasses: ["Class", "TaggedClass", "Error", "TaggedError", "Opaque"]`
(`tsconfig.base.json:96`, `229`), and `redundantSchemaTagIdentifier` (`tsconfig.base.json:224`), which reports a
`TaggedClass`/`TaggedError` identifier argument equal to the tag. The `effectFn` option includes `inferred-span` and
`suggested-span` (`tsconfig.base.json:51`): the `effectFnOpportunity` fix offers `Effect.fn("<inferred name>")`
(`beep-effect:.repos/effect-tsgo/internal/fixables/effect_fn_opportunity.go:104`).

## Tracing, logs and metrics

| API | Signature | Run-time use | Literal kept? |
| --- | --- | --- | --- |
| `Effect.fn(name, options?)` | `Effect.ts:25174` | span name and stack frame label | no (`name: string`) |
| `Effect.fnUntraced(body)` | `Effect.ts:25045` | takes no name | n/a |
| `Effect.withSpan(name, options?)` | `Effect.ts:18614` | span name | no |
| `Layer.withSpan(self, name, options?)` / `Layer.span(name)` | `Layer.ts:4618`, `Layer.ts:4495` | span name for layer build | no |
| `Metric.counter(name, ...)`, `histogram`, `gauge`, `frequency`, `summary`, `timer` | `Metric.ts:2188`, `2704`, `2391`, `2624`, `2781`, `2888` | registry key `JSON.stringify([type, id, description, attributes])` (`Metric.ts:4416`) | no |

Span names have no uniqueness rule: 64 distinct `Effect.fn` strings appear more than once. The installed docs ask that
"the name string should match the function name" (`node_modules/effect/CLAUDE.md`, "Using Effect.fn"). Of the 1051
literal names, 928 have the form `Owner.member` and 123 are one word (counted from the ast-grep output with an awk
split on `.` and `/`). Two metrics with the same name and description share one series; same name with a different
description is a different series.

## HTTP API, workflow, atoms, CLI

| API | Signature | What the name is | Literal kept? |
| --- | --- | --- | --- |
| `HttpApi.make(identifier)` | `<const Id extends string>`, `http-api/HttpApi.ts:238` | the API's id; `HttpApiClient` property root | yes |
| `HttpApiGroup.make(identifier, { topLevel? })` | `http-api/HttpApiGroup.ts:415` | client property name (`HttpApiClient.ts:709`), OpenAPI tag fallback (`OpenApi.ts:401`, `426`), Context key | yes |
| `HttpApiEndpoint.get(identifier, path, ...)` | `make(method)` returns `<const Identifier extends string, ...>`, `http-api/HttpApiEndpoint.ts:1280` | client method name, OpenAPI `operationId` `${group}.${endpoint}` (`OpenApi.ts:430`), handler registry (`HttpApiBuilder.ts:687`) | yes |
| `Activity.make({ name, ... })` | `workflow/Activity.ts:145` | the activity's identity in a durable run, span name (`workflow/internal/activity.ts:135`), interrupt message | no |
| `Atom.kvs({ runtime, key, schema, defaultValue })` | `reactivity/Atom.ts:2838` | `KeyValueStore` key: two atoms with one key share stored data | no |
| `Command.make(name, config?, handler?)` | `<Name extends string>(name: Name)`, `cli/Command.ts:747` | the argv token | yes |

The repository's HTTP names are short JS identifiers (`"inventory"`, `"imports"`, `"people"`), which they must be since
they become client property names. They are not candidates for path-style identity.

## Minting verb needed

Each kind of name the repository gives, the shape Effect wants, and the least a composer must output so the name is
written once as a string.

| Kind | Sites | Effect wants | Minimal composer output | Repetition TypeScript forces |
| --- | --- | --- | --- | --- |
| Schema class identifier + docs (`S.Class`, `Model.Class`) | 63 + 4 | `identifier: string` in the first call, `Annotations.Declaration` record in the second | one string for the first call; the record needs only `description` (and `title` if wanted), since the argument already sets `identifier` | class name and `Self` (`classSelfMismatch`); Effect states the string is explicit because the class name is unavailable inside `extends` (`Schema.ts:17520`) |
| Tagged error / tagged class | 163 + 2 | tag (`_tag`, `catchTag`); identifier optional, defaults to tag | the tag alone, or a path identifier if the path is wanted in `.name` and messages | class name, `Self`, tag |
| Non-class schema annotation | `annoteSchema` 1282, plain `.annotate` 958 object literals | `Annotations.Bottom` record via `.annotate` or `S.annotate` | `(self) => self.annotate({ identifier, description, title? })` | none |
| Filter / check annotation | not counted | `Annotations.Filter` record (`identifier`, `expected`, `message`) | a record | none |
| Struct key annotation | 4037 | `Annotations.Key` record; no `identifier` key exists | `{ description }` only; no name to mint (3897 of the literals carry `description`) | none |
| Service key, Reference key | 101 + 12 | a string; class form keeps it as a literal type | a `const`-generic string, matching `deterministicKeys` | class name, `Self` |
| Middleware id (HTTP, RPC) | 2 + 4 | a string, also `${id}/Client` | as service key | as service key |
| Span / fn name | 1068 + 37 | a free string | none required; Effect's convention is the function name | the variable name and the string |
| Metric name | 12 | a string in OpenTelemetry style | none required | variable name and string |
| HTTP API, group, endpoint id | 9 + 10 + 34 | short literal, JS identifier | not identity: must stay short | none |
| Activity name, Atom kvs key, CLI command name | 5, 3, 193 | strings with their own domains (durable step, storage key, argv) | not identity | none |

## What this means for the redesign

1. **Most of what the composer emits is redundant against Effect itself.** For a class, the identifier argument
   already writes `identifier` into the AST, the class's `identifier` static, its `toString` and an error's `name`.
   The annotation record's `identifier` repeats it, `schemaId` is read by nothing, and only `title` (and `iri`/`curie`
   when an authority is configured) adds information. A redesign can drop `schemaId` and stop putting `identifier` in
   class annotation records, without any loss Effect can see.
2. **One identifier string per class is the floor.** Options for reaching it:
   (a) a wrapper that owns the class factory, `$I.Class<Foo>("Foo")(fields, { description })`, minting the full
   identifier and the title from one segment;
   (b) keep `S.Class<Foo>($I.id("Foo"))(fields, { description })` and let the annotation record carry no name;
   (c) for errors, use the tag as the only string and let the composer, if anything, set a path `identifier` in the
   annotations, accepting that `.name` stays the bare tag.
   The class name and `Self` cannot be removed; Effect documents why.
3. **Choose one key format.** Today service keys are `@inventory/<pkg>/<path>/<Name>` when written as literals
   (checked by `deterministicKeys`) and `@beep/inventory/<segments>/<Name>` when written with the tag (unchecked).
   Options: (a) make the composer render exactly the deterministic key, so either spelling passes the same rule;
   (b) write service keys as literals and let the existing rule and its quick fix own them, with no composer verb for
   services at all; (c) switch `keyPatterns` to a pattern the composer can reproduce.
4. **Return literal types.** A call with a `const` generic (`$I.key("Fixture")`) keeps the exact key in
   `ServiceClass<Self, Identifier, Shape>`; the template tag cannot. If the tag stays, it stays as sugar for places that
   need only `string`.
5. **Identifiers are global names in practice.** Duplicate class identifiers make one class's guard accept the other's
   instances, duplicate service keys share a Context slot, and duplicate schema identifiers silently renumber JSON
   Schema and OpenAPI definitions. Path-shaped identifiers avoid all three; they cost readability in messages
   ("Expected @beep/inventory/x/Foo") and in OpenAPI (`_beep_inventory_x_FooEncoded`). Bare names read better and
   collide more easily. This is a trade the redesign has to state.
6. **Enforcement can start from what exists.** `deterministicKeys` already enforces service keys when they are
   literals; extending enforcement means either turning on its `error`/`taggedClass` targets or a repository law that
   every `S.Class`/`S.TaggedError`/`Context.Service` takes its name from the package's composer.
   `redundantSchemaTagIdentifier` already rejects an identifier equal to the tag, so a composer that passes the tag as
   identifier will be refused once the argument is a literal.
7. **Key annotations need no name.** Of 4037 `annotateKey` calls, the 3917 object literals are almost all
   `{ description }`. A composer verb for keys only earns its place if the redesign wants a `title` per key or an
   ontology term.

## Not checked

- The `@alchemy.run/domain` annotation APIs (another lane, `03-alchemy-domain-naming.md`).
- Whether the `beep-effect:.repos/effect-tsgo` commit matches the installed `@effect/tsgo` 0.74.1 byte for byte; the
  rule's behaviour was read from the checkout and its options from the installed `schema.json`.
- The tsgo check was not run to prove that all 61 literal service keys pass today; that they pass is inferred from the
  rule being `error` on `main`.
- The reference checkout `beep-effect:.repos/effect` was not compared with the installed 4.2.0 sources.
- Filter and check annotation call sites (`S.makeFilter`, `S.isPattern` and the like) were not counted.
- `S.Error` (1) and `Layer.span` (1) were counted with ripgrep only; `HttpApiEndpoint.patch` and `.head` have no
  call sites.
- No screen was looked at; nothing here changes what a person sees.
