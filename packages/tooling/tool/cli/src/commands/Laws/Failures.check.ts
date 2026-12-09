/**
 * The failure laws, one for each mechanical shape of a failure, each held over
 * every code file (`internal/listed.ts`), as the idiom-rules laws are, with no ledger: the sweep that brought each in
 * left no place, so every place is refused. The one thing a reader must not break: each reads syntax only, and a test
 * is not read, since an assertion may squash a cause to compare it.
 *
 * **Details**
 *
 * - `squash:check`: a cause reaches words whole, through `failureOf` or `sayCause` of
 *   `@inventory/client/SayError.rules` or `toastCause` of `@inventory/client/Toast.browser`, never through
 *   `Cause.squash`, which turns an interrupt into an error the person then reads as "Something went wrong" and drops a
 *   defect that stands beside a failure.
 * - `cause-string:check`: a cause is made text by `Formatter.format` (`effect/Formatter`), never by `String(cause)` or
 *   `${cause}`, which read "[object Object]" for an object and lose a nested cause.
 * - `swallow:check`: a failure dropped on purpose names its log level: `Effect.ignore({ log: "Warn" })`, never a bare
 *   `Effect.ignore`, `Effect.ignoreCause` or a promise's `.catch(() => {})`, where nothing is ever known of it.
 * - `reporting:check`: every error class with a 4xx `httpApiStatus` declares how it is reported,
 *   `[ErrorReporter.severity]` at Warn for a 409 and a 429 and Info for the rest, so a refusal is one line with no
 *   stack at its level. Its safe fix gives an `S.TaggedError` refusal that asks Info and declares no severity the Info
 *   getter (`reportingRewrites`); a 409, a 429, a wrong level and any other base are a person's to write.
 * - `die:check`: a defect is a tagged error, `Invariant` of `@inventory/kernel/Invariant` or one named for what
 *   broke, never a text given to `Effect.die`. Unlike the others it reads tests too: a test's defect is searched for
 *   by its tag as well.
 *
 * What none reads is what the shapes laws leave out (`shapesLeftOut`), the kit's hashed files among it.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"

import type { RewriteDraft } from "../Fix/Fix.schema.ts"
import { shapesLeftOut } from "./Shapes.check.ts"
import {
  causeStrings,
  globalRuns,
  handWrittenAttributes,
  openScopes,
  replacedLoggers,
  squashes,
  strayMetrics,
  stringDies,
  swallows,
  undeclaredRefusals
} from "./internal/failuresCode.ts"
import type { ListedSource, ListedSpec } from "./internal/listed.ts"
import { listedLawOf, listedSentence } from "./internal/listed.ts"
import { reportingRewrites } from "./internal/reportingFix.ts"
import type { Node } from "./internal/tryCode.ts"

/**
 * What the squashed-cause law is.
 *
 * @category constants
 */
export const squashSpec: ListedSpec = {
  check: "squash:check",
  rule: "a cause reaches words whole, never through Cause.squash",
  instead:
    "a Cause.squash outside a test: it turns an interrupt into an error and drops a defect beside a failure. On a screen write failureOf(cause) for what there is to say (none for an interrupt), sayCause(cause, { fields }) for its words, both from @inventory/client/SayError.rules, or toastCause(cause, { lead }) for a toast, from @inventory/client/Toast.browser; to read a typed failure write Cause.findErrorOption(cause); to record a cause write Effect.logError(message, cause) or Cause.pretty(cause)",
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: squashes,
  exceptions: []
}

/**
 * What the cause-as-text law is.
 *
 * @category constants
 */
export const causeStringSpec: ListedSpec = {
  check: "cause-string:check",
  rule: "a cause is made text by Formatter.format, never by String(cause) or a template",
  instead:
    'a cause made text by String(cause) or ${cause} outside a test: an object reads "[object Object]" and a nested cause is lost. Write Formatter.format(cause) from effect/Formatter, or Cause.pretty(cause) for an Effect Cause',
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: causeStrings,
  exceptions: []
}

/**
 * What the silent-swallow law is.
 *
 * @category constants
 */
export const swallowSpec: ListedSpec = {
  check: "swallow:check",
  rule: "a failure dropped on purpose names its log level",
  instead:
    'a swallow that names no log level outside a test: write Effect.ignore({ log: "Warn", message: "what was dropped" }) in a pipe, or Effect.ignore(effect, { log: "Debug", message }) (Effect.ignoreCause takes the same), with Warn where the person loses something and Debug where nothing is lost; for a promise, log in the .catch on the app\'s runtime (runtime.runFork(Effect.logDebug(message, cause))) or make the call an Effect. If the person should know, say it on the screen instead of dropping it',
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: swallows,
  exceptions: []
}

/**
 * `laws swallow [file...]`: over the files named, or every file when none is.
 *
 * @category programs
 */
export const swallow = (only: ReadonlyArray<string>) => listedLawOf({ spec: swallowSpec, only })

/**
 * The lines `laws swallow` prints.
 *
 * @category formatting
 */
export const swallowSentence = listedSentence(swallowSpec)

/**
 * `laws squash [file...]`: over the files named, or every file when none is.
 *
 * @category programs
 */
export const squash = (only: ReadonlyArray<string>) => listedLawOf({ spec: squashSpec, only })

/**
 * `laws cause-string [file...]`: over the files named, or every file when none is.
 *
 * @category programs
 */
export const causeString = (only: ReadonlyArray<string>) => listedLawOf({ spec: causeStringSpec, only })

/**
 * The lines `laws squash` prints.
 *
 * @category formatting
 */
export const squashSentence = listedSentence(squashSpec)

/**
 * The lines `laws cause-string` prints.
 *
 * @category formatting
 */
export const causeStringSentence = listedSentence(causeStringSpec)

/**
 * What the declared-reporting law is.
 *
 * @category constants
 */
export const reportingSpec: ListedSpec = {
  check: "reporting:check",
  rule: "every error class with a 4xx status declares how it is reported",
  instead:
    'a class whose annotations give a 4xx httpApiStatus and whose body does not declare [ErrorReporter.severity] at the level its status asks for (Warn for a 409 and a 429, Info for the rest): in its body write override get [ErrorReporter.severity](): LogLevel.Severity { return "Info" } (a Domain.Rejection, whose Api decodes to its schema\'s type: override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"), with ErrorReporter from effect/ErrorReporter and LogLevel from effect/LogLevel, so the refusal is one line with no stack at its level',
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: undeclaredRefusals,
  fix: dual(2, (program: Node, read: ListedSource): ReadonlyArray<RewriteDraft> =>
    reportingRewrites({ program, read })
  ),
  exceptions: []
}

/**
 * What the text-defect law is.
 *
 * @category constants
 */
export const dieSpec: ListedSpec = {
  check: "die:check",
  rule: "a defect is a tagged error, never a text given to Effect.die",
  instead:
    "an Effect.die given a string or a template: write Effect.die(Invariant.make({ message })) with Invariant from @inventory/kernel/Invariant, saying what broke, or where the kernel is out of reach (a driver, the tooling) a tagged error of the package named for what broke. Effect.die is for a broken invariant only: a refusal the person reads is a typed failure",
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: dual(2, (program: Node, _read: ListedSource): ReadonlyArray<number> => stringDies(program)),
  exceptions: []
}

/**
 * `laws reporting [file...]`: over the files named, or every file when none is.
 *
 * @category programs
 */
export const reporting = (only: ReadonlyArray<string>) => listedLawOf({ spec: reportingSpec, only })

/**
 * The lines `laws reporting` prints.
 *
 * @category formatting
 */
export const reportingSentence = listedSentence(reportingSpec)

/**
 * `laws die [file...]`: over the files named, or every file when none is.
 *
 * @category programs
 */
export const die = (only: ReadonlyArray<string>) => listedLawOf({ spec: dieSpec, only })

/**
 * The lines `laws die` prints.
 *
 * @category formatting
 */
export const dieSentence = listedSentence(dieSpec)

/**
 * What the browser-runtime law is.
 *
 * @category constants
 */
export const runsSpec: ListedSpec = {
  check: "runs:check",
  rule: "browser code runs an Effect on the page's runtime, never on Effect's default one",
  instead:
    "an Effect.runFork, runPromise, runSync or another Effect.run* in browser code: it runs on Effect's default runtime, where the page's loggers, its tracer and its defect reporter are not, so a failure there reaches nobody. Run it on the page's runtime: pageRuntime().runFork(effect) from @beep/browser/PageRuntime (catalogRuntime() in the catalog screens, the runtime a review region is given), or make it an atom's Effect. A form that names the services it runs on (Effect.runForkWith(services)) is not refused",
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: globalRuns,
  exceptions: [
    {
      file: "packages/catalog/web/src/Reading/Reader.main.ts",
      places: 1,
      reason:
        'the file reader\'s Web Worker entry: a worker has no page runtime to run on, and this is where its one Effect starts, as a main is (Benjamin, 2026-11-29, decision "run-law-one-exception")'
    }
  ]
}

/**
 * `laws runs [file...]`: over the files named, or every file when none is.
 *
 * @category programs
 */
export const runs = (only: ReadonlyArray<string>) => listedLawOf({ spec: runsSpec, only })

/**
 * The lines `laws runs` prints.
 *
 * @category formatting
 */
export const runsSentence = listedSentence(runsSpec)

/**
 * What the kept-tracer-logger law is.
 *
 * @category constants
 */
export const loggersSpec: ListedSpec = {
  check: "loggers:check",
  rule: "a Logger.layer on the server keeps the tracer's logger, so a log line stays an event on its span",
  instead:
    "a Logger.layer([...]) that replaces the loggers and drops Logger.tracerLogger: Logger.layer replaces the whole set unless told otherwise, and then a log line is no longer an event on the span it was logged in. Install the shared layer (Logging.layer from @beep/observability/Logging), or list Logger.tracerLogger among the loggers, or pass { mergeWithExisting: true }",
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: replacedLoggers,
  exceptions: []
}

/**
 * `laws loggers [file...]`: over the files named, or every file when none is.
 *
 * @category programs
 */
export const loggers = (only: ReadonlyArray<string>) => listedLawOf({ spec: loggersSpec, only })

/**
 * The lines `laws loggers` prints.
 *
 * @category formatting
 */
export const loggersSentence = listedSentence(loggersSpec)

/**
 * What the span-keys law is.
 *
 * @category constants
 */
export const spanKeysSpec: ListedSpec = {
  check: "span-keys:check",
  rule: "a span attribute is written through the span helpers, whose keys are the registry's",
  instead:
    "a span attribute written by hand: Effect.annotateCurrentSpan, Effect.annotateSpans and an `attributes` in a span's options take any key, so a misspelt key, one of our own invention or one that holds what a person typed reaches the trace unseen. Write it with @beep/observability/Span, whose keys are the registry's (@beep/observability/Keys): Span.before({ ... }) and Span.after((answer) => ({ ... })) in the trailing-transform position of Effect.fn, Span.outcome() for how the work ended, Span.note({ ... }) from inside a body, Span.under({ ... }) for every span beneath. A key the registry lacks is added there first, as an id, a count, a size or a word from a fixed set (docs/standards/config-and-logs.md, Traces)",
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: handWrittenAttributes,
  exceptions: []
}

/**
 * `laws span-keys [file...]`: over the files named, or every file when none is.
 *
 * @category programs
 */
export const spanKeys = (only: ReadonlyArray<string>) => listedLawOf({ spec: spanKeysSpec, only })

/**
 * The lines `laws span-keys` prints.
 *
 * @category formatting
 */
export const spanKeysSentence = listedSentence(spanKeysSpec)

/**
 * What the metrics law is.
 *
 * @category constants
 */
export const metricsSpec: ListedSpec = {
  check: "metrics:check",
  rule: "a metric is declared in a .metrics.ts file and labelled through the meter helpers, whose labels are the allowed subset",
  instead:
    "a metric made or labelled out of place: Metric.counter, Metric.histogram and Effect's other makers outside a .metrics.ts file hide an instrument from whoever lists what the app measures, and Metric.withAttributes takes any label, so an organization's id, an import's id or what a person typed becomes a series nobody bounded. Declare the instrument once in a .metrics.ts file, and write on it with @beep/observability/Meter: Meter.put(instrument, { ... }, value), whose labels are the allowed subset (MetricLabel of @beep/observability/Keys); Meter.read(instrument, { ... }) reads it. A label the subset lacks is added there first, as a word from a bounded set and never an id (docs/standards/config-and-logs.md, Metrics)",
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: strayMetrics,
  exceptions: []
}

/**
 * `laws metrics [file...]`: over the files named, or every file when none is.
 *
 * @category programs
 */
export const metrics = (only: ReadonlyArray<string>) => listedLawOf({ spec: metricsSpec, only })

/**
 * The lines `laws metrics` prints.
 *
 * @category formatting
 */
export const metricsSentence = listedSentence(metricsSpec)

/**
 * What the scopes law is.
 *
 * @category constants
 */
export const scopesSpec: ListedSpec = {
  check: "scopes:check",
  rule: "a scope opened by hand is closed on every exit: its file holds the guard that closes it",
  instead:
    "a scope opened by hand with nothing to close it: Scope.make() hands back a scope no Effect.scoped or layer owns, so if the work that fills it fails, dies or is interrupted before the one line that closes it, what was built into it (an exporter's fibers, a socket, a timer) lives on with nobody holding it. Let Effect.scoped, a layer or Effect.acquireRelease own the scope where one can. Where the scope must outlive the fiber that opens it, close it on the way out in the same file: build(scope).pipe(Effect.onError((cause) => Scope.close(scope, Exit.failCause(cause)))) inside Effect.uninterruptibleMask, or Effect.acquireUseRelease with Scope.close as the release (docs/standards/config-and-logs.md, Teardown)",
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: openScopes,
  exceptions: []
}

/**
 * `laws scopes [file...]`: over the files named, or every file when none is.
 *
 * @category programs
 */
export const scopes = (only: ReadonlyArray<string>) => listedLawOf({ spec: scopesSpec, only })

/**
 * The lines `laws scopes` prints.
 *
 * @category formatting
 */
export const scopesSentence = listedSentence(scopesSpec)
