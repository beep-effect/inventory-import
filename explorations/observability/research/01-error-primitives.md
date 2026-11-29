---
type: Research
title: "Effect 4 error primitives: Cause, Exit, S.Defect, ErrorReporter, Formatter"
description: "What each module is for, the calls an application needs, source-checked idioms and the traps, read from the Effect checkout at ddc5b589c6."
from: explorations/observability
---

# Effect v4 error-analysis primitives, read from source

Source: the Effect checkout (`packages/effect/src/`) at commit `ddc5b589c6`
(2026-11-29). Paths below are relative to that `src/`. Claims marked **[probe]** were also run with bun
against this source tree (throwaway scripts in the session scratchpad, not kept). Everything else is read
from the source. The source's own JSDoc examples use `import { Cause } from "effect"`; the idioms here use
the repo's style (`import * as Cause from "effect/Cause"`, `import * as S from "effect/Schema"`).

---

## 1. Cause (`Cause.ts`, 1915 lines)

**Purpose.** A `Cause<E>` holds the whole reason an effect failed: typed failures, defects and
interruptions, plus per-reason annotations. Keep it intact until you render, report or
serialise it, and collapse it only when you have to.

**v4 data model: flat, no tree.**
- `interface Cause<E> { readonly reasons: ReadonlyArray<Reason<E>> }` (Cause.ts:79-82). There is
  no `Sequential`/`Parallel`/`Then`/`Both`/`Empty` tree as in v3. An empty cause is `reasons.length === 0`
  (`Cause.empty`, :475).
- `type Reason<E> = Fail<E> | Die | Interrupt` (:151):
  - `Fail<E>`, `_tag: "Fail"`, `.error: E` (:375-377)
  - `Die`, `_tag: "Die"`, `.defect: unknown` (:339-341)
  - `Interrupt`, `_tag: "Interrupt"`, `.fiberId: number | undefined` (:403-405). Fiber ids are plain numbers.
- Every reason has `annotations: ReadonlyMap<string, unknown>` and `annotate(ctx: Context<never>, {overwrite?})`
  (`Cause.ReasonProto`, :271-278). The runtime writes `Cause.StackTrace` (:1890) and
  `Cause.InterruptorStackTrace` (:1913) into them. **[probe]** A real `Effect.fail` inside `withSpan` carries
  the key `"effect/Cause/StackTrace"`.
- `Cause` implements `Equal`, and `combine` dedupes reasons by value (:718-721).

### API by job

**Classify**
- `isCause(u)` :100 · `isReason(u)` :119
- `isFailReason` :178 · `isDieReason` :205 · `isInterruptReason` :232 are narrowing predicates over
  `cause.reasons`
- `hasFails` :789 · `hasDies` :897 · `hasInterrupts` :973 · `hasInterruptsOnly` :648 (false for an empty cause)
- `findFail: Cause<E> => Result<Fail<E>, Cause<never>>` :817 (keeps the annotations)
- `findError: Cause<E> => Result<E, Cause<never>>` :845 · `findErrorOption: Cause<E> => Option<E>` :871
- `findDie: => Result<Die, Cause<E>>` :924 · `findDefect: => Result<unknown, Cause<E>>` :951
- `findInterrupt` :999 · `interruptors: => ReadonlySet<number>` :1030 · `filterInterruptors` :1062
- Built-in yieldable error classes, each with an `isX` guard: `NoSuchElementError` :1268, `TimeoutError` :1465,
  `IllegalArgumentError` :1526, `ExceededCapacityError` :1598, `AsyncFiberError` :1691,
  `UnknownError(cause, message?)` :1755 (the original value goes in `Error.cause`). `Done` :1378 is a
  completion signal for streams and queues, not an error.

**Construct and transform**
- `fail(e)` :500 · `die(defect)` :525 · `interrupt(fiberId?)` :546 · `fromReasons(reasons)` :444
- `makeFailReason` :571 · `makeDieReason` :596 · `makeInterruptReason` :622
- `map(cause, f)` touches only `Fail` reasons and keeps the annotations (:683; impl internal/effect.ts:290-306)
- `combine(a, b)` :718

**Render for a log or a person**
- `pretty(cause): string` :1155 is `prettyErrors(cause).map(renderPrettyError).join("\n")`
  (internal/effect.ts:488-489). It renders the stack and an indented `[cause]:` chain.
- `prettyErrors(cause, { includeCauseInStack? }): Array<Error>` :1107 (internal/effect.ts:321-359). It
  gives one fresh `Error` per Fail/Die. An interrupt-only cause gives a single `InterruptError` that lists
  the interrupting fiber ids. An empty cause gives `[]`.
- `squash(cause): unknown` :763 (internal/effect.ts:309-318) returns the first Fail error, else the first
  Die defect, else `Error("All fibers interrupted without error")` or `Error("Empty cause")`. This is what
  `runPromise` and `runSync` throw.

**Annotate**
- `annotate(cause, ctx, {overwrite?})` :1792 · `reasonAnnotations(reason): Context<never>` :1831 ·
  `annotations(cause)` :1866 (merges all reasons, later reasons win)

### Idioms

```ts
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"

// 1. Classify one cause into the three kinds, without losing any of them.
const kinds = (cause: Cause.Cause<unknown>) => ({
  failures: cause.reasons.filter(Cause.isFailReason).map((r) => r.error),
  defects: cause.reasons.filter(Cause.isDieReason).map((r) => r.defect),
  interruptedOnly: Cause.hasInterruptsOnly(cause)
})

// 2. Take the first typed error, else hand the remainder on (findError returns a Result, not an Option).
const firstTyped = <E>(cause: Cause.Cause<E>) => {
  const r = Cause.findError(cause)
  return Result.isSuccess(r) ? r.success : undefined
}

// 3. Log the whole cause: a Cause passed as a log argument becomes the log's `cause`
//    (internal/effect.ts:6766-6777), and every built-in logger renders it with Cause.pretty.
const logged = <A, E, R>(self: Effect.Effect<A, E, R>) =>
  Effect.tapCause(self, (cause) => Effect.logError("import commit failed", cause))

// 4. One Error per reason, for a sink that wants Error objects (this is what the OTLP exporters do).
const toErrors = (cause: Cause.Cause<unknown>) => Cause.prettyErrors(cause, { includeCauseInStack: true })
```

### Traps

- **v3 names that no longer exist** (checked: none is exported from Cause.ts): `failures`, `defects`,
  `isEmpty`, `sequential`, `parallel`, `failureOption`, `dieOption`, `isInterruptedOnly`, `match`,
  `reduce`, `UnknownException`, `RuntimeException`, `NoSuchElementException`, `TimeoutException`.
  Their replacements are the `reasons` array, `find*`, `has*`, and the `*Error` classes.
- **`squash` loses information** (:744 says so). It keeps only the first Fail, so any Die beside a Fail is
  dropped from the result. Interrupt-only and empty causes become generic `Error`s. `makeRunMain` and RPC
  defect replies rely on it (Runtime.ts:295, rpc/RpcServer.ts:375).
- **`String(cause)` is not a rendering.** **[probe]** It gives `Cause([Fail(Tagged),Die(Error: bug)])`:
  tags only, with no fields and no stacks.
- **`prettyErrors` returns new `Error`s, not your instances.** **[probe]** For a `S.TaggedError` the result
  is `instanceof Tagged === false`. Own enumerable keys (`_tag`, `code`) are copied over
  (internal/effect.ts:392-396), but `message` is the original's `message` even when that is `""`
  (internal/effect.ts:407-409). A schema TaggedError with no `message` field therefore renders as `"Tagged: "`.
- **The source of a defect gets lost.** `Effect.catchDefect` (Effect.ts:3583) and `catchCause` (:3523)
  accept any defect. Re-failing with `new X({ cause: Cause.squash(c) })` keeps one value and drops the rest.
- **`Effect.catchReason` is not about Cause reasons.** It handles a nested `reason` field on a tagged error
  (the AiError pattern, Effect.ts:3100-3145). When the cause contains a Die, the handler is skipped and the
  typed errors are turned into defects (Effect.ts:3100-3103; `findRecoverableError` internal/effect.ts:218).

---

## 2. Exit (`Exit.ts`, 1072 lines)

**Purpose.** `Exit<A, E> = Success<A, E> | Failure<A, E>` (Exit.ts:61) is the finished outcome of an effect.
`Failure.cause: Cause<E>` (:159-162). Every Exit is also an `Effect`, so it can be `yield*`ed
(`Exit.Proto extends Effect.Effect<A, E>`, :89).

### API by job

**Inspect, in a finalizer or teardown**
- `isSuccess` :406 · `isFailure` :435 · `hasFails` :466 · `hasDies` :497 · `hasInterrupts` :528
- `match(exit, { onSuccess, onFailure: (cause) => X })` :776
- `getCause: Exit => Option<Cause<E>>` :1035 · `getSuccess` :1005 · `findErrorOption: => Option<E>` :1072
- `findError: => Result<E, Exit>` :708 · `findDefect` :744 · `filterCause` :672 · `filterFailure` :636
  · `filterSuccess` :563 · `filterValue` :601
- Where an Exit reaches you: `Effect.onExit(self, (exit) => …)` (Effect.ts:7577), `onExitIf` (:7618),
  `Effect.exit` (:2514), the release of `Effect.acquireRelease(acquire, (a, exit) => …)` (:7148),
  `Effect.addFinalizer((exit) => …)` (:7340), and `Scope.addFinalizerExit(scope, (exit) => …)` (Scope.ts:364).

**Construct and transform**: `succeed` :223 · `fail` :285 · `die` :317 · `interrupt(fiberId?)` :345 ·
`failCause` :254 · `void` :347 · `map` :818 · `mapError` :858 · `mapBoth` :902 · `asVoid` :941 · `asVoidAll` :973.

### Idioms

```ts
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"

// 1. Roll back on a real failure but not on interruption (the WorkflowEngine pattern,
//    workflow/WorkflowEngine.ts:923, chat/ChatMarkdown.ts:431).
const withRollback = <A, E, R>(self: Effect.Effect<A, E, R>, rollback: Effect.Effect<void>) =>
  Effect.onExit(self, (exit) =>
    Exit.isFailure(exit) && !Cause.hasInterruptsOnly(exit.cause) ? rollback : Effect.void)

// 2. Read the outcome exhaustively inside a teardown.
const describe = (exit: Exit.Exit<unknown, unknown>) =>
  Exit.match(exit, {
    onSuccess: () => "committed",
    onFailure: (cause) => Cause.hasDies(cause) ? "defect" : Cause.hasInterruptsOnly(cause) ? "interrupted" : "failed"
  })

// 3. Resource release that sees the exit.
const conn = Effect.acquireRelease(open, (c, exit) =>
  Exit.isFailure(exit) ? c.abort() : c.close())   // release must be Effect<unknown, never, R2>

// 4. Typed error from an Exit as an Option (the chat/ChatTest.ts:1410 idiom).
const err = (exit: Exit.Exit<unknown, unknown>) => Exit.findErrorOption(exit)
```

### Traps

- The v3 `Exit.isInterrupted`, `causeOption`, `matchEffect`, `zip`, `all` and `getOrElse` are not exported.
  Use `Exit.isFailure(e) && Cause.hasInterruptsOnly(e.cause)` and `Exit.getCause`.
- `Exit.findError` returns a `Result` whose failure side is the **original Exit** (:708), not a Cause.
- The `exit` that `acquireRelease` and `addFinalizer` hand you is typed `Exit<unknown, unknown>`
  (Effect.ts:7150, 7341), so the typed error is not narrowed. Classify it by kind, not by type.

---

## 3. Schema: Defect, ErrorInstance, CauseReason, Cause, Exit (`Schema.ts`)

**Purpose.** These schemas carry failures across a boundary (wire, storage, worker message). Typed errors
travel through **your** error schema. Defects travel through `S.Defect()`, which has a JSON-shaped encoded side.

### API (all functions, all memoised by option key)

- `S.ErrorOptions { includeStack?: boolean (default false); excludeCause?: boolean (default false) }`
  (Schema.ts:9237-9251)
- `S.ErrorInstance(options?)` :9294 accepts only `instanceof Error`. Its JSON codec is `{message, name?, stack?, cause?}`.
- **`S.Defect(options?)` :9366** is `Json.pipe(decodeTo(Unknown, defectFromJson(options)))`, so Type is
  `unknown` and Encoded is `Json` (`interface Defect extends decodeTo<Unknown, typeof Json>` :9319).
  - encode (SchemaTransformation.ts:1314-1346): an `Error` becomes `{ name, message, stack? (only with
    includeStack), cause? (recursively encoded, unless excludeCause) }`. Circular error chains become
    `"[Circular]"`. Any other value goes through `formatJson` and then `JSON.parse`, falling back to
    `Formatter.format` (:1305-1312).
  - decode (:1292-1303, 1349): any JSON object with a string `message` becomes a `new Error(message, {cause})`
    with `name` (if not "Error") and `stack`. Every other JSON value is returned unchanged.
- `S.CauseReason(errorSchema, defectSchema)` :11217. Wire form is `{_tag:"Fail",error} | {_tag:"Die",defect} |
  {_tag:"Interrupt",fiberId: number|undefined}` (:11258-11290).
- `S.Cause(errorSchema, defectSchema)` :11353. Wire form is an array of the reason form (:11374-11381).
  The test pins it: `[{"_tag":"Fail","error":"boom"},{"_tag":"Die","defect":42},{"_tag":"Interrupt","fiberId":7},
  {"_tag":"Interrupt","fiberId":null}]` (test/schema/Schema.test.ts:3511-3524).
- `S.Exit(value, error, defect)` :15466. Wire form is `{_tag:"Success",value} | {_tag:"Failure",cause}` (:15513-15530).
- To get a JSON codec, use `S.toCodecJson(schema)` (:18122), optionally wrapped in
  `S.fromJsonString(…)` (:9831). Cause and Exit are `declareConstructor`s with a `toCodec` link, so you
  need `toCodecJson` before plain JSON.

### Idioms (as Effect's own modules use them)

```ts
import * as S from "effect/Schema"

// 1. A tagged error whose wrapped cause is a defect (cli/CliError.ts:673-676; persistence/Persistence.ts:40-44).
class StoreError extends S.TaggedError<StoreError>()("StoreError", {
  message: S.String,                         // give it a message: reporters and pretty() read `message`
  cause: S.optional(S.Defect())
}) {}

// 2. A Cause as a wire string (http-api/HttpApiClient.ts:1340; HttpApiBuilder.ts:1333).
const CauseJson = S.fromJsonString(S.toCodecJson(S.Cause(StoreError, S.Defect())))
const wire = S.encodeSync(CauseJson)(cause)          // string
const back = S.decodeSync(CauseJson)(wire)           // Cause<StoreError>; Fail.error is a StoreError again

// 3. A stored workflow or activity outcome (workflow/Activity.ts:169; persistence/Persistable.ts:228).
const ExitSchema = S.Exit(S.Void, StoreError, S.Defect())

// 4. Keep stacks for a debug channel only (devtools/DevToolsSchema.ts:54).
const DebugDefect = S.Defect({ includeStack: true })
```

### Traps

- **`S.DefectWithStack` is gone, and `S.Defect` is a function.** Write `S.Defect()` and
  `S.Defect({ includeStack: true })`. Writing `S.Defect` without the call passes the factory, not a schema.
  Also gone: `CauseFromSelf` and `ExitFromSelf`.
- **`S.Cause` and `S.Exit` drop annotations.** Encode keeps only `{_tag, error|defect|fiberId}` (:11279-11288).
  **[probe]** The `effect/Cause/StackTrace` key is gone after a round trip, so the span stack frames of a
  remote failure are not available on the receiving side.
- **The `name` of a decoded defect survives but its class does not.** The result is a plain `Error`.
- The `includeStack: false` default is a security default (:9287). Stacks leak paths.
- `S.TaggedError` instances have `message === ""` unless you declare `message`. **[probe]** That empty
  message shows up in `S.Defect` encoding, `Cause.pretty` and ErrorReporter callbacks.

---

## 4. ErrorReporter (`ErrorReporter.ts`, 603 lines, `@stability unstable` :11)

**Purpose.** An ErrorReporter is a hook that forwards failures to an external sink such as Sentry, a
log line or a metrics counter. It is **separate from Logger and Tracer**: it has its own fiber reference,
and nothing reports to it unless a reporting boundary runs.

### Data model

- `interface ErrorReporter { report({ cause, fiber, timestamp: bigint }): void }` (:80-87). Synchronous,
  returns `void`. It is not an Effect.
- `CurrentErrorReporters: Context.Reference<ReadonlySet<ErrorReporter>>` (:182), defined at
  internal/references.ts:19-22 with default `new Set()`. **With no reporter installed, reporting is a
  no-op** (internal/effect.ts:7114).

### Define: `ErrorReporter.make(callback)` (:131-167)

Callback options: `{ cause: Cause<unknown>; error: Error; attributes: ReadonlyRecord<string, unknown>;
severity: Severity; fiber; timestamp: bigint }` (:132-139). Per call to `report`, `make`:
1. **dedupes**, using one `WeakSet` per reporter instance (:141). A cause object already seen is skipped
   (:145-146), and each **original error object** already seen is skipped (:151-155). The set lives as long
   as the reporter, so it spans runs. **[probe]** Failing twice with the *same* error instance through the
   same reporter reports only the first time. Nesting `withErrorReporting` twice also reports once.
2. **skips `Interrupt` reasons** (:149).
3. handles each Fail/Die reason separately, so **the callback runs once per reason** and gets the *whole*
   cause every time (:147-164). `original` is `reason.error` or `reason.defect`.
4. skips the reason when `isIgnored(original)` (:156).
5. builds `error = causePrettyError(original, reason.annotations)` (:157). That is a **new Error**: name,
   message and stack, the cause chain, own enumerable keys copied, and the stack enriched with the span
   frames from the `StackTrace` annotation (internal/effect.ts:362-405, 443-449). It is not your instance.
6. reads `severity` and `attributes` **only from object errors**. Primitives get `"Info"` and `{}` (:161-162).

### Install: a Layer that writes the Reference

```ts
ErrorReporter.layer(reporters: ReadonlyArray<ErrorReporter | Effect<ErrorReporter, E, R>>,
                    options?: { mergeWithExisting?: boolean }): Layer<never, E, Exclude<R, Scope>>   // :241-265
```
It is built with `Layer.effect(CurrentErrorReporters, …)`. Effectful reporters are resolved when the layer is
built, so a reporter can take a client from the context. By default the layer **replaces** the current set.
`mergeWithExisting: true` adds to it (:257-259). `ErrorReporter.layer([])` turns reporting off
(test/rpc/RpcServer.test.ts:805). The type of `layer` provides `never`, because it is a Reference and not
a service tag, so nothing in `R` asks for it.

### What triggers a report (exhaustive grep of `reportCauseUnsafe`, `withErrorReporting`, `ErrorReporter.report`)

| Trigger | Where | Notes |
|---|---|---|
| `Effect.withErrorReporting(self, { defectsOnly? })` | Effect.ts:4781; impl internal/effect.ts:7080-7105 | `onError(self, cause => reportCauseUnsafe(...))`. The failure still propagates. |
| `ErrorReporter.report(cause): Effect<void>` | ErrorReporter.ts:298-302 | Manual. Use it for "recover, but record that it happened". |
| HTTP server request failure | http/HttpEffect.ts:68, 127, 240-249 | Filters out client errors first (Fail of SchemaError or NoSuchElementError that are not Respondable, :234). |
| HttpApi handler | http-api/HttpApiBuilder.ts:1053 | `Effect.withErrorReporting` around every handler. |
| HttpApi problem-details schema errors (Body/ResponseHeaders) | http-api/HttpApiMiddleware.ts:596 | |
| RPC server request failures and encode defects | rpc/RpcServer.ts:381, 432, 868 | |
| MCP server, AG-UI | ai/McpServer.ts:921, 3407; ai/AgUi.ts:470 | |

**Not a trigger:** a plain `Effect.fail` or `die`, `runFork`, `runPromise`, a fiber dying, `Effect.logError`,
or the end of a span. **[probe]** `Effect.fail(x).pipe(Effect.provide(ErrorReporter.layer([r])))` with no boundary
reports nothing. `makeRunMain` logs the unhandled cause through `Effect.logError` and does **not** call
reporters (Runtime.ts:291-297).

**The `defectsOnly` trap:** it only decides *whether* to report (`if (defectsOnly && !hasDies(cause)) return`,
internal/effect.ts:7115). It then reports the **whole** cause. **[probe]** A cause holding a Fail and a Die,
under `defectsOnly: true`, reports both reasons.

### Annotations an error class can carry (property keys on the error object)

These are string-valued property keys, not symbols:
- `ErrorReporter.ignore = "~effect/ErrorReporter/ignore"` (:414). It counts only when the value is `true`
  (`isIgnored`, :431-432).
- `ErrorReporter.severity = "~effect/ErrorReporter/severity"` (:486). `getSeverity` (:504-509) accepts a value
  in `LogLevel.values` and otherwise falls back to `"Info"`. `Severity = "Fatal"|"Error"|"Warn"|"Info"|"Debug"|"Trace"`
  (LogLevel.ts:90). Note that `values` also contains `"All"` and `"None"` (LogLevel.ts:118), so those slip
  through at runtime.
- `ErrorReporter.attributes = "~effect/ErrorReporter/attributes"` (:571). `getAttributes` returns it as is,
  with no clone and no validation (:599-601).
- `interface Reportable` (:330-352) is merged into the global `Error` (`declare global { interface Error extends
  Reportable {} }`, :354-356), so `override readonly [ErrorReporter.ignore] = true` type-checks on any Error subclass.
- **The default severity is `"Info"` for everything, defects included.** An unannotated `Effect.die(new Error())`
  is reported as Info. **[probe]** `"Error:bug:Info:{}"`.
- Effect's own policy: every 4xx `HttpApiError` sets `ignore = true` (http-api/HttpApiError.ts:55-344). Problem
  classes set `ignore: status < 500` (:631). `HttpApiSchemaError` ignores everything except Body and
  ResponseHeaders (:736-738). `HttpServerError` delegates to its reason (http/HttpServerError.ts:75-77).
- A getter works as well as a field. **[probe]** `get [ErrorReporter.attributes]() { return { code: this.code } }`
  reached the callback as `{"code":2}`.

### Relation to Logger and tracing

- **Logger**: they are independent. Loggers read `CurrentLoggers` and render `cause` with `causePretty`
  (Logger.ts:453 logfmt, :663 structured/JSON; internal/effect.ts:7024 default logger, :6923 pretty logger).
  Reporters never log, and logging never reports. To get both, install both, or have the reporter call
  `console` itself (it is synchronous and has no Effect context).
- **Tracing**: a reporter does not touch spans, but it gets the `fiber` **at the failure point**, so it can
  read the active span and the log annotations. **[probe]**
  `Context.getOption(fiber.context, Tracer.ParentSpan)` gave `"import.commit"`, and
  `fiber.getRef(References.CurrentLogAnnotations)` gave `{importId:"imp-1"}` (Tracer.ts:178, References.ts:193).
  Span failures are recorded separately, by the tracer, when the span ends: OTLP adds an `exception` event per
  `prettyErrors` entry and sets status Error, but interrupt-only causes stay Unset
  (observability/OtlpTracer.ts:433-470). `Logger.tracerLogger` adds `effect.cause` (pretty) to span events
  (internal/effect.ts:7055).
- `Runtime.errorReported` (Runtime.ts:464) is a **different** marker. It silences the `runMain` log, not reporters.

### Idioms

```ts
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as Tracer from "effect/Tracer"

// 1. A class that controls how it is reported.
class RowRejected extends S.TaggedError<RowRejected>()("RowRejected", { message: S.String, row: S.Number }) {
  readonly [ErrorReporter.ignore] = true                    // expected outcome: never page anyone
}
class CommitFailed extends S.TaggedError<CommitFailed>()("CommitFailed", { message: S.String, importId: S.String }) {
  readonly [ErrorReporter.severity] = "Error" as const
  get [ErrorReporter.attributes]() { return { importId: this.importId } }
}

// 2. A reporter (synchronous). Reach the span through the fiber.
const sink = ErrorReporter.make(({ error, severity, attributes, fiber }) => {
  const span = Context.getOption(fiber.context, Tracer.ParentSpan)
  send({ name: error.name, message: error.message, stack: error.stack, severity, attributes,
         traceId: span._tag === "Some" ? span.value.traceId : undefined })
})
const ReporterLive = ErrorReporter.layer([sink])            // Layer<never>; replaces existing reporters

// 3. Add the boundary at the edge you own (HttpApi handlers already have it).
const job = runImport.pipe(Effect.withErrorReporting)

// 4. Recover, but record it.
const tolerant = risky.pipe(Effect.catchCause((cause) =>
  ErrorReporter.report(cause).pipe(Effect.as(fallback))))
```

### Traps (ErrorReporter)

1. No boundary means no report. Providing the layer alone does nothing.
2. Dedupe is per reporter instance, keyed by object identity, for that instance's whole life. A module-level
   singleton error (`const NotFound = new NotFound()`) is reported **once per process** per reporter.
3. The callback's `error` is not your instance (`instanceof` fails). Read `error.name`, the copied own keys, or
   search `cause.reasons` for the original.
4. `defectsOnly` reports the whole cause, Fail reasons included, whenever a Die is present.
5. Severity defaults to `"Info"`, defects included. Map `Die` to a higher severity yourself if you need to
   (check `cause` or the `fiber`, or annotate the classes).
6. Annotations are read only from **object** errors. `Effect.fail("text")` is reported as Info with `{}` and
   message "text".
7. The module is `@stability unstable` (ErrorReporter.ts:11).

---

## 5. Formatter (`Formatter.ts`, 396 lines)

**Purpose.** Formatter turns any value into a safe string for diagnostics: `format` makes readable non-JSON,
and `formatJson` makes valid JSON. Both handle circular values and redact `Redactable` values. The pretty
cause renderer and `S.Defect` both use them internally.

- `format(input, { space?, ignoreToString? }): string` (Formatter.ts:113-200). Strings are JSON-quoted. Class
  instances render as `Ctor({...})`. It calls a custom `toString`, and an Error with a cause becomes
  `"<msg> (cause: <cause>)"` (:177). Circular values become `[Circular]`. Redactable values are redacted (:161).
  It never throws (:136-142). **The output is not JSON.**
- `formatJson(input, { space? }): string` (:310-352). This is `JSON.stringify` with redaction (:319-321), bigint
  rendered as `"123n"`, circular refs dropped (not marked), and Errors without `toJSON` spread to
  `{...enumerable, name, message}` (:328-330). The stack is **not** included. A root value of `undefined`,
  a function or a symbol becomes `"null"`.
- `interface Formatter<Value, Format = string>` (:43) is a type only.

```ts
import * as Formatter from "effect/Formatter"
Formatter.format(value, { space: 2 })     // human diagnostics: safe on cycles, redacts secrets
Formatter.formatJson(errorLike)           // JSON for a log field; Error → {…own keys, name, message}
```

Traps: `format` output fed to `JSON.parse` breaks. `formatJson` **silently drops** circular branches.
Redaction covers only values that implement `Redactable`, such as `Redacted`, so a raw secret string is
printed as is.

---

## 6. `S.Defect()` vs a hand-rolled `cause: S.Unknown` on a tagged error

| | `cause: S.Unknown` | `cause: S.Defect()` (or `S.optional(S.Defect())`) |
|---|---|---|
| Type side | `unknown`, no check | `unknown`, no check (same construction ergonomics) |
| Encoded side | `unknown`. Under `toCodecJson` it becomes a passthrough to `Json` (internal/schema/toCodec.ts:89-90; SchemaAST.ts:5423-5426) | `Json` (Schema.ts:9319, 9372) |
| `Error` instance through `toCodecJson` | **Encode fails**: "Expected JSON value". `isJson` rejects non-plain prototypes (SchemaAST.ts:5342-5351). **[probe]** | `{name, message, cause?}`. The chain is kept recursively and stack only with `includeStack`. **[probe]** `{"name":"Error","message":"boom","cause":{"name":"Error","message":"inner"}}` |
| `S.TaggedError` / class instance as cause | **Encode fails** (same reason). **[probe]** | Encodes as an Error: `{name:"Tagged", message:""}`. **`_tag` and every field are lost.** **[probe]** |
| Plain JSON object `{message, code}` | Passes through intact | Encodes intact, but **decodes as `Error(message)`, dropping `code`** (SchemaTransformation.ts:1295-1303). **[probe]** `code` comes back undefined |
| Plain object without `message`, strings, numbers | Pass through | Pass through (via `formatJson`, so Redacted values are redacted and bigint becomes a string) |
| Circular values | Encode fails | Error chains become `"[Circular]"`, object cycles are dropped by `formatJson` |
| Encoding without `toCodecJson` (in memory, structured clone) | Raw value, so `JSON.stringify(new Error())` gives `"{}"` (standard JS) | The same schema works for JSON, and the RPC/HTTP stacks use it (`rpc/Rpc.ts:1009`, `RpcServer.ts:572`) |

**Conclusion.** `S.Defect()` is the right type for a cause or defect slot that must cross a JSON boundary:
it never fails to encode and it keeps the `message`, `name` and cause chain that a person reads. What it loses
is **identity and structure**: the class, `_tag`, extra fields, the stack (by default) and Cause annotations.
If the wrapped thing is a *known* failure you want to branch on after the boundary, give the slot that
error's own schema, or a `S.Cause(KnownError, S.Defect())`, and do not hide it in `S.Defect`. `S.Unknown`
is fine only for in-memory use. It breaks as soon as `toCodecJson` meets an `Error`.

---

## 7. Job map (quick reference)

| Job | Use | Not |
|---|---|---|
| Classify | `cause.reasons` with `Cause.isFailReason`/`isDieReason`/`isInterruptReason`; `Cause.has*`; `Cause.find*` (Result) | `Cause.squash`, `instanceof` on `prettyErrors` output |
| Render for a log | `Effect.logError("msg", cause)` (a Cause argument becomes the log cause); `Cause.pretty(cause)` | `String(cause)`, `JSON.stringify(cause)` |
| Render for a person | your own words from the *typed* `Fail.error` fields; `Cause.prettyErrors(c)[i].message` as a fallback | stacks, `Cause.pretty` text in UI |
| Serialise across a boundary | `S.toCodecJson(S.Cause(E, S.Defect()))`, `S.Exit(A, E, S.Defect())`, `cause: S.optional(S.Defect())` | `S.Unknown`, expecting annotations or stacks to survive |
| Report to a sink | `ErrorReporter.make` + `ErrorReporter.layer` + a boundary (`withErrorReporting` / `report`); class keys `ignore`/`severity`/`attributes` | expecting `runFork`, logging or spans to report |
| Inspect an Exit in teardown | `Effect.onExit`, `acquireRelease` release, `Scope.addFinalizerExit`; `Exit.isFailure(e) && !Cause.hasInterruptsOnly(e.cause)` | `Exit.isInterrupted` (gone) |
