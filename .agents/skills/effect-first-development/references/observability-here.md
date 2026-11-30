# Observability in this repository

How failures, logs and telemetry are written here, on top of the copied skill. The rules, each with its check, are in
`docs/standards/errors.md` and `docs/standards/config-and-logs.md`; this file is the how-to. It grows with
`goals/failures-said` and `goals/rich-telemetry`, a section per step as the step lands. Every API named here was read
in the installed source (`node_modules/effect/src`), Effect 4.

## A cause on a screen

A cause is kept whole until it is said. `Cause.squash` is refused outside a test (`bun run squash:check`): it returns
the first failure, else the first defect, else a made-up `Error("All fibers interrupted")`, so an interrupt reads
"Something went wrong" and a defect beside a failure is never logged.

```ts
import { failureOf, sayCause, toastCause } from "@inventory/client/SayError"

// After a press: a toast, and nothing when the person cancelled or left.
if (Exit.isFailure(exit)) toastCause(exit.cause, { lead: O.none() })

// A read drawn by a screen: what there is to say, none for an interrupt.
const error = AsyncResult.isFailure(result) && !result.waiting ? failureOf(result.cause) : O.none()

// Words to keep (a conversation line, a state's message).
const words = sayCause(exit.cause, { fields: {} }) // O.Option<Said>
```

- An interrupt-only cause (`Cause.hasInterruptsOnly`) says nothing: no words, no toast, no error log line.
- A typed failure (`Cause.findErrorOption`) is said by `sayError` in the words it has today.
- A defect reads the server error's sentence ("on our side… reload before trying again"), and its whole cause goes to
  the console. A defect that has words of its own keeps them.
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

## A refusal on one line

A 4xx error class declares the level its refusal is logged at (`bun run reporting:check`): Warn for a 409 and a 429,
Info for the rest. `ErrorReporter.severity` is a key Effect reads off the error
(`node_modules/effect/src/ErrorReporter.ts`); on an `S.TaggedError` it is a getter.

```ts
export class LastAdmin extends S.TaggedError<LastAdmin, { readonly brand: unique symbol }>($I`LastAdmin`)(
  "LastAdmin",
  { reason: Sentence },
  $I.annoteError<LastAdmin>("LastAdmin", { description: "…", httpApiStatus: 409 })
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
atoms (`asPressed` in `packages/client/src/Member.atoms.ts`, run by `send` and `ask`). The HTTP client cannot fail with
it (`HttpClient.transform` keeps the client's own failures), so `ofThisPage` hands the 401 on and the atom turns it
into `NotSentElsewhere` once it knows the page is another member's. A screen that types its write's failures names it:
`Effect.Error<ReturnType<Client["items"]["edit"]>> | NotSentElsewhere`.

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
