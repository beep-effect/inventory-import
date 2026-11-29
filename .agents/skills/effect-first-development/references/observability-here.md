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
