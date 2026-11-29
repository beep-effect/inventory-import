---
type: Research
title: "Audit: how this repository handles failures"
description: "Where failures are classified, said, serialised or reported by hand, or lose information, with the primitive that applies, ranked."
from: explorations/observability
---

# Failures by hand: where effect/Cause, Exit, S.Defect, ErrorReporter and Formatter apply

Read-only audit of this repository on branch
`@explore/effect-tanstack-react-form` (2026-11-29). Scope: the 1,418 tracked `.ts/.tsx/.mts/.mjs` files outside
`scratchpad/`, `.agents/` and `.claude/worktrees/`. Every Effect API named here was checked in the installed
`node_modules/effect/src` (4.1.7), which matches the reference checkout for these modules.

API facts this report relies on (all in 4.1.7 source):

- `Cause.squash` is lossy by its own doc: first `Fail`, else first `Die`, else `new globalThis.Error("All fibers
  interrupted without error")` (`internal/effect.ts:306-315`). An interrupt comes out as a global `Error`.
- `Effect.log*(message, cause)` takes a `Cause` out of the message list and attaches it to the line
  (`internal/effect.ts:6699-6715`); the structured and JSON loggers print it as `cause: Cause.pretty(...)`
  (`Logger.ts:524,734`). A raw `Error` passed as a message is formatted by `Formatter.formatJson`, which keeps only
  `name` and `message`, with no stack (`Formatter.ts:328-330`).
- `Cause.pretty` follows `error.cause` (`causePrettyError`, `internal/effect.ts:~371`), so a wrapped error's cause is
  printed with it.
- `ErrorReporter.make` skips interrupts, dedupes, and reads `[ErrorReporter.ignore]`, `[ErrorReporter.severity]` and
  `[ErrorReporter.attributes]` off each error. The global `Error` interface is widened with these keys
  (`ErrorReporter.ts:330-352`).
- `HttpApiBuilder` wraps every handler in `Effect.withErrorReporting` (`http-api/HttpApiBuilder.ts:1053`), so typed
  4xx rejections are reported too. Effect's own `HttpApiError` classes set `[ErrorReporter.ignore] = true`.
  `HttpEffect.reportServerCauseUnsafe` drops only schema/NoSuchElement client errors.
- `HttpEffect.toWebHandler`: "if the layer fails to build, every request rejects with the build error".
- `Effect.ignore` / `Effect.ignoreCause` take `{ log?: boolean | Severity | "Unhandled", message? }`.
- `S.Defect(options?)` is `Json` decoded to `unknown`. It encodes an `Error` as `{name, message, cause?}`, and adds the
  stack only with `{ includeStack: true }`. `S.Cause(error, defect)` and `S.Exit(value, error, defect)` exist
  (`Schema.ts:9367, 11354, 15467`).
- `AsyncResult.error` (= `Cause.findErrorOption`), `AsyncResult.isInterrupted`, `AsyncResult.matchWithError`
  (`onError` / `onDefect`) and `AsyncResult.builder` exist in `effect/reactivity/AsyncResult`.

---

## 1. What exists

### 1.1 House rules that already cover this

| Rule | Where | Enforced by |
| --- | --- | --- |
| "Failures are reported through `effect/ErrorReporter` with `Cause.pretty`, so a defect is seen once with its cause" | `docs/standards/config-and-logs.md:35-36` | test only (`apps/inventory/test/server/Observability.test.ts`) |
| Logs through `Effect.log*`, never `console`; JSON in production | `config-and-logs.md:23-29` | type-check profile (`console` refused); no law for the model worker |
| An error never shows a code, stack, status or provider text; `sayError` is the one place a failure becomes words | `docs/standards/errors.md:12-19, 39-40` | none (reading) |
| Errors a caller can act on are `Schema.TaggedError`; everything else a defect (`Effect.orDie`) | `docs/building.md:53-54`, `docs/laws.md:83-87` | `globalErrorInEffectFailure`, `globalErrorInEffectCatch` (type-check) |
| No `throw`, no `try` | `docs/standards/no-throw.md`, `no-try.md` | `throw:check`, `try:check` |
| `Effect.try`/`tryPromise` always have a typed `catch` | `docs/laws.md:84-85` | type-check |
| Never `x._tag === "A"` / `switch (x._tag)` | `docs/building.md:61-64` | `tags:check` |
| No Promise: `.then`, `async`, `runPromise` outside entry points | `Laws/Promises.check.ts` | `promises:check` |
| Cause-carrying errors declare `cause: S.Defect({ includeStack: true })` | skill rule 8 | none |
| Recovery: `catchTag`/`catchFilter` in the domain, `catchCause`/`matchCauseEffect` at boundaries, `Cause.pretty` for rendering | skill rules 7, 35, 56 | none |
| Entrypoints pass the root effect to `runMain` and render through `teardown`, not a recovered cause | skill rule 26 | none |
| `fail` for expected outcomes, `die` only for invariants | skill rule 36 | none |
| Global `Error` banned everywhere, scripts too | memory `no-global-error` | partly (type-check in Effect channels only) |

No law in `packages/tooling/tool/cli/src/commands/Laws/` reads `Cause.squash`, `Effect.ignore`, `String(cause)`,
`Effect.die("…")` or a log call's arguments. Of the eleven practices in this report, only `throw`/`try`, `_tag` and
global `Error` in an Effect channel are mechanically held.

### 1.2 Primitive usage in source (tests excluded)

| Primitive | Count | Where | Idiomatic? |
| --- | --- | --- | --- |
| `ErrorReporter.layer` + `ErrorReporter.make` | 1 file | `apps/inventory/src/server/Observability.layer.ts:49,72-87` | Yes. One `logReporter`: defects at Error, typed failures at the error's severity, `error.kind` annotation, dedupe by cause. The site's Worker only. |
| `Cause.pretty` | 2 code sites | `Observability.layer.ts:81` (yes); `packages/tooling/tool/cli/src/bin.main.ts:49` (no: `Cause.die(defect)` rebuilt from a bare defect) | mixed |
| `Cause.hasDies` | 1 | `Observability.layer.ts:79` | yes |
| `Cause.squash` | 20 in 15 files | `packages/client/src/Optimistic.atoms.ts:182,194`; `Connection.atoms.ts:51`; `packages/catalog/web/src/internal/result.ts:24,56`; `Imports.atoms.ts:58`; `ReviewDraft.atoms.ts:669`; `ItemEditor.screen.tsx:328`; `MatchStep.screen.tsx:55`; `ResultStep.screen.tsx:192,199`; `ReviewStep.screen.tsx:194,203`; `TableAssistant.screen.tsx:374`; `Upload.atoms.ts:509`; `packages/access/web/src/People.screen.tsx:172,406`; `Session.atoms.ts:323`; `apps/inventory/src/web/pages/ActivityPage.screen.tsx:47`; `components/app/AppSidebar.component.tsx:124` | No. Each one feeds `sayError(unknown)`, `toastError(unknown)`, `S.is(X)` or `isTransient`. |
| `Cause.hasInterruptsOnly` | 2 | `packages/client/src/Api.atoms.ts:507`, `packages/catalog/web/src/Upload.atoms.ts:493` | yes: the only two places an interrupt is told from a failure |
| `Cause.findErrorOption` | 2 | `Optimistic.atoms.ts:191`, `Upload.atoms.ts:496` | yes |
| `Exit.isFailure` / `isSuccess` | 9 / 8 | screens and atoms above, `RequestTelemetry.service.ts` (`Exit.void` only) | fine, but 7 of the 9 `isFailure` checks go straight to `Cause.squash` with no interrupt check |
| `Exit.match`, `Effect.matchCause*`, `Effect.sandbox`, `Effect.withErrorReporting` | 0 | none | |
| `Effect.catchCause` | 1 | `cli/.../SchemaIdiomsHook.task.ts:176` (swallows everything, defects included, with no log) | intended (a hook must not break a session), but silent |
| `Effect.catchDefect` / `tapDefect` | 1 / 2 | `packages/ontology/scripts/reason.ts:95,184` (`String(stopped)`), `bin.main.ts:49` | no |
| `Effect.ignore` / `ignoreCause` | 12 / 2 | web: `Session.atoms.ts:413,428`, `SignedIn.component.tsx:42`, `ReviewDraft.atoms.ts:187`, `packages/review/src/SavedProgress.hook.ts:142,154`; CLI cleanups (8) | none passes `{ log }` |
| `Effect.orElseSucceed` | 21 | server: `Models.service.ts:192`, `Telemetry.layer.ts:215`; web: `Telemetry.layer.ts:55`, `SavedProgress.hook.ts:148`; CLI/infra file reads (14) | mostly reasonable fallbacks; none logs |
| `Effect.orDie` | 106 in 41 files | adapters and handlers | idiomatic per `building.md:53` |
| `Effect.die("<string>")` | 16 | e.g. `packages/catalog/host/src/ItemStore.adapter.ts:458,474`, `importTakeBack.ts:299,303`, `AuditTrailStore.adapter.ts:58`, `SheetLayout.rules.ts:225,331,748`, `worker.main.ts:37`, `apps/model/src/Bindings.rules.ts:94`, `Security.rules.ts:114`, `Http.runtime.ts:51` | a defect with no tag and no class |
| `Effect.die(<tagged refusal for the person>)` | 3 | `packages/client/src/Member.atoms.ts:237,304`, `apps/inventory/src/web/lib/OfThisPage.rules.ts:95` (`NotSentElsewhere`) | no: an expected outcome in the defect channel |
| `Effect.promise(() => platformPromise)` | 20 in 13 files | server handler bridge (`App.layer.ts:215,236`), `file.arrayBuffer()` (`spreadsheet/read.ts:210`), dynamic `import()` (6) | fine for promises that cannot reject, not for a file read or a chunk load |
| `S.Defect()` cause fields | 9 | `D1.errors.ts:52`, `BetterAuth.errors.ts:76`, `Models.service.ts:92`, `AddressLimit.service.ts:32`, `Security.rules.ts:88`, `OpReferences.stack.ts:38` (`includeStack: true`), vendored `optionalDefect.ts`, `Struct.ts:83`, `toEquivalence.ts` doc | yes; 5 of the 6 app sites leave out `includeStack` |
| `S.Cause`, `S.Exit`, `S.ErrorInstance` | 0 | none | |
| `effect/Formatter` | 0 in source | tests only (11 files) | |
| `String(cause)` / `` `${cause}` `` in a message | 16 | CLI `Repo.service.ts:76,166,170,292`, `Workstation.service.ts:51`, `CheckRunner.task.ts:64`, `Release.task.ts:269`, `VendorSync.task.ts:158`; `ontology/src/Turtle.rules.ts:129,140`; `ontology/scripts/reason.ts:92,95,131,184`; web `lib/Settings.config.ts:29`; `scripts/two-reviewers.mjs:62` | no |
| `instanceof Error` in our code | 1 (+ vendored ui kit) | `packages/client/src/SayError.rules.ts:401` (`isUndeclared`) | conflicts with the global-`Error` ban |
| Defects carried across `postMessage` | 0 | the reader worker sends `Crashed { message }` only | |

### 1.3 Error sinks today

| Sink | What reaches it | What does not |
| --- | --- | --- |
| Site Worker, `logReporter` (ErrorReporter → `Effect.logWithLevel(Cause.pretty)`, JSON in production → Workers Logs) | every handler failure and defect inside the HTTP fiber, deduped | (a) a layer-build failure, which makes every request reject before the app's layer (and its reporter) exists; (b) `afterAnswer` work run with a bare `Effect.runPromise` (`worker.main.ts:87`); (c) Better Auth hooks run with a bare `Effect.runPromise` (`BetterAuth.hook.ts:63`) |
| Model Worker (`apps/model`) | `@alchemy.run/domain`'s `redactCause` logs undeclared failures with the whole cause on the default logger | no `LOG_LEVEL`/`LOG_FORMAT`, no JSON logger, no ErrorReporter: `rg "Logger\|ErrorReporter" apps/model/src` finds nothing |
| Browser: `sayError`'s `logOnce` → `Effect.runFork(Effect.logError("[failure]", error))` | the squashed value, once per object, on the default runtime's console logger | the `Cause` (spans, every other reason, the defect next to a failure); the collector (`browserTelemetry`'s logger is on `appRuntime`, and `logOnce` does not run there); anything never passed to `sayError` (swallowed `Effect.ignore`s, the reader worker's defects, `worker.onerror`'s `ErrorEvent`) |
| Browser OTLP (`apps/inventory/src/web/lib/Telemetry.layer.ts`) | spans and log lines of `appRuntime` when telemetry is on | failures: no browser ErrorReporter exists |
| CLI stderr (`bin.main.ts`) | `RepoError.message`; defects via `tapDefect` | interrupts are fine; any other typed failure is silent apart from exit 1, because of `disableErrorReporting: true` |
| Span status | set by the tracer from each span's `Exit` | |
| Stored failures | none: no migration, contract or activity row holds an error or a defect | |
| Sentry-like service | none | |

---

## 2. Opportunities (ranked)

Ranked by harm to the person first, then by cost to whoever debugs. Size: S under an hour, M a day, L more. "Lint"
means a law could find every instance. "Design" means Benjamin has to decide something first.

| # | Location | Today | Primitive | Gain | Size | Kind |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `packages/review/src/SavedProgress.hook.ts:142` (`keepFile`), `:154`; `packages/catalog/web/src/ReviewDraft.atoms.ts:187` | `saveFile(...).pipe(Effect.ignore)`: when IndexedDB refuses (`FileNotKept`) nothing is logged and nothing is said. `sayError`'s "This browser would not keep your progress" branch (`SayError.rules.ts:243`) is never reached: no caller passes it a `FileNotKept`. | `Effect.tapError` → `toastError`, or at least `Effect.ignore({ log: "Warn" })` | The person learns, before refreshing, that a refresh would lose their file (the saved-progress standard's promise). The debugger sees the refusal. | S | Design (what is shown), then mechanical |
| 2 | 20 `Cause.squash` sites (1.2) feeding `sayError`/`toastError` | Lossy. An interrupt-only cause becomes the global `Error` "All fibers interrupted", and the person reads "Something went wrong. Try again". A cause holding both a `Fail` and a `Die` logs only the `Fail`. | `sayCause(cause)` / `toastCause(cause)` in `@inventory/client/SayError`: `Cause.hasInterruptsOnly` → say nothing; `Cause.findErrorOption` → today's words; otherwise `ourSide` plus `ErrorReporter.report(cause)` | An ended request no longer shows as an error. The log gets the whole cause. `sayError(unknown)` remains for non-cause callers. | M | Mechanical once the API exists (lint: `Cause.squash` outside tests) |
| 3 | Browser, `SayError.rules.ts:164-170,183` | Failures go to the console only, through `Effect.runFork` on the default runtime. They never reach the collector, even with telemetry on, and they carry no stack beyond the squashed value. | `ErrorReporter.layer([browserReporter])` on `appRuntime` (`lib/Api.runtime.ts`), `ErrorReporter.report(cause)` from `sayCause`; the reporter logs `Cause.pretty` through `appRuntime`'s logger so OTLP gets it | A browser defect (a bug in a screen's atom) becomes visible to whoever runs the collector. It is reported once, with its cause. | M | Design (is the browser a sink?) |
| 4 | `packages/catalog/web/src/internal/reader.worker.ts:98-103`; `Upload.atoms.ts:202-210` | Any defect in the reader (a bug, not the file) becomes `Crashed { message }` through `.catch(() => post(...))` and leaves no record. `worker.onerror` drops the `ErrorEvent` (message, filename, line). `encodeHead` returning none also becomes `Crashed`. | In the worker, `Effect.runPromiseExit` → on failure `Effect.logError("reader failed", cause)` (worker console) and `Crashed { message, defect: S.Defect() }` encoded; the page then `ErrorReporter.report(Cause.die(defect))` | "The file could not be read" stays the person's sentence, and the bug behind it can be found. Today a reader bug is invisible. | S–M | Mechanical (protocol field) |
| 5 | `apps/inventory/src/server/worker.main.ts:93`, `App.layer.ts:197-201` | When the app's layer fails to build (missing binding, `Effect.die` in `models`, bad `LOG_LEVEL`), every request rejects. `Effect.promise` turns that into a defect, `Effect.orDie` keeps it, and `Effect.runPromise` rejects with the squashed value. Cloudflare answers its own 500/1101 page without the security headers, and no `Cause.pretty` line is written, because the reporter lives in the layer that failed. | `Effect.catchCause` at `servedIn`'s `serve`: `Effect.logError("The app could not answer", cause)` on the edge runtime's logger → `unsecuredAnswer()` | Every response keeps its headers. The cause of a dead deploy is one log line with the variable named. | S | Mechanical |
| 6 | `apps/model/src/ModelWorker.main.ts` (whole worker) | No log level or format setting, no JSON in production, no ErrorReporter. `config-and-logs.md` is unmet for the second Worker. | Reuse `Observability.layer` (or a shared one in a package) in `workerOn` | Model-worker failures land in Workers Logs in the same shape as the site's. | M | Mechanical |
| 7 | ~30 wire rejections with `httpApiStatus` 4xx (`kernel/src/AccessError.errors.ts`, `*/Import.rejection.ts`, `People.rejection.ts`, `Item.rejection.ts`, `Allowance.rejection.ts`, …) | None sets `[ErrorReporter.ignore]` or `[ErrorReporter.severity]`. `HttpApiBuilder.withErrorReporting` reports each refusal, so every 403/404/409/429 writes an Info `Cause.pretty` line with its stack. | `override readonly [ErrorReporter.ignore] = true` on expected refusals, `[ErrorReporter.severity] = "Warn"` on 409/429 | Workers Logs shows bugs, not routine refusals, which today write a stack trace each. | S per class | Design (which are noise), then lint (every class with a 4xx status names one) |
| 8 | `packages/client/src/Member.atoms.ts:237,304`; `apps/inventory/src/web/lib/OfThisPage.rules.ts:95` | `NotSentElsewhere`, a sentence for the person, travels as a defect (`Effect.die`) to keep `E` unchanged. It reaches the screen only because `Cause.squash` returns the defect and `reasonOf` reads `reason`. A browser reporter would file it as a bug, and moving callers to `Cause.findErrorOption` (row 2) silently turns it into "Something went wrong". | A typed failure in `E` (widen the atom's error type), or row 2's `sayCause` handling the one known defect class explicitly | Keeps the "it was not sent, switch back" sentence true under any reporter or refactor. | M | Design |
| 9 | `packages/access/web/src/Session.atoms.ts:181` (`sessionFailure`), `SavedProgress.hook.ts:41,53,54`, `Upload.atoms.ts:61` (`ReadFailed`) | The wrapping error drops what it wraps. `SessionUnreadable {}` hides whether JSON, the decoder or a non-200 failed. `FileNotKept {}` drops `request.error` (QuotaExceeded vs SecurityError). | `cause: S.Defect()` on the error (with `Encoded` `cause: S.Json`), filled in `catch` / `onerror` | One log line says why the session could not be read, or why the file was not kept. | S each | Lint (a `catch`/`mapError` callback that ignores its argument) |
| 10 | `AddressLimit.service.ts:51`, `Models.service.ts:149`, `App.layer.ts:184`, `SignedIn.component.tsx:60` | `Effect.log*(message, rawValue)`: the JSON logger prints an `Error` as `{name, message}`, with no stack and no nested cause. | Pass a `Cause`: `Effect.logWarning(msg, Cause.fail(failed))`; the logger attaches `Cause.pretty` | The stack and the wrapped cause appear in Workers Logs. | S | Lint |
| 11 | `packages/tooling/tool/cli/src/bin.main.ts:46-50` | Hand renderer: `tapErrorTag("RepoError")`, plus `tapDefect` that rebuilds `Cause.die(defect)`, which drops the other reasons and annotations. With `disableErrorReporting: true`, any other typed failure exits 1 silently. | `Effect.tapCause` with `Cause.pretty(cause)` for everything but `CheckFailed`/`RepoError`, or `runMain({ teardown })` as skill rule 26 says | A failing CLI command always says why. | S | Mechanical |
| 12 | 16 `Effect.die("<string>")` (1.2) | A string defect: `Cause.pretty` prints the text with no class and no tag to search by. The global-`Error` ban leaves no tagged alternative. | One `Invariant` `S.TaggedError` in `@inventory/kernel` (`{ what: S.String }`): `Effect.die(Invariant.make({ what }))` | Logs and `error.kind` group by tag, with a real stack. | S | Lint (`Effect.die` of a string literal) |
| 13 | `packages/catalog/web/src/internal/spreadsheet/read.ts:210` (`file.arrayBuffer()`); dynamic `import()` at `read.ts:215,245,259`, `spreadsheet/index.ts:21`, `web/lib/Telemetry.layer.ts:61`, `BetterAuthClient.service.ts:111` | `Effect.promise` makes a file that vanished (NotReadableError) or a chunk missing after a deploy into a defect: "could not be read" or "Something went wrong". | `Effect.tryPromise` with a typed `FileProblem` / `ChunkNotLoaded` | The person reads "The file was moved, choose it again" or "A newer version is out, reload" instead of a generic failure. | S each | Design (the words) |
| 14 | `packages/drivers/better-auth/src/BetterAuth.hook.ts:62-65` | `Effect.runPromise` on the default runtime: a hook's defect (a D1 read inside a sign-up hook) bypasses the app's logger and reporter, and Better Auth logs it its own way. | `Effect.runPromiseExitWith(context)` with the caller's context (or `Effect.exit` + `ErrorReporter.report` before converting to `APIError`) | Sign-up and sign-in hook failures appear in the same log as everything else. | M | Mechanical |
| 15 | `packages/catalog/web/src/internal/result.ts:24,56`; `People.screen.tsx:172,406`; `Session.atoms.ts:323`; `ActivityPage.screen.tsx:47`; `ItemEditor.screen.tsx:328`; `Imports.atoms.ts:58`; `ReviewDraft.atoms.ts:669` | `Drawn<A>.error: O.Option<unknown>` erases `E`; `S.is(ImportNotFound)(squash(cause))` recovers it by shape. | `AsyncResult.error(result)` (typed `O.Option<E>`), `AsyncResult.isInterrupted`, `AsyncResult.matchWithError` (`onError`/`onDefect`) | The type-check sees which refusals a screen handles; an interrupt or a defect is not mistaken for "gone". | M | Mechanical |
| 16 | `Session.atoms.ts:413,428`, `SignedIn.component.tsx:42`, `Telemetry.layer.ts (web):55` | `Effect.ignore` / `orElseSucceed` with no record. The sign-out refusal before `signInAs` is intended, but invisible. | `Effect.ignore({ log: "Debug" \| "Warn", message })` | A swallowed refusal can still be found. | S | Lint (bare `Effect.ignore` in src) |
| 17 | `apps/inventory/src/server/Models.service.ts:192` (`inMemoryOn`) | `Effect.orElseSucceed(() => 400)`: every failure of the in-memory member Api reads as a 400 with no log (`bun run dev`). | `Effect.tapCause(Effect.logWarning)` before the 400, or `catchTag` on the declared refusal only | A developer sees why the model refused in dev. | S | Mechanical |
| 18 | CLI `Repo.service.ts:76,166,170,292`, `Workstation.service.ts:51`, `CheckRunner.task.ts:64`, `Release.task.ts:269`, `VendorSync.task.ts:158`; `ontology/src/Turtle.rules.ts:129,140`; `ontology/scripts/reason.ts:92,95,131,184`; web `lib/Settings.config.ts:29` | `String(cause)`: "[object Object]" for a plain object, no nested cause, no redaction. | `Formatter.format(cause)` (redacts, follows `cause`, handles cycles), or `Cause.pretty` for a defect | Readable, redacted messages. | S | Lint |
| 19 | `packages/client/src/SayError.rules.ts:396-401` (`isUndeclared`), `:355-358` (`LostLiveRead` regex) | Library failures sniffed by `instanceof Error` and by message text, because `@alchemy.run/domain` sends one plain `Error("Internal server error")` and a defect message. | `P.isError` (or `S.ErrorInstance()`) in place of `instanceof`. The real fix is upstream: a tagged defect in `@alchemy.run/domain` | Removes the one `instanceof Error` the ban forbids; the message match stays until upstream changes. | S | Mechanical / upstream |
| 20 | `packages/drivers/openrouter/src/internal/plan.ts:95-104` | Hand-rendered `` `${error.reason._tag}: ${error.message}` `` sliced to 300 characters. | `Effect.tapCause` + `Cause.pretty`, truncated, still annotated `ai.model` | Keeps the nested cause (HTTP status, body excerpt). The truncation stays the safety measure. | S | Design (how much provider text the log may hold) |
| 21 | `cli/.../SchemaIdiomsHook.task.ts:176,197`, `PrHook.task.ts:87` | `catchCause(() => none)` / `ignoreCause`: a broken hook is silent forever. | `Effect.ignoreCause({ log: "Debug" })`, or write the cause to a hook log file | A dead hook can be diagnosed. | S | Design (where hook output may go) |

Not opportunities: `Upload.atoms.ts:490-540` (interrupt checked first, `findErrorOption` for `LeftBehind`); `Api.atoms.ts:501-510`; `Observability.layer.ts`; `D1Error`/`BetterAuthError` (wrapped cause kept for the log, never sent); the Answerer's `AiUnavailable` (a wire type that should carry no cause, with the provider text logged in `plan.ts`).

---

## 3. Patterns worth a rule

Each pattern below gives a bad shape, a good shape (v4-checked, in the repo's import style), the law that would find
it, and the skill line to add. "Law" means a new `bun run beep laws <name>` read over the syntax tree, as `throw:check` is.

### P1. Say a Cause, never a squashed value

```ts
// Bad: an interrupt reads "Something went wrong"; a defect beside a failure is lost
if (Exit.isFailure(exit)) toastError(Cause.squash(exit.cause), { lead: O.none() })

// Good (in @inventory/client/SayError)
import * as Cause from "effect/Cause"
import * as O from "effect/Option"
export const sayCause = <E>(cause: Cause.Cause<E>): O.Option<Said> =>
  Cause.hasInterruptsOnly(cause)
    ? O.none() // ended on purpose: nothing to say
    : O.some(O.match(Cause.findErrorOption(cause), { onSome: (e) => sayError(e, { fields: {} }), onNone: () => ourSide }))
```

Law `squash`: refuse `Cause.squash` outside tests. Skill: "a failure reaches words as a `Cause` (`sayCause`); a
squashed value only in a test's assertion."

### P2. An interrupt is not a failure

```ts
// Bad
fiber.addObserver((exit) => { if (Exit.isFailure(exit)) showFailed(exit.cause) })
// Good
fiber.addObserver((exit) => {
  if (Exit.isFailure(exit) && !Cause.hasInterruptsOnly(exit.cause)) showFailed(exit.cause)
})
// Or, on an atom's result
if (AsyncResult.isInterrupted(result)) return
```

Law: hard to read structurally. P1's API makes it the default, and a reviewer check covers it. Skill: "before saying
or counting a failure, ask whether it is only an interrupt."

### P3. Log a failure as a Cause, not as a value

```ts
// Bad: JSON logger prints {name, message}; no stack, no nested cause
Effect.logWarning("The address limit could not be counted", failed.cause)
// Good: the logger attaches Cause.pretty as the line's cause
import * as Cause from "effect/Cause"
Effect.logWarning("The address limit could not be counted", Cause.fail(failed))
// A caught defect
Effect.tapDefect((defect) => Effect.logError("Reader stopped", Cause.die(defect)))
```

Law `log-cause`: refuse an `Effect.log*` argument that is an identifier or member named `cause`, `error`, `failed`,
`defect` or `refused`, unless it is wrapped in `Cause.*`. Skill: "a log line's failure is a `Cause`."

### P4. A wrapping error keeps what it wraps

```ts
// Bad: why the session answer was unreadable is gone
const sessionFailure = (cause: unknown) =>
  HttpClientError.isHttpClientError(cause) ? cause : SessionUnreadable.make({})
// Good
class SessionUnreadable extends S.TaggedError<SessionUnreadable, { readonly brand: unique symbol }>()(
  "SessionUnreadable",
  { cause: S.Defect() } // Encoded: { readonly _tag: "SessionUnreadable"; readonly cause: S.Json }
) {}
const sessionFailure = (cause: unknown) =>
  HttpClientError.isHttpClientError(cause) ? cause : SessionUnreadable.make({ cause })
```

Law `kept-cause`: refuse a `catch:` / `Effect.mapError` / `onerror` callback that ignores its parameter (`() =>`,
`(_x) =>`) and builds a `TaggedError`, unless the error is a wire rejection (it has `httpApiStatus`), which must carry
no cause. Skill: "server- or browser-local errors keep `cause: S.Defect()`; wire rejections keep none and log first."

### P5. A swallowed failure leaves a line

```ts
// Bad
browserRuntime.runFork(saveFile(scope, file).pipe(Effect.ignore))
// Good
browserRuntime.runFork(saveFile(scope, file).pipe(Effect.ignore({ log: "Warn", message: "The chosen file was not kept" })))
```

Law `ignore`: refuse bare `Effect.ignore` and `Effect.ignoreCause` in `src`, and an `Effect.orElseSucceed` whose
fallback sits next to no log, with a ledger for the CLI's tidy-ups (`repo.remove`, `chmod`). Skill: "choose a level
for every failure you drop."

### P6. A defect has a tag

```ts
// Bad
onNone: () => Effect.die("item count returned no row")
// Good (one class, @inventory/kernel)
export class Invariant extends S.TaggedError<Invariant, { readonly brand: unique symbol }>()("Invariant", {
  what: S.String
}) {}
onNone: () => Effect.die(Invariant.make({ what: "item count returned no row" }))
```

Law `die`: refuse `Effect.die(<string or template literal>)` and `Layer.effect(_, Effect.die("…"))`. Skill: "a
defect is `Invariant` or a named tagged error, never a string."

### P7. Every wire rejection states how it is reported

```ts
import * as ErrorReporter from "effect/ErrorReporter"
export class ImportNotFound extends S.TaggedError<ImportNotFound, { readonly brand: unique symbol }>()(
  "ImportNotFound",
  { reason: S.String },
  { httpApiStatus: 404 }
) {
  override readonly [ErrorReporter.ignore] = true // expected: not a line in Workers Logs
}
// 409 / 429: override readonly [ErrorReporter.severity] = "Warn" as const
```

Law `reported`: every class with `httpApiStatus` below 500 names `ErrorReporter.ignore` or `ErrorReporter.severity`.
That a class field on an `S.TaggedError` type-checks with `override` is unverified here; `HttpApiError` does the same
on `Schema.Error`. Skill: "a refusal says whether it is noise."

### P8. Render with Formatter, never String()

```ts
// Bad
RepoError.make({ path, message: `${path} could not be read: ${String(cause)}` })
// Good: redacts a Redacted, follows `cause`, survives cycles
import * as Formatter from "effect/Formatter"
RepoError.make({ path, message: `${path} could not be read: ${Formatter.format(cause)}` })
```

Law `stringify-failure`: refuse `String(x)` and `` `${x}` `` where `x` is a `catch` / `mapError` / `onFailure`
parameter. Skill: rule 56 already says this for causes; extend it to values.

### P9. An entry point that can fail answers, and reports

```ts
// Bad: a layer that cannot build makes Effect.runPromise reject; no headers, no Cause.pretty
serve: (request) => edge.contextEffect.pipe(Effect.flatMap(/* … */), Effect.orDie)
// Good
serve: (request) => edge.contextEffect.pipe(
  Effect.flatMap(/* … */),
  Effect.catchCause((cause) => Effect.logError("The app could not answer", cause).pipe(Effect.as(unsecuredAnswer())))
)
```

The same shape fits the reader worker (`Effect.runPromiseExit`, then a message carrying `S.Defect()`), the CLI
(`Effect.tapCause` with `Cause.pretty(cause)`), and `BetterAuth.hook`. Law: `promises:check` already lists the
promise entry points (`promiseEntryPoints`). It could require each one to go through `catchCause`, `tapCause` or
`*Exit`. Skill: rule 35 already says it; name the entry points.

---

## 4. Open product and architecture questions (Benjamin's)

1. **Is the browser an error sink at all?** Today a browser failure is a console line and nothing else. Should
   defects (only defects?) go to the collector through `/api/otlp` when telemetry is on, via a browser ErrorReporter?
   Or to a new endpoint when it is off?
2. **What does the person see for an interrupt?** Rows 2 and 15 assume nothing is said. Is that right everywhere,
   including a press the app cut off itself?
3. **What does the person see for a defect?** Today "Something went wrong on our side… reload before trying again"
   (`ourSide`) for the server's 500, and "Something went wrong, try again" for a browser defect. Should the browser
   case use the server's wording (it may not have gone through), and say a reference the person could quote?
4. **Are routine refusals logged?** Every 401/403/404/409/429 now writes an Info line with a stack. Ignore them,
   Warn for 409/429, or keep them as the record of who was refused what? `config-and-logs.md` asks the log to "name
   who acted and what failed", which argues for keeping a line without the stack.
5. **Are failures ever stored?** No row records a failure. Should a confirm or take-back that died leave an Activity
   entry ("Import 149 items: failed on our side"), so the after-confirm truth (`after-confirm.md`) covers the case
   where nothing was written?
6. **`NotSentElsewhere` as a defect** (row 8): keep it in the defect channel (and teach the reporter it is not a
   bug), or widen the write atoms' `E` so it is a typed refusal?
7. **`FileNotKept`** (row 1): how is it said? A toast when the file is chosen, a line in the Upload step, or nothing
   but a log line?
8. **Stacks on the wire**: when a defect crosses a boundary (reader worker → page, stored or sent), is it
   `S.Defect()` (no stack) or `S.Defect({ includeStack: true })`? The skill says the second, five app sites use the
   first, and `Observability.layer.ts` argues that what is printed is "safe by construction".
9. **Model worker logging** (row 6): the same Observability layer as the site, or its own?
10. **New chunk after a deploy** (row 13): what are the words, and does the page reload itself?

---

## 5. Conflicts

1. **Memory `no-global-error`: "Map a platform's rejection with `String(cause)`, not `instanceof Error`."** This
   prescribes the lossy shape that P4 and P8 replace. `S.Defect()` holds the rejection whole, and
   `Formatter.format` renders it without `String`. Suggested amendment: "keep it as `cause: S.Defect()`, render it
   with `Formatter.format`."
2. **Skill rule 8 (`cause: S.Defect({ includeStack: true })`) vs the code**: `D1.errors.ts:52`,
   `BetterAuth.errors.ts:76`, `Models.service.ts:92`, `AddressLimit.service.ts:32` and `Security.rules.ts:88` use
   `S.Defect()`. In memory both keep the stack; only the encoded form differs. Pick one and say why (question 8).
3. **Skill rule 26 (entrypoints render through `runMain` teardown) vs `bin.main.ts` and `ontology/scripts/reason.ts`**:
   both use `disableErrorReporting: true` plus per-tag taps, which is the recovered-cause pattern the rule forbids.
4. **Skill rule 36 (`die` only for invariants) vs `Member.atoms.ts:237,304` and `OfThisPage.rules.ts:95`**: a refusal
   meant for the person is thrown as a defect.
5. **`errors.md`: "`sayError(error)` … is the one place a failure becomes words"**: its parameter is `unknown`, so
   every caller with an `Exit` or `AsyncResult` must squash first. The standard as written forces P1's bad shape. It
   needs a `Cause`-taking sibling, with `sayError` kept for values (form problems, worker messages).
6. **`no-throw.md:30`: "At a Promise boundary, `runtime.runPromise`, which rejects with the squashed cause"**: correct
   as a description, but it presents squashing as the boundary's whole job. Rows 5 and 14 are exactly the places
   where the squashed rejection loses the cause and skips the reporter. Add "after `catchCause` or `tapCause` has
   reported it".
7. **Global-`Error` ban vs Effect's own surface**: `ErrorReporter.make`'s callback hands an `error: Error`,
   `Cause.squash` returns a global `Error` for interrupts, `S.Defect` decodes JSON with a `message` into an `Error`,
   and `@alchemy.run/domain` sends `new Error("Internal server error")`. Reading these is unavoidable. The ban should
   say "never construct or type our own failures as `Error`". `SayError.rules.ts:401` (`instanceof Error`) can become
   `P.isError`.
8. **`Observability.layer.ts:67-68` ("a typed error's `reason` is not part of `Cause.pretty`… safe by construction")
   vs P4**: `Cause.pretty` follows `error.cause` (`causePrettyError`). Adding `cause: S.Defect()` to more errors puts
   the wrapped value in the log line. That is the point, but a wrapped `SqlError` can quote row content, which
   `config-and-logs.md:30` forbids ("no row content beyond ids"). Before P4 spreads, check what a `D1Error`'s cause
   prints.
9. **`config-and-logs.md` "JSON in production" and "Failures are reported through `effect/ErrorReporter`"**: met by
   the site Worker, not by the model Worker (row 6) or the browser (row 3). The standard does not say which runtimes
   it covers.
