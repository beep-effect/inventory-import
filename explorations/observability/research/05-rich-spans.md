---
type: Research
title: "Rich spans: Effect.fn's trailing transforms, withSpan and the combinators beside them"
description: "What Effect 4 offers for putting ids, counts and outcomes on spans, checked in the source and by probes, and the spans in this repository where it pays most."
from: explorations/observability
---

# Rich spans

Read-only research, 2026-11-29. Effect 4.1.7: the installed `effect` matches the Effect checkout's
`packages/effect/package.json`. Paths like `Effect.ts:15314` are in the checkout's `packages/effect/src/`. Claims
marked **[probe]** were run with bun against the installed `effect` (a recording `Tracer.make` that keeps each
`NativeSpan`); the helper module in part 3 was also type-checked with the repository's TypeScript 7.0.2 under
`strict` and `exactOptionalPropertyTypes`. The probe scripts live outside the repository and are not part of it.
This worktree has no `node_modules`, so the probes ran against the primary clone's install.

Reading order: part 1 is the API, part 2 the repository (with three findings that change the plan), part 3 the
proposed vocabulary and helpers, then laws, cost and questions.

---

## 1. The primitives, from source

### 1.1 `Effect.fn` and `Effect.fnUntraced`

**Shapes.** `Effect.fn: fn.Traced & { (name: string, options?: SpanOptionsNoTrace): fn.Traced }` (`Effect.ts:15314`).
`Effect.fnUntraced: fn.Untraced` (`Effect.ts:15189`). Both types are overload lists (`fn.Untraced` at
`Effect.ts:10247`, `fn.Traced` at `Effect.ts:12654`). Each list has three heads, each repeated for 0 to 20 trailing
transforms (`a` to `t`; the last ones end at `Effect.ts:15088`):

| Head | Body | Result |
| --- | --- | --- |
| `(body)` | `(this: unassigned, ...args: Args) => Generator<Eff, AEff, never>` | `(...args: Args) => …` |
| `(body)` with a `this: Self` body | same, `this: Self` | `(this: Self, ...args: Args) => …` |
| `({ self }, body)` | `this` bound at creation | `(...args: Args) => …` |

`fn.Traced` also accepts a body that returns an Effect instead of a generator (`| (Eff & Effect<AEff, any, any>)`);
`fn.Untraced` takes generators only. `Effect.fn.Return<A, E, R>` is `Generator<Effect<any, E, R>, A, any>`
(`Effect.ts:10239`), which the repository's `fn-return:check` requires on every generator.

**The trailing transforms.** Transform `a` receives `(Effect<AEff, E, R>, ...args: Args)`, transform `b` receives
`(A, ...args)`, and so on: each gets the previous transform's result and **the function's own arguments, typed**. The
function returns whatever the last transform returns, so a transform may change the success, error and service types
(`Effect.orDie` here removes E). Twenty are typed; the runtime loops over any number (`internal/effect.ts:1464`).

**What `Effect.fn` does at runtime** (`internal/effect.ts:1407-1484`):

1. At definition: if the first argument is a string it is the span name, and the second is the span options, read
   **once** and reused for every call. Then one `new Error()` with `stackTraceLimit = 2` for the definition site
   (`:1415`).
2. At each call: the body is suspended, the transforms run on it **eagerly, with the call's arguments** (`:1464`).
   If the last transform does not return an Effect, that value is returned as is: no span, no stack frame (`:1466`).
3. Otherwise one more `new Error()` for the call site (`:1472`), and the whole piped result runs inside
   `useSpan(name, spanOptions, (span) => provideParentSpan(result, span))` (`:1478`). **Every transform runs inside
   the function's own span**, so `Effect.annotateCurrentSpan` in a transform writes on that span **[probe]**.
4. `Effect.fn(body)` without a name gives the stack frame (named `Effect.fn`) and **no span** **[probe]**.

`Effect.fnUntraced` (`internal/effect.ts:1378`) only suspends the body and applies the transforms: no stack capture,
no span, and `annotateCurrentSpan` inside it writes on **whatever span encloses the call** **[probe]**.
`Effect.fnUntracedEager` (`Effect.ts:17281`) runs synchronous steps at once.

**Attributes from the arguments.** The options object of `Effect.fn("name", { attributes })` is static: there is no
function form, so an attribute that depends on an argument cannot go there. Two working forms:

```ts
// A. One span from Effect.fn; attributes from the arguments in a trailing transform. [probe]
const commit = Effect.fn("Imports.commit")(
  function* (write: ConfirmWrite): Effect.fn.Return<Confirmed, D1Error> { /* … */ },
  (effect, write) => effect.pipe(Effect.tap(() => Effect.annotateCurrentSpan("import.id", write.draft)))
)
// B. One span from withSpan's function form on an untraced body. [probe]
const commit = Effect.fnUntraced(
  function* (write: ConfirmWrite): Effect.fn.Return<Confirmed, D1Error> { /* … */ },
  Effect.withSpan("Imports.commit", (write) => ({ attributes: { "import.id": write.draft } }))
)
```

The surprise is B: `Effect.withSpan`'s data-last form accepts `options | ((...args: NoInfer<Args>) => options)` and
returns `(self, ...args) => Effect` (`Effect.ts:9076`, `internal/effect.ts:6345-6371`): it is built to sit in a
trailing-transform slot, and `Args` is inferred from the body **[probe, type-checked]**. Do not combine the two:
`Effect.fn("Outer")(body, Effect.withSpan("Inner", …))` makes two spans, `Inner` a child of `Outer` **[probe]**.
Form A is the one to standardise on: the name stays where every reader and the existing tests look for it, and a
failure annotated in a transform is still on the same span.

**Cost [probe]**, 200,000 calls each, bun, native tracer, nothing exported:

| Form | µs per call |
| --- | --- |
| `Effect.fnUntraced` | 0.23 |
| `Effect.fn("A")` | 2.31 |
| `Effect.fn("A")` with `Error.stackTraceLimit = 0` | 1.98 |
| `Effect.fnUntraced` + `Effect.withSpan(name, args => …)` | 2.48 |
| `Effect.fn("D")` + an annotate transform | 2.74 |

The span is the cost (about 2 µs: a `NativeSpan`, random hex ids, the clock); the two stack captures add about 0.3 µs;
an annotation adds about 0.4 µs. Nothing here matters per request; it matters in a loop over rows.

### 1.2 The span combinators

| Name | Signature (abridged) | What it does | Source |
| --- | --- | --- | --- |
| `withSpan` | `(name, options? \| (…args) => options, traceOptions?)`, or data-first `(self, name, SpanOptions?)` | a child span around `self`, ended on exit, installed as parent | `Effect.ts:9076` |
| `withSpanScoped` | `(name, SpanOptions?)` | same, ended when the `Scope` closes; adds `Scope` to R | `Effect.ts:9118` |
| `useSpan` | `(name, options?, (span) => Effect)` | a span ended on exit, handed to you, **not** installed as parent | `Effect.ts:9051` |
| `makeSpan` | `(name, SpanOptionsNoTrace?) => Effect<Span>` | a span nobody ends or installs **[probe: left open]** | `Effect.ts:8990` |
| `makeSpanScoped` | `(name, options?) => Effect<Span, never, Scope>` | ended by the scope, not installed | `Effect.ts:9021` |
| `withParentSpan` | `(AnySpan, TraceOptions?)` | installs a local or external span as parent | `Effect.ts:9153` |
| `linkSpans` | `(span \| spans, attributes?)` | links added to every span **created inside** | `Effect.ts:8952` |
| `annotateSpans` | `(key, value)` or `(record)` | attributes for every span **created inside**, not the current one **[probe]** | `Effect.ts:8736` |
| `annotateCurrentSpan` | `(key, value)` or `(record) => Effect<void>` | writes on the current local span; no-op with none, an `ExternalSpan`, or an ended span **[probe]** | `Effect.ts:8784` |
| `currentSpan` | `Effect<Span, NoSuchElementError>` | the local span; fails on none or external | `Effect.ts:8816` |
| `currentParentSpan` | `Effect<AnySpan, NoSuchElementError>` | local or external | `Effect.ts:8847` |
| `spanAnnotations`, `spanLinks` | `Effect<…>` | read what `annotateSpans`/`linkSpans` set | `Effect.ts:8874`, `:8902` |
| `withTracer`, `withTracerEnabled`, `withTracerTiming` | `(value)` | swap the tracer; `false` makes no-op spans that skip the tracer **[probe]**; timing off gives start 0 | `Effect.ts:8649-8704` |

`Tracer.externalSpan` (`Tracer.ts:531`) wraps a propagated `traceId`/`spanId`. A `Span` has `attribute(key, value)`,
`event(name, time, attributes?)`, `addLinks`, `end`; after `end` all four are ignored **[probe]** (`Tracer.ts:402`,
`NativeSpan` at `Tracer.ts:714`).

### 1.3 `SpanOptions`

`SpanOptionsNoTrace` (`Tracer.ts:274`): `attributes?: Record<string, unknown>`, `links?: ReadonlyArray<SpanLink>`,
`parent?: AnySpan`, `root?: boolean` (no parent at all **[probe]**), `annotations?: Context` (where
`Tracer.DisablePropagation` goes), `kind?: "internal" | "server" | "client" | "producer" | "consumer"` (default
`internal`), `sampled?: boolean`, `level?: LogLevel`. `SpanOptions` adds `TraceOptions`:
`captureStackTrace?: boolean | LazyArg<string | undefined>` (`Tracer.ts:263`, `:319`). **`Effect.fn` takes only
`SpanOptionsNoTrace`**: its stack capture is fixed, and only `Error.stackTraceLimit = 0` turns it off.

How a span is made (`makeSpanUnsafe`, `internal/effect.ts:6115-6180`): tracer disabled means a no-op span; parent is
`options.parent`, else none when `root`, else the fiber's span; `links` are the context's `TracerSpanLinks` plus
`options.links`; **sampled** is `options.sampled`, else `false` under an unsampled parent, else whether `level`
(default `CurrentTraceLevel`, `Info`) reaches `MinimumTraceLevel` (default `All`) (`:6166`); then the context's
`TracerSpanAnnotations` are written, then `options.attributes`. A span at `level: "Debug"` under
`MinimumTraceLevel: "Info"` is created with `sampled: false` **[probe]**, and `OtlpTracer` never exports an
unsampled span (`observability/OtlpTracer.ts:126`).

### 1.4 How an exit ends a span

`NativeSpan.end(time, exit)` only stores the exit. What a collector sees is decided by `OtlpTracer`'s
`makeOtlpSpan` (`observability/OtlpTracer.ts:414-503`):

| Exit | OTLP status | Extra |
| --- | --- | --- |
| Success | `Unset` | none |
| Interrupts only | `Unset` | attribute `effect.fiber.interrupted = true` |
| Any `Fail` or `Die` | `Error`, message of the first error | one `exception` event **per reason**: `exception.type`, `exception.message`, `exception.stacktrace` |

So **a typed failure and a defect look the same** (status `Error`); only `exception.type` differs. What it holds
**[probe, `Cause.prettyErrors`]**: a `Schema.TaggedError` gives `type` = its tag and `message` = `""` (its fields are
not written); one with a `message` getter gives that text; `Effect.die("boom")` gives `Error`/`boom`; **a plain
object in the failure channel is JSON-formatted into the message** (`internal/effect.ts:399`): a failure value that
carries row content would put it on the span. The serializer writes `droppedAttributesCount: 0` and never truncates.

The HTTP server span is different: `HttpMiddleware`'s tracer fails it only for a 5xx or an interrupt, "OpenTelemetry
only treats 5xx responses as server span errors" (`http/HttpMiddleware.ts:347`). The `Effect.fn` spans inside a 403
or 409 still end `Error`.

### 1.5 Logs as span events

`Logger.tracerLogger` (`Logger.ts:1051`, `internal/effect.ts:7043`) writes each log line as an event on the fiber's
span, with the log annotations plus `effect.fiberId`, `effect.logLevel` and `effect.cause` **[probe]**. It is in the
default logger set (`CurrentLoggers` defaults to `{defaultLogger, tracerLogger}`, `internal/effect.ts:6666`). A
`Logger.layer([...])` **replaces** the set unless `{ mergeWithExisting: true }` (`Logger.ts:1084-1100`).

### 1.6 The combinators beside them, from the same transform slot

All of these are pipeable, so they go in the same `(effect, ...args) => effect.pipe(…)` slot:

| Name | Use for a rich span | Source |
| --- | --- | --- |
| `Effect.tap(f)` then `annotateCurrentSpan` | counts known only after the body (rows written, total) **[probe]** | `Effect.ts:2352` |
| `Effect.onExit(f)` | an outcome word on every ending, failure and interrupt included **[probe]** | `Effect.ts:7577` |
| `tapError`, `tapCause`, `tapDefect`, `onError` | the same, for failures only | `Effect.ts:4026`, `:4135`, `:4268`, `:7421` |
| `annotateLogs(record)`, `annotateLogsScoped` | the same ids on every log line inside (and on span events, where `tracerLogger` runs) | `Effect.ts:15700`, `:15774` |
| `withLogSpan(label)` | a `label=Nms` duration on log lines; not a tracing span | `Effect.ts:15815` |
| `track(metric, exit => input)`, `trackSuccesses`, `trackErrors`, `trackDefects`, `trackDuration` | a metric from the same place; `trackDuration` takes a `Duration` | `Effect.ts:15879-16183` |
| `withErrorReporting({ defectsOnly })` | sends the cause to the `ErrorReporter`s, not to the span | `Effect.ts:4781`, `internal/effect.ts:7080` |
| `Metric.withAttributes`, `Metric.CurrentMetricAttributes` | metric labels, static or from context | `Metric.ts:3088`, `:1623` |
| `timeout`, `timeoutOrElse` | a timed-out span ends as a failure (`Error`); name the timeout in `error.type` | `Effect.ts:4948` |

`Effect.ignore({ log, message })` (`Effect.ts:4610`) logs as it ignores, which with `tracerLogger` would also leave an
event. Concurrency options carry no telemetry.

### 1.7 References that shape tracing

| Reference | Effect | Source |
| --- | --- | --- |
| `References.TracerEnabled` | off: every span is a no-op | `References.ts:404` |
| `References.TracerSpanAnnotations` | attributes written on **every span created** in scope **[probe]**; what `annotateSpans` updates | `References.ts:459` |
| `References.TracerSpanLinks` | links added to every span created; what `linkSpans` updates | `References.ts:519` |
| `References.TracerTimingEnabled` | start and end times from the clock, or 0 | `References.ts:563` |
| `References.CurrentTraceLevel` | the `level` of a span that names none (`Info`) | `Tracer.ts:600`, re-exported |
| `References.MinimumTraceLevel` | below it a span is unsampled, so not exported (`All`) **[probe]** | `Tracer.ts:630` |
| `Tracer.DisablePropagation` | in `options.annotations`: a no-op span its children skip as a parent | `Tracer.ts:576` |
| `HttpMiddleware.TracerHeaderFilter`, `UrlParams.CurrentRedactedNames` | which headers and query values reach HTTP spans | `http/HttpMiddleware.ts:205`, `http/UrlParams.ts:659` |

There is no span-name prefix reference. A sampler exists only on `OtlpTracer` (`sampler: { ratio, parentBased }`,
`observability/OtlpTracer.ts:72-84`).

---

## 2. This repository

### 2.1 How spans are written today

Counted in `apps/` and `packages/` (`.ts`/`.tsx`, tests and `packages/tooling` excluded): **229** named
`Effect.fn("…")`, 26 unnamed `Effect.fn(function*`, 113 `Effect.fnUntraced`, 5 `Effect.withSpan`. Trailing
transforms are already common, as `}, Effect.orDie)` (about 16 sites in `catalog/host/src/internal/`) and
`Effect.mapError(parseError)` in `Xlsx.ts`; none sets an attribute.

The naming convention in use is three conventions, one per layer:

| Pattern | Count | Where | Example |
| --- | --- | --- | --- |
| `Service.method` (PascalCase, camelCase) | 131 | host adapters, drivers, services | `Imports.commit`, `Items.page`, `D1` |
| `group.endpoint` (both lowercase) | 50 | contract handlers; `imports.*` alone is 26 | `imports.confirmChecked`, `people.list` |
| `Aggregate.Block` (both PascalCase) | 37 | domain commands and transitions | `Import.ConfirmImport`, `Allowance.TakeCall` |
| no dot | 10 | | `Identity` (2), `SameOrigin`, `requireRole`, `readCsv`, `readXlsx`, `readSpreadsheet`, `Name`, `makeDrainableWorker`, `columnsAtOf` |
| two dots | 1 | | `Usage.Session.verdictOn` |

20 names occur more than once, mostly a live service and its test or off layer (`Members.findById` 4,
`BetterAuth.handle` 4, `OpenRouter.generateObject` 3); 11 named spans sit in `*.test-layer.ts` files. The handler and
the host share words in different case (`imports.commit` calls `Imports.commit`), so a search for `commit` finds
both, and the case is the only sign of the layer. The standard asks for `Effect.fn("Service.method")`
(`docs/standards/config-and-logs.md`, "Traces"); the skill says `Effect.fn("Namespace.name")` or `fnUntraced` for hot
paths (`.claude/skills/effect-first-development/SKILL.md` rule 17). Nothing checks either.

Attribute keys in use: `organization.id`, `actor.id`, `actor.role` (`packages/kernel/src/SessionLookup.port.ts:80-82`,
put on every span and log line of a request by `annotateSpans`/`annotateLogs` in
`packages/access/host/src/SessionIdentity.adapter.ts:59-63`, asserted by `apps/inventory/test/server/Spans.test.ts`),
`auth.endpoint`, `http.method`, `http.status`, `auth.signedIn`
(`drivers/better-auth/src/BetterAuth.service.ts:115-131`),
`ai.model` (`drivers/openrouter/src/OpenRouter.service.ts:104`), `db.batch.size` (`drivers/d1/src/D1.service.ts:153`),
`agent.name`, `agent.maxRole` (`kernel/src/Agent.context.ts:40`). Three are not OpenTelemetry's names (`http.method`,
`http.status`, `db.batch.size`); `auth.signedIn` is the only camelCase key.

### 2.2 Three findings that change the plan

1. **The search text a person types reaches the trace.** `GET /api/v1/items?…&search=steel bracket` puts the query
   on the HTTP server span as `url.query` and inside `url.full` (`http/internal/tracing.ts:26-29`, called from
   `http/HttpMiddleware.ts:358-363`); only `UrlParams.CurrentRedactedNames` is redacted, and its default holds cloud
   signature names only. The repository sets no redacted names (`rg CurrentRedactedNames` finds none), while
   `ItemStore.adapter.ts:421` says "a word a person typed is theirs, and stays out of the logs". With `["search",
   "filters"]` added, `redactUrl` writes `search=REDACTED&filters=REDACTED` **[probe]**. The same server span gets
   `user_agent.original` and, where the request has one, `client.address` (`HttpMiddleware.ts:367-371`), both person
   data. Seen in the source, not in a live trace of this app.
2. **Log lines are not span events in the site Worker.** `Observability.layer.ts:46` and `Telemetry.layer.ts:129` call
   `Logger.layer([...])` without `mergeWithExisting`, which drops `tracerLogger` (1.5). OTLP log records still carry
   the trace and span ids, so a backend can join them; a trace view alone shows no log lines.
3. **Some of the rich data already exists one level down.** The installed `@effect/sql-d1` gives every batch a client
   span `BATCH` with `db.system.name = "sqlite"`, `db.operation.name = "BATCH"`, `db.operation.batch.size` and
   `db.query.text` (placeholders, not values) (`@effect/sql-d1/src/D1Client.ts:30-33,147-205`), so the audit's "D1
   batch members skip this" holds for per-statement spans only. It reads no `meta`, so rows read and written are
   lost. `@effect/ai-openrouter` writes `gen_ai.request.model`, `gen_ai.usage.input_tokens` and `output_tokens` on
   each attempt's `LanguageModel.generateObject` span through `addGenAIAnnotations`
   (`OpenRouterLanguageModel.ts:1790-1829`, `ai/Telemetry.ts:494`). The ids of the actor and organization are already
   on every span of a request. So the rich spans below add **what the step knows**: import ids, counts, results.

### 2.3 The spans where attributes pay most

Each uses the helpers of part 3 (`Span.before`, `Span.after`, `Span.outcome`), in the transform slot, keeping the
existing `Effect.orDie`. Prefixes: OTel semantic-convention names where one exists (`db.*`, `gen_ai.*`, `http.*`,
`error.type`); otherwise a domain prefix (`import.`, `upload.`, `items.`, `auth.`) or `app.` for cross-cutting words.
**Person data** is marked ⚠. The snippets are written against the repository's types but **not compiled in it**.

1. **`Imports.commit`** (`catalog/host/src/internal/importConfirm.ts:254`). The confirm's write. Today: no attribute,
   and the three nothing-written results end green under the same name.
   ```ts
   }, (effect, write) => effect.pipe(Effect.orDie,
     Span.before({ "import.id": write.draft, "import.revision": write.expected,
       "import.rows": write.plan.rows.length,
       "import.rows.created": countOf(write.plan.rows, "ready"),
       "import.rows.updated": countOf(write.plan.rows, "update"),
       "import.rows.already": countOf(write.plan.rows, "already"),
       "import.rows.not_imported": countOf(write.plan.rows, "notImported") }),
     Span.after((done) => ({ "import.result": done.kind })),
     Span.outcome((done: Confirmed) => done.kind !== "confirmed")))
   ```
   `countOf` is `A.filter(rows, PlannedRow.guards[status]).length`. Not `write.fileName` ⚠.
2. **`Imports.takeBack`** (`importTakeBack.ts:154`): `import.id` = `write.draft`, `import.take_back.confirms` =
   `write.confirms.length`; after, `import.result` = `tookBack` or `nothingInForce`; outcome refused on
   `nothingInForce`.
3. **`imports.confirmChecked`** (`catalog/domain/src/Import/Imports.handler.ts:759`), the handler's judgement and
   retry: `import.id` = `id`, `import.revision` = `payload.revision`, `app.retry.left` = `triesLeft`; `Span.outcome()`
   writes `error.type` = `DraftMoved`, `RevisionAhead`, `AcceptsTakenBack`, `DraftBusy` or `AlreadyImported`. A
   recursion on `itemsChanged` makes a child span per retry, so the trace shows each attempt.
4. **`imports.reviewOf`** (`Imports.handler.ts:515`), the pure review on the server: after,
   `import.review.rows`, `.needs`, `.decision`, `.cannot`, `.ready` from `current.counts`, and
   `import.review.fixed_cells` from `current.fixed.cells`. The five screen words are the ones the counts should be
   named for (CLAUDE.md, "The outcomes"); which count maps to which word is Benjamin's (question 2).
5. **`Imports.beginUpload`** (`internal/importUploads.ts:66`): before, `upload.rows` = `counts.rowCount`,
   `upload.chunks` = `counts.chunkCount`; after, `import.id` from the `Result`'s success;
   `Span.outcome(Result.isFailure)` so a `FileProblem` (headings too long) reads `refused`. Not `head.fileName` ⚠.
6. **`Imports.putChunk`** (`importUploads.ts:112`): before, `import.id` = `upload.id`, `upload.seq` = `seq`,
   `upload.rows` = `rows.length`; in the body, `upload.chars` = `json.length` (it is computed there, beside the 2 MB
   check); `Span.outcome(Result.isFailure)`.
7. **`Imports.finishUpload`** (`importUploads.ts:190`): `import.id`, `import.review.needs` = `needsAtStart`; after,
   `import.result` = `finished` or `gone` from the boolean.
8. **`D1.batch`** (`drivers/d1/src/D1.service.ts:153`). Rename `db.batch.size` to `db.operation.batch.size` and keep
   the kind `internal` (the driver's `BATCH` child is the client span); after, `db.response.returned_rows` = the sum
   of the answers' lengths. The step that pays most needs a design change:
   a `name` on `D1.statement` (`insertItems`, `closeDraft`), joined into `db.query.summary`
   (`"insertBatch closeDraft insertItems×3"`), so a slow confirm names its slow part. In a pipe, the annotation must
   come **before** `Effect.withSpan` so it runs inside it.
9. **`D1.run`** (`D1.service.ts:222`): the same summary for its one statement, and `db.response.returned_rows`.
10. **`OpenRouter.generateObject`** (`drivers/openrouter/src/OpenRouter.service.ts:100`): rename `ai.model` to
    `gen_ai.request.model`; after, from `answer.answered`: `gen_ai.response.model` = `model`, `app.ai.fallback` =
    `fallback`, `gen_ai.usage.input_tokens`/`output_tokens` (the final answer's, where the child spans hold each
    attempt's), `app.ai.cost_micro_usd` from `usage.costMicroUsd` when present. Tokens and cost are dropped today at
    `catalog/host/src/Answerer.adapter.ts:37`; on the span they survive without a schema change. Never the prompt or
    the provider's error text ⚠ (both can quote row content; `plan.ts:99` logs 300 characters of the latter).
11. **`Model.ask`** (`catalog/host/src/Answerer.adapter.ts:64`): before, `app.ai.prompt` = `options.name` (a fixed
    prompt name such as the column matcher's, low-cardinality); after, `app.ai.answered_by` from `answeredBy`.
12. **`ModelAllowance.take`** (`apps/inventory/src/server/Models.service.ts:217`): before, `app.ai.purpose` =
    `purpose`; `Span.outcome((answer: AllowanceAnswer) => answer.kind === "usedUp")` so a day used up reads
    `refused` instead of an unmarked success (audit opportunity 18). Place `Span.outcome` before `Effect.scoped`, so
    it reads the answer.
13. **`SessionLookup.verdictOf`** (`packages/access/host/src/SessionLookup.adapter.ts:41`): keeps its ids; add
    `Span.outcome()`, so `NotSignedIn` is `error.type` (the page-member mismatch and a missing session are told apart
    only by its `reason` text, which stays off the span; question 4).
14. **`BetterAuth.handle`** (`drivers/better-auth/src/BetterAuth.service.ts:112`): rename `http.method` to
    `http.request.method` and `http.status` to `http.response.status_code`; `auth.signedIn` to `auth.signed_in`.
    `auth.endpoint` is already the path under the base path, not the URL.
15. **`Items.page`** and **`Items.searchPlan`** (`catalog/host/src/ItemStore.adapter.ts:429`, `:415`): before,
    `items.filters` = `query.filters.length`, `items.sorts` = `query.sorting.length`, `items.page` = `query.page`,
    `items.per_page` = `query.perPage`; after, `items.total` and `db.response.returned_rows` = `data.length`. In
    `searchPlan`, `items.search.words` = `words.length` and `items.search.close` = the count it already logs. The
    words themselves never ⚠, and finding 1 is fixed first, or these counts sit beside the words.

Not chosen, and why: the 85 domain-rule spans in `catalog/domain` are pure and fast, the place for `fnUntraced` or a
`Debug` level, not attributes; `SignIn.guard` already logs its refusal with origin headers and needs only
`Span.outcome((answer) => O.isSome(answer))`.

---

## 3. A house vocabulary and three helpers

**The vocabulary** is one registry value, so it fits the `vocab` kind (`laws block-files`: "a vocabulary, as one
registry value", held by `kernel` and `library`). Keys are written out once; `Span.SpanAttributes` makes any other
key a type error **[type-checked: a `@ts-expect-error` on `"import.row"` holds]**. Abridged: the keys 2.3 uses
and this list lacks (`import.take_back.confirms`, `import.review.rows`, `.decision`, `.fixed_cells`, `app.ai.prompt`,
`app.ai.answered_by`, `items.search.close`) join it the same way.

```ts
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import { LiteralKit } from "@beep/schema/LiteralKit"

/** Every attribute key a span of ours may carry: OpenTelemetry's name where one exists. Never row content. */
export const SpanKey = LiteralKit([
  "organization.id", "actor.id", "actor.role",
  "import.id", "import.revision", "import.result", "import.rows", "import.rows.created", "import.rows.updated",
  "import.rows.already", "import.rows.not_imported", "import.review.needs", "import.review.cannot",
  "import.review.ready", "upload.seq", "upload.rows", "upload.chunks", "upload.chars",
  "app.outcome", "app.retry.left", "error.type",
  "db.operation.batch.size", "db.query.summary", "db.response.returned_rows",
  "gen_ai.request.model", "gen_ai.response.model", "gen_ai.usage.input_tokens", "gen_ai.usage.output_tokens",
  "app.ai.purpose", "app.ai.fallback", "app.ai.cost_micro_usd",
  "items.filters", "items.sorts", "items.page", "items.per_page", "items.total", "items.search.words",
  "auth.endpoint", "auth.signed_in", "http.request.method", "http.response.status_code"
]).annotate({ identifier: "SpanKey", description: "The attribute keys a span may carry; never row content" })
export type SpanKey = typeof SpanKey.Type

/** An attribute value OTLP keeps typed: a string, a finite number or a boolean. */
export const SpanValue = S.Union([S.String, S.Finite, S.Boolean])
export type SpanValue = typeof SpanValue.Type
export type SpanAttributes = { readonly [K in SpanKey]?: SpanValue }

/** How a span's work ended, in one word. */
export const Outcome = LiteralKit(["ok", "refused", "defect", "interrupted"]).annotate({ identifier: "Outcome" })
```

**The helpers**, each `(…) => <A, E, R>(self) => Effect<A, E, R>`, so they keep every type and go in any pipe:

```ts
/** Writes `attributes` on the current span before `self` runs, so they are there however it ends. */
export const before =
  (attributes: SpanAttributes) =>
  <A, E, R>(self: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    Effect.andThen(Effect.annotateCurrentSpan(attributes), self)

/** Writes what only the answer knows (counts, a result kind) after `self` succeeds. */
export const after =
  <A>(f: (a: A) => SpanAttributes) =>
  <E, R>(self: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    Effect.tap(self, (a) => Effect.annotateCurrentSpan(f(a)))

const tagOf = (u: unknown): string => (P.hasProperty(u, "_tag") && P.isString(u._tag) ? u._tag : "unknown")

/** `app.outcome` on every ending; a typed failure's tag as `error.type`, never its message. */
export const outcome: {
  (): <A, E, R>(self: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
  <A>(refusal: (a: A) => boolean): <E, R>(self: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
} =
  (refusal?: (a: unknown) => boolean) =>
  <A, E, R>(self: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    Effect.onExit(self, (exit) =>
      Effect.annotateCurrentSpan(
        Exit.match(exit, {
          onSuccess: (a): SpanAttributes => ({
            "app.outcome": refusal !== undefined && refusal(a) ? "refused" : "ok"
          }),
          onFailure: (cause): SpanAttributes =>
            Cause.hasInterruptsOnly(cause)
              ? { "app.outcome": "interrupted" }
              : Cause.hasDies(cause)
                ? { "app.outcome": "defect", "error.type": "defect" }
                : { "app.outcome": "refused", "error.type": tagOf(Cause.squash(cause)) }
        })
      )
    )
```

**In the owner's shape [probe, type-checked]**, on a stand-in for `Imports.commit`:

```ts
export const commit = Effect.fn("Imports.commit")(
  function* (write: Write): Effect.fn.Return<Confirmed, DraftMoved> { /* … */ },
  (effect, write) =>
    effect.pipe(
      Span.before({ "import.id": write.draft, "import.rows": write.rows.length,
        "import.rows.created": count(write.rows, "ready"),
        "import.rows.not_imported": count(write.rows, "notImported") }),
      Span.after((done) => ({ "import.result": done.kind })),
      Span.outcome((done) => done.kind !== "confirmed")
    )
)
// commit(...) : Effect.Effect<Confirmed, DraftMoved>, unchanged by the transform.
```

Recorded spans: three rows ready and one not → `{"import.id":"imp_1","import.rows":3,"import.rows.created":2,
"import.rows.not_imported":1,"import.result":"confirmed","app.outcome":"ok"}`; a `closed` result →
`"import.result":"closed","app.outcome":"refused"`; a `DraftMoved` failure → the `before` attributes kept, no
`import.result`, `"app.outcome":"refused","error.type":"DraftMoved"`; `Effect.orDie` placed before `Span.outcome` →
`"app.outcome":"defect"`. **The order in the pipe decides the word**: put `outcome` after `orDie` so it says what the
caller gets. `before` builds its record when the function is called, before the effect runs: cheap for counts over
a plan, but not free in a loop over rows.

**Where it lives** (question 1): the drivers (`@beep/d1`, `@beep/openrouter`, `@beep/better-auth`) import no
`@inventory/kernel` today, so the helpers and the OTel keys fit a foundation library, and the `import.*`/`items.*`
keys the kernel's vocabulary, or the drivers keep their semconv strings and the vocabulary covers the app's layers.
Metric labels should be a **subset** kit (`MetricLabel`: `app.outcome`, `error.type`, `app.ai.purpose`,
`import.result`, `http.route`), so an id can never become a label by type.

---

## 4. What a law can hold, and what stays judgement

AST laws (the shape laws already walk `Effect.fn` calls, `internal/shapesCode.ts:802`):

| Law | Holds | How |
| --- | --- | --- |
| `span-names` | every `Effect.fn("…")` name matches its layer's form, with a ledger of today's 11 outliers that only shrinks | the string literal and the file's kind (host, handler, block) |
| `span-names-unique` | no two production spans share a name, test layers aside | literal set across files |
| `span-keys` | no `Effect.annotateCurrentSpan`, `annotateSpans` or `withSpan({ attributes })` outside the vocabulary's helpers | callee match; the type then holds the keys |
| `span-twice` | no `Effect.withSpan` as a transform of a named `Effect.fn` | argument position |
| `logger-merge` | a `Logger.layer` in `src/server` passes `mergeWithExisting` or lists `Logger.tracerLogger` | call shape |
| `redacted-params` | the server's layer provides `UrlParams.CurrentRedactedNames` with every query field a contract marks as typed by a person | needs a marker on the contract field: a design step |

A test, not a law: that the top spans carry their keys (`Spans.test.ts` already records spans through a
`Tracer.make`; one case per span: "`Imports.commit` carries `import.id` and the four counts, and they add up to
`import.rows`"). Judgement, for review: which spans earn attributes, which value is person data (a file name, a SKU,
a search word, an error's text), what counts as a refusal, and whether a key is bounded enough to be a metric label.

---

## 5. Cost on Workers

- **Serializer limits: none.** `OtlpResource.entriesToAttributes` writes every attribute; `unknownToAttributeValue`
  keeps strings, numbers, booleans and arrays typed and formats anything else as a string
  (`observability/OtlpResource.ts:170-236`); `droppedAttributesCount` is always 0. The OTel SDK defaults (128
  attributes and 128 events a span) are not applied. Limits come from the collector or backend: Grafana Tempo
  truncates long attribute values (I recall about 2 KB by default; not verified), most backends cap fields per
  span in the hundreds. The keys above are short scalars, about 50 bytes each in OTLP JSON.
- **CPU**: about 0.4 µs an annotation and 2 µs a span **[probe]**, against a request in milliseconds. JSON encoding
  happens at export, after the answer, under `waitUntil` (audit 04).
- **Spans versus metrics.** On a span, a high-cardinality value (an import id, a revision) is the point and costs
  only bytes, plus index size if the backend indexes it. On a metric, every distinct attribute set is its own series:
  `Metric` keys its registry by the full set (`Metric.ts:1745-1752`, `makeKey` at `:3698`) and keeps each entry for
  the isolate's life, re-exported at every interval, already multiplied by the per-isolate `service.instance.id`
  (audit 04). An `import.id` label would grow the registry by one series per import per isolate. Hence the
  `MetricLabel` subset; `organization.id` on metrics is bounded by the number of tenants, which is a decision
  (question 6).
- **Sampling**: nothing samples today. Putting the domain-rule spans at `level: "Debug"` and
  `MinimumTraceLevel: "Info"` in production keeps their 2 µs and drops their export, without touching the code that
  reads them in development.

---

## 6. Questions only Benjamin can answer

1. Where the vocabulary lives: one foundation library the drivers may import, or the kernel for the app's keys with
   the drivers keeping OTel's strings inline.
2. The span names of the review's counts: the five screen words (Ready, Needs a decision, Cannot import, Left out,
   Already there) or the code's fields (`needs`, `decision`, `cannot`, `ready`). And whether a span name convention
   is one form for all layers or the three in use.
3. Whether expected refusals (a 403, `DraftMoved`, an allowance used up) should end a span `Error` at all. Effect
   decides the status in `OtlpTracer`; turning them into successes with `app.outcome = refused` would change the
   handlers' error channel, which is the product's.
4. Whether `NotSignedIn`'s two causes (no session, another member's page) deserve their own tags, so a span can tell
   them apart without the reason text.
5. Whether `client.address` and `user_agent.original` may stay on the server span, and whether `search` and
   `filters` are redacted from `url.query` (finding 1: recommended).
6. Whether metrics may carry `organization.id`.

## 7. Not verified

A live trace of this app with the changes; the snippets in 2.3 against the repository's compiler and its Effect
language-service rules (only the helper module and the stand-in were type-checked); whether
`request.remoteAddress` is set under the Workers handler; Tempo's and the production collector's attribute limits;
that `@effect/ai-openrouter` writes no prompt text without a `CurrentSpanTransformer`.
