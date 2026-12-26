# Observability in this repository


How failures, logs and telemetry are written here, on top of the copied skill. The rules, each with its check, are in
`docs/standards/errors.md` and `docs/standards/config-and-logs.md`; this file is the how-to. Its failure half is
whole, as `goals/failures-said` built it and read against the code on 2026-11-29; `goals/rich-telemetry` adds the
telemetry half, a section per step as the step lands. Every API named here was read in the installed source
(`node_modules/effect/src`), Effect 4.

## A cause on a screen

A cause is kept whole until it is said. `Cause.squash` is refused outside a test (`bun run squash:check`): it returns
the first failure, else the first defect, else a made-up `Error("All fibers interrupted")`, so an interrupt reads
"Something went wrong" and a defect beside a failure is never logged.

```ts
import { failureOf, sayCause } from "@inventory/client/SayError.rules"
import { toastCause } from "@inventory/client/Toast.browser"

// After a press: a toast, and nothing when the person cancelled or left.
if (Exit.isFailure(exit)) toastCause(exit.cause, { lead: O.none() })

// A read drawn by a screen: what there is to say, none for an interrupt.
const error = AsyncResult.isFailure(result) && !result.waiting ? failureOf(result.cause) : O.none()

// Words to keep (a conversation line, a state's message).
const words = sayCause(exit.cause, { fields: {} }) // O.Option<Said>
```

- An interrupt-only cause (`Cause.hasInterruptsOnly`) says nothing: no words, no toast, no error log line.
- A typed failure (`Cause.findErrorOption`) is said by `sayError` in the words it has today.
- A defect reads the server error's sentence ("on our side… reload before trying again") with its reference under
  it, and is reported once: the whole cause to the console in development, words only on a deployed page (below, "A
  reference for a failure on our side"). A defect that has words of its own keeps them.
- To branch on one typed failure, read it typed: `cause.pipe(Cause.findErrorOption, O.filter(S.is(ImportNotFound)))`.
- `sayError(error, { fields })` stays for a failure that is already a value (an `Effect.catch` handler, a `Result`).

## A cause as text

`Formatter.format(cause)` from `effect/Formatter`, never `String(cause)` or `${cause}` (`bun run cause-string:check`).
It prints `Name: message (cause: …)` for an error with no stack, JSON for an object, and follows a nested cause. For an
Effect `Cause`, `Cause.pretty(cause)`, or pass the cause to `Effect.logError("what failed", cause)` and let the logger
print it.

```ts
Effect.mapError((cause) => RepoError.make({ path, message: `${path} could not be read: ${Formatter.format(cause)}` }))
```

## A failure dropped on purpose

A swallow names its log level (`bun run swallow:check`). `Effect.ignore` and `Effect.ignoreCause` take
`{ log, message }` (`node_modules/effect/src/Effect.ts`, `ignore`): `log` is a severity (`"Warn"`, `"Debug"`, …) and
the failure or the whole cause is logged at it under `message`.

```ts
// Nothing is lost: Debug.
dropFile(scope).pipe(Effect.ignore({ log: "Debug", message: "The kept file could not be removed" }))
// The person loses something: Warn, and say it where they are.
saveFile(scope, file).pipe(
  Effect.tapError((refused) => Effect.logWarning("The browser would not keep the chosen file", refused)),
  Effect.catch(() => Effect.sync(() => setNotKept(true)))
)
```

- Warn where the person loses something, Debug where nothing is lost. A hook or a clean-up that must never fail is
  Debug.
- If the person should know, the screen says it: dropping it with a log line is not enough (`FileNotKept` is the
  example: `useSavedProgress(...).notKept`, drawn by the Upload step in `fileNotKept`'s words).
- A promise's `.catch(() => {})` is refused too: log in the handler on the app's runtime, or make the call an Effect.
- A message never holds row content, a secret or a person's search text.

## A crash's record

A crash is written once, whole, where it ends: the cause itself to `Effect.logError("what stopped", cause)`, or
`Cause.pretty(cause)` where there is no logger. Never a second record of the same failure further up.

```ts
// The Worker's entry: the serve boundary catches every cause, logs it once and answers a bare 500.
const unanswered = (cause: Cause.Cause<unknown>): Effect.Effect<Response> =>
  Effect.logError("The app could not answer", cause).pipe(Effect.as(unsecuredAnswer()))
serve(request).pipe(Effect.catchCause(unanswered))

// The CLI's root: one print, and runMain told to print nothing.
program.pipe(Effect.tapCause(sayEnding), BunRuntime.runMain({ disableErrorReporting: true }))
```

- A layer that fails to build is caught there too: `HttpRouter.toWebHandler` would otherwise drop the build failure
  (`handlerPromise.catch(constVoid)`) and reject every request with the squashed error.
- `runMain` without `disableErrorReporting` logs the cause itself; with `sayEnding` beside it that is a second record.
  `sayEnding` prints nothing for what was already said (a rule's findings, a hook's refusal, help, a `CliError` with
  its own message) and for an interrupt, a `RepoError`'s sentence alone, and `Cause.pretty` for anything else.
- A Web Worker cannot hand the page a live `Error`: it posts the cause encoded with
  `S.toCodecJson(S.Cause(S.Defect({ includeStack: true }), S.Defect({ includeStack: true })))` (`ReaderCause` in
  `packages/catalog/web/src/Reading/values/ReaderCause.value.ts`), and the page decodes it and logs it once. `worker.onerror` makes the
  same record from the event: its `error` when it is an `Error`, else its message and where.

## A stack between our own ends

`S.Defect()` encodes a defect as its message only; `S.Defect({ includeStack: true })` keeps its `name`, `message` and
`stack` (`node_modules/effect/src/Schema.ts`, `Defect`). Use the second where both ends are ours and nobody outside
reads the encoded form:

- worker to page (`ReaderCause`, `ChunkNotLoaded`, `FileMoved`);
- the cause of a wrapped driver error that is only logged (`ModelsUnreachable`, `UnreadablePage`, `CounterFailed`,
  the D1 and Better Auth drivers' errors);
- a cause kept for the console (`Unexpected` in `SayError.rules.ts`).

Never in a schema encoded into an HTTP response body or into anything a browser reads from the server: a body that
holds a stack tells anyone with a network tab the server's paths. Keep `S.Defect()` there, or leave the cause out.

## A chunk that did not load, a file that moved

Both are the person's situation, not a bug, so both are typed failures with words.

```ts
import { loadChunk } from "@inventory/client/Chunk.browser"
import { fileBytes } from "@inventory/client/File.browser"

const { readCsv } = yield* loadChunk(() => import("./csv.ts")) // fails ChunkNotLoaded
const bytes = yield* fileBytes(file) // fails FileMoved
```

- `sayError` gives `ChunkNotLoaded` "A newer version is out" / "Reload to carry on." and `toastError` adds the Reload
  action (`reloadAction`, both in `@inventory/client/Toast.browser`) unless the screen gave its own. The page never reloads by itself.
- `FileMoved` reads "The file was moved or changed, choose it again." under "The file was not read".
- In the reader worker both cross as their own messages (`Outdated`, `Moved`), never as `Crashed`. A worker script
  that did not load fires `worker.onerror` with no message, and the page reads that as `ChunkNotLoaded` too.

A screen that is its own chunk is declared once at the top of its module as an Effect and drawn through
`LazyScreen` (`@inventory/catalog-web/Catalog/LazyScreen.component`, which reads `screenOf(screen)`, a kept atom, with
`useAtomSuspense`), and a chunk fetched ahead goes through `prefetchChunk`:

```tsx
import { loadChunk, prefetchChunk } from "@inventory/client/Chunk.browser"
import { LazyScreen } from "@inventory/catalog-web/Catalog/LazyScreen.component"

// Declared once, at the top of the module: `screenOf` is keyed by this Effect, so one made on every draw would fetch
// again on every draw.
const matchStep = loadChunk(() => import("../Match/MatchStep.screen.tsx")).pipe(Effect.map((m) => m.MatchStep))
// Fetched ahead: a chunk that does not load is logged at Debug, never an unhandled rejection.
prefetchChunk(() => import("../Review/ReviewStep.screen.tsx"))

// Drawn inside a Suspense as React.lazy is; where its chunk did not load, NewerVersion stands in its place. Where one
// slot draws one screen or another, each LazyScreen there takes a `key` of its own, so a switch starts afresh.
<LazyScreen key="match" screen={matchStep} props={{ view, table, canImport }} />
```

- `screenOf` logs a chunk that did not load once, at Warn, and keeps the atom: the alert stays until the person
  presses Reload.
- Never a capitalised constant made at the top of a screen and drawn as JSX (`const MatchStep = …`): a screen
  declares one component (`component-names`).
- It lives in `catalog-web`, the package that may import both `@inventory/client` and `@inventory/ui`; the app's
  pages take it from there. `React.lazy` stays where a package cannot: the data-table filters in `packages/foundation/ui-system/ui` and the
  review's `PhoneDrawer` (decision "lazy-screen-missing-chunk").

## A refusal on one line

A 4xx error class declares the level its refusal is logged at (`bun run reporting:check`): Warn for a 409 and a 429,
Info for the rest. `ErrorReporter.severity` is a key Effect reads off the error
(`node_modules/effect/src/ErrorReporter.ts`); on an `S.TaggedError` it is a getter.

```ts
export class LastAdmin extends S.TaggedError<LastAdmin, { readonly brand: unique symbol }>($I.id("LastAdmin"))(
  "LastAdmin",
  { reason: Sentence },
  { description: "…", httpApiStatus: 409 }
) {
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Warn"
  }
}
```

- A `Domain.Rejection` class takes a field instead, `override readonly [ErrorReporter.severity]?: LogLevel.Severity =
  "Info"`: a model's Api decodes a rejection to its schema's type, where the key is optional.
- What a reader of the log needs besides the tag goes in `[ErrorReporter.attributes]`, never row content or a name
  (`NotSignedIn`'s is `{ "app.not_signed_in.cause": this.cause }`).
- `[ErrorReporter.ignore]` is not used: a refusal is still a line, at Info.
- A middleware that annotates the logs with who acted reports inside itself, `httpEffect.pipe(Effect.withErrorReporting,
  …provideService, …annotateLogs)`, so the line names the actor; the HTTP layer's own report then finds it written.

## A broken invariant

`Effect.die` takes a tagged error, never a text (`bun run die:check`). In the app and its packages that is the kernel's
`Invariant`; a package the kernel is out of reach of declares its own with a `message` field.

```ts
import { Invariant } from "@inventory/kernel/Invariant"

return yield* A.head(rows).pipe(
  O.match({
    onNone: () => Effect.die(Invariant.make({ message: "The row just written could not be read back" })),
    onSome: Effect.succeed
  })
)
```

- The field is `message`, so `Cause.pretty` prints it after the tag.
- If the person is meant to read it, it is not a defect: make it a typed failure with its words in `sayError`.

## A refusal the browser makes itself

`NotSentElsewhere` (a write pressed for the organization the person has left) is a typed failure of the kit's write
atoms (`asPressed` in `packages/client/src/Member.runtime.ts`, run by `send` and `ask`). The HTTP client cannot fail with
it (`HttpClient.transform` keeps the client's own failures), so `ofThisPage` hands the 401 on and the atom turns it
into `NotSentElsewhere` once it knows the page is another member's. A screen that types its write's failures names it:
`Effect.Error<ReturnType<Client["items"]["edit"]>> | NotSentElsewhere`.

## A reference for a failure on our side

The reference is the trace id, whole: `TraceId` (`@inventory/kernel/Ids`), 32 hex characters. It is read, never made
up, and only the "on our side" sentence carries it.

- **Server.** A handler defect becomes an empty 500 (`node_modules/effect/src/http/HttpServerError.ts`,
  `causeResponse`), so the id travels in a header, `referenceHeader` (`x-reference`). `RequestReference`
  (`apps/inventory/src/server/Telemetry.layer.ts`) is a global `HttpRouter.middleware` that reads
  `Effect.currentParentSpan` and adds the header through `HttpEffect.withPreResponseHandler`, which runs on the
  failure path too, to any answer of 500 or more. The server's span exists with telemetry off. `logReporter` adds the
  same id to the defect's line as `reference`.
- **Browser, a request that answered 500.** `sayError` reads the header off the `HttpClientError`'s response
  (`answeredReference` in `packages/client/src/SayError.rules.ts`).
- **Browser, a defect of its own.** There is no request, so the report opens a root span,
  `Effect.makeSpan("browser.defect", { root: true })`, reports the cause under it (`Effect.withParentSpan`,
  `ErrorReporter.report`) and ends it; its trace id is the reference (`failureReporting.defect` in
  `apps/inventory/src/web/lib/Failures.browser.ts`). `packages/client` cannot import the app's runtime, so the app
  hands it in: `installFailureReporting(failureReporting)` (`@inventory/client/SayError.runtime`) in `web.main.tsx`.

```ts
import { referenceLine, sayError } from "@inventory/client/SayError.rules"
import { ReferenceLine } from "@inventory/ui/ReferenceLine"

const said = sayError(error, { fields: {} }) // Said.reference is O.Option<TraceId>
// A screen: under its sentence. Draws nothing when there is no reference.
<AlertDescription>{said.sentence}<ReferenceLine reference={said.reference} /></AlertDescription>
// A text: O.some("Reference 0af7…") or none.
referenceLine(said)
```

- `toastError` and `toastCause` add the line themselves.
- A surface that keeps only a string (a stored message, a conversation line) shows the sentence without it, and the
  console line still holds it. Give a new surface the whole `Said`.
- In the browser nothing reports a failure by itself: only an explicit `ErrorReporter.report` or
  `Effect.withErrorReporting` reaches `ErrorReporter.layer([browserReporter])`. `sayError` calls it once per error
  (a `WeakMap`), so a sentence drawn on every render writes one line.

## The browser's console

`apps/inventory/src/web/lib/Telemetry.layer.ts` sets the loggers. In development the readable logger stays. Deployed,
`quietConsole` (`Failures.layer.ts`) is the only console logger: Warn, Error and Fatal, the message's text parts, the
`error.type` annotation in brackets and `Reference <traceId>` when the line has a span. It drops every part of the
message that is not text, so a failure object, a cause or a row never reaches a console someone screenshots.

```ts
// Said to the person, and one tag-only line: "A failure was said (Forbidden)".
Effect.logWarning("A failure was said").pipe(Effect.annotateLogs(errorType, tagOf(error)))
```

With telemetry on, the same lines and the defect's span leave through `/api/otlp` (the switching logger and tracer).

## Running an effect in the browser

Never on Effect's default runtime (`bun run runs:check`): a global `Effect.runFork(effect)` has no logger of ours, no
reporter and no tracer, so a failure inside it is written nowhere we read.

```ts
import { pageRuntime } from "@beep/browser/PageRuntime" // the one holder, for every package

pageRuntime().runFork(effect) // an event handler, a callback from the browser
catalogRuntime().runFork(effect) // where the context has its own runtime
```

- In an atom, use the atom's runtime (`runtime.fn`, `runtime.atom`); in the app, `appRuntime`.
- `pageRuntime()` is `appRuntime` once `web.main.tsx` has installed it (`installPageRuntime`, once), and an empty
  `ManagedRuntime` before that and in a test. There is one holder, in `@beep/browser`, a foundation package every
  family may import (goals/ui-grammar, step 7).
- `Effect.runSyncWith(context)`, `runForkWith` and the other `*With` forms name their context and pass: a logger or
  a reporter is handed the fiber, and runs on `fiber.context`.
- The reader worker is the law's one exception: it has no page, and posts its failures to the page that owns it.

## Recording a failure outside the failed transaction

A write that dies leaves nothing behind it: the batch is rolled back, and so is any audit line inside it. A line that
says it failed is written after it, on its own, and only for a defect: `Effect.onErrorIf` with `Cause.hasDies`
(`node_modules/effect/src/Effect.ts`, `onErrorIf`; its finalizer runs uninterruptibly and the original cause is kept).
A typed failure is a refusal, and an interrupt is not a failure: neither writes it.

```ts
// packages/catalog/domain/src/Import/Imports.handler.ts, `saidWhenDies`
Effect.flatMap(currentReference, (reference) =>
  Effect.onErrorIf(attempt, Cause.hasDies, () =>
    lineOf(actor, failedAction[kind]).pipe(
      Effect.map((line) => Activity.make({ ...line, reference })),
      Effect.flatMap(writeOf),
      Effect.flatMap(imports.failed),
      // Never replaces the failure: a line that cannot be written is logged and let go.
      Effect.ignoreCause({ log: "Warn", message: "The audit line of a failed write could not be written" })
    )
  )
)
```

- The reference is the trace id of the span the request runs in: `Effect.currentParentSpan` (a local or an external
  span; `currentSpan` fails on an external one), its `traceId` decoded as `TraceId`. None when there is no span:
  never a made-up id.
- Read it before the attempt runs, so the finalizer does not depend on what the failure left of the context.
- The store writes the line only while nothing the attempt sent is stored, in the same statement
  (`INSERT … SELECT … WHERE NOT EXISTS (<the attempt's own row>)`). A D1 batch is all or nothing, but its answer is
  decoded after it ran (`D1Shape.batch`), so a write can die after it landed: the guard keeps "nothing was written"
  true. Keep the ids the attempt sent (a `Ref` of the confirms it tried; a take-back's id made before anything is read)
  so the guard can name them.
- The words, the fields and who sees the line are product decisions: ask before adding a new failure line.

## One logging layer for both Workers

Do not build a `Logger.layer` in a Worker: install the shared one. It reads `LOG_LEVEL` and `LOG_FORMAT`, writes the
trace id and span id on every line logged inside a span, keeps each line as an event on its span, and reports a
failure as one line (`packages/foundation/primitive/observability/src/Logging.ts`).

```ts
import * as Logging from "@beep/observability/Logging"

app.pipe(Layer.provideMerge(Logging.layer({ production: true }))) // json unless LOG_FORMAT says otherwise
```

- `Logger.layer(loggers)` **replaces** the set (`node_modules/effect/src/Logger.ts`, `layer`: it starts from an empty
  set unless `mergeWithExisting` is true), and Effect's default set holds `Logger.tracerLogger`. A layer that leaves
  it out stops log lines from being span events. `bun run loggers:check` refuses one outside the browser; list
  `Logger.tracerLogger` or pass `{ mergeWithExisting: true }`.
- Effect's console formats print no trace id (`Logger.formatStructured` returns level, fiber, time, message, cause,
  annotations and spans). Ours are `loggers` of the same module, built with `Logger.make`, which is handed the
  fiber: the ids are those of `Tracer.ParentSpan` in `fiber.context`.
- A level is a setting, never a logger: `References.MinimumLogLevel`. `Effect.logDebug` writes nothing at the
  default, `Info`.

## Exporting from the site Worker

The deployment stack uses `telemetryFor` for the site Worker, the model Worker and Cloudflare's destinations.
Staging and production export when their environment names a collector. The site Worker's own exporters and its
browser relay send the optional authorization header, held in a secret binding. The stage's
`TELEMETRY_TRACE_SAMPLING_RATE` sets both the site Worker's OTLP trace rate and Cloudflare's head sampling.

Build exporters per request. Once the router has answered, schedule the scope's closure under `waitUntil`. Wait
for open spans for up to two seconds, close exporters in parallel with their three-second shutdown timeout and
wait for scope closure for at most four seconds. `Scope.close` is uninterruptible, so the outer deadline times
the join of the closing fiber. Use `TestClock` against a stalled collector when changing these deadlines.

## Attributes on a span

A key comes from the registry and is written through a span helper, three of them in the trailing-transform position
of `Effect.fn`, so no handler is restructured (`@beep/observability/Keys`, `@beep/observability/Span`).
`bun run span-keys:check` refuses `Effect.annotateCurrentSpan`, `Effect.annotateSpans` and an `attributes` in a span's
options anywhere else.

```ts
import * as Span from "@beep/observability/Span"

export const commit = Effect.fn("Imports.commit")(
  function* (write: Write): Effect.fn.Return<Confirmed, DraftMoved> {
    /* ... */
  },
  (effect, write) =>
    effect.pipe(
      Span.before({ "import.id": write.draft, "import.rows": write.rows.length }), // known before the work
      Span.after((done) => ({ "import.result": done.kind })), // what only the answer knows
      Span.outcome((done) => done.kind !== "confirmed") // app.outcome, and error.type on a failure
    )
)
```

- A key outside `SpanKey` is a type error, and so is a value that is no string, finite number or boolean. A new key
  is added to the registry first: an id, a count, a size or a word from a fixed set. Never row content, search
  text, a file's name, an error's message, a name or an email.
- `Span.before` builds its record when the function is called: fine for a count over a plan, not inside a loop over
  rows.
- `Span.outcome` writes `Ok`, `Refused`, `Defect` or `Interrupted`. **Where it sits decides the word**: after
  `Effect.orDie` a typed failure reads `Defect`, which is what the caller gets; before it, `Refused`. Put it last.
- `error.type` is the failure's name (the last part of a class identifier) or `"defect"`. The span's status stays
  as Effect sets it: Error for a refusal and for a defect alike, which is why charts filter on `app.outcome`.
- A metric label comes from `MetricLabel`, the subset of keys with bounded values. An organization, import or
  member id is on a span and never a label.
- From inside a body, for what is only known part-way: `yield* Span.note({ "upload.chars": json.length })`. For
  every span beneath (who acts): `handler.pipe(Span.under(who))`.
- A transform that is more than a line is a named function beside the `Effect.fn`, with a comment saying what the
  span says and what it never says. Its parameters are the function's own, after the effect. A note made in several
  bodies is a named function too (`said` in `packages/catalog/host/src/ImportBatchStore.adapter.ts`).
- A guard as `Span.outcome`'s refusal needs the answer's type named, since a guard takes `unknown`:
  `Span.outcome<AllowanceAnswer>(AllowanceAnswer.guards.usedUp)`.
- Counts of an import's rows use the five outcome words and add up to `import.rows`; the store's write counts what
  it stores (`.created`, `.updated`, `.already_there`, `.not_imported`).
- A query parameter a person types into goes in the contract's list (`typedItemQueryParams`), which the server
  redacts on the request's span. Our own spans say how many words or filters, never which.
- A span's name has one dot: `Service.method`, `group.endpoint` or `Aggregate.Block`. Two different things never
  share one.

## An outcome on one log line

An outcome a person could ask about (a Confirm, a take-back, a write to sign-in, a model's answer, the day's
allowance used up) is logged once, where it is known, by `Span.line`: the words say what happened and the attributes
say which and how many, with the registry's keys alone.

```ts
import * as Effect from "effect/Effect"

import * as Span from "@beep/observability/Span"

// bad: a confirm that wrote nothing answers quietly, and the only trace is the HTTP status
return confirmClosed
// good: in the function's trailing transform, beside the span's own attributes
effect.pipe(
  Effect.tap((done) =>
    Span.line(done.kind === "confirmed" ? "Confirm wrote the import" : "Confirm wrote nothing", {
      "import.id": write.draft,
      "import.result": done.kind
    })
  )
)
```

- One line an outcome, at Info. A failed attempt on the way (a model that timed out before a fallback answered) is a
  Warn line of its own, and the end is still one line.
- Never a file's name, an email, a search or a value of the file: the keys are `SpanAttributes`, so a new one is added
  to the registry first.
- Text from outside (a provider's error) is logged in development only, behind a setting the app turns off for a
  production build (`providerText` in `packages/drivers/openrouter/src/OpenRouter.config.ts`).
- The line is an event on its span, so a test reads it from a recording tracer's `span.events`
  (`apps/inventory/test/server/RichSpans.slow.test.ts`).

## A number as a metric

An instrument is declared once, in a `.metrics.ts` file beside what records it, and written through `Meter.put`,
whose labels are the allowed subset (`MetricLabel` of `@beep/observability/Keys`). The skill's `*.instruments.ts`
example is `.metrics.ts` here.

```ts
// packages/catalog/domain/src/Import/Import.metrics.ts
import * as Metric from "effect/Metric"

export const importRows = Metric.counter("import_rows", {
  description: "Rows of confirmed imports, by the outcome each had once Confirm was written",
  incremental: true
})

// where the number is known
import * as Meter from "@beep/observability/Meter"

yield* Meter.put(importRows, { "import.row.outcome": "ready" }, counts.ready)
```

- A label is a word from a bounded set: an outcome, an error's name, a model, a route group. Never an organization,
  an import or a member: those go on the span. A label the subset lacks is added to `MetricLabel` first.
- `bun run metrics:check` refuses `Metric.counter`, `Metric.histogram` and the other makers outside a `.metrics.ts`
  file, and `Metric.withAttributes` outside `Meter.rules.ts`.
- A test reads a count before and after with `Meter.read(instrument, labels)`; a fresh `Metric.MetricRegistry` is a
  native `Map`, which this repository refuses.
- Count where the outcome is stored, not where it is asked for: a Confirm that wrote nothing counts no row.

## A scope opened by hand, and a client that leaves

```ts
// The scope outlives the fiber that opens it, so nothing owns it: close it here if the build does not finish.
const begin = Effect.uninterruptibleMask((restore) =>
  Effect.flatMap(Scope.make("parallel"), (scope) =>
    restore(builtIn(scope)).pipe(Effect.onError((cause) => Scope.close(scope, Exit.failCause(cause))))
  )
)
```

- Reach for `Effect.scoped`, a layer or `Effect.acquireRelease` first. `Scope.make` is for a scope that must outlive
  its fiber: a request's exporters, closed under `waitUntil`.
- `bun run scopes:check` refuses a `Scope.make` of `effect/Scope` in a file with no guard that holds a `Scope.close`.
- Whoever is handed the scope closes it on every exit: `Effect.acquireUseRelease(begin, use, release)`, never
  `begin`, then the work, then the close on the next line.
- The router makes a route's handler interruptible, and the request's `signal` interrupts it. A new endpoint is
  covered by its method: a GET stops when its client leaves, anything else is registered uninterruptible by
  `finishingWrites` (`apps/inventory/src/server/WhenLeft.rules.ts`). A route added outside the API contract says
  `{ uninterruptible: true }` itself if it writes.
- An in-memory read answers in one turn, before the signal is listened to: test a client that leaves on the real
  store, and make it leave as a named span starts (`WhenLeft.slow.test.ts`), not on a timer.

