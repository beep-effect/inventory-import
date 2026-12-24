/**
 * A living document of check state: the `CheckDocument` reconciler service,
 * the `CheckReport` and `CheckDocumentSnapshot` records it holds, the
 * `CheckDocumentStamp` staleness order and the flush outcome.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as BI from "effect/BigInt"
import * as Bool from "effect/Boolean"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Latch from "effect/Latch"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Semaphore from "effect/Semaphore"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { CheckState } from "./CheckState.ts"
import { ManagedDocument } from "./ManagedDocument.schema.ts"
import { $I } from "./internal/identity.ts"

class UnstubbedCheckDocumentMemberError extends S.TaggedError<
  UnstubbedCheckDocumentMemberError,
  { readonly brand: unique symbol }
>($I.id("UnstubbedCheckDocumentMemberError"))(
  "UnstubbedCheckDocumentMemberError",
  {
    message: S.String.pipe(S.annotateKey({ description: "The test-double member that needs an override." }))
  },
  {
    description: "A CheckDocument test-double member was called without an override."
  }
) {}

const dies = (member: string): Effect.Effect<never> =>
  Effect.die(
    UnstubbedCheckDocumentMemberError.make({
      message: `CheckDocument.makeTest: ${member}() was called but not stubbed — pass a \`${member}\` override.`
    })
  )

/**
 * What a run knows about one of its checks: the authoritative state, and the presentation facts a renderer projects into the document.
 *
 * **Details**
 *
 * Only `state` is required. The rest exist because a status table needs them:
 * `title` when the display name differs from the registry key, `outcome` for
 * the one-line verdict cell, `url` for linking the check's name, and `detail`
 * for the per-check block a body region carries. A later report for the same
 * key **replaces** the whole entry — last write wins, per field and per check.
 *
 * **Example** (Construct a successful check report)
 *
 * ```ts
 * import { CheckReport } from "@beep/github-reporting/CheckDocument"
 *
 * const report = CheckReport.make({ state: "Pass", outcome: "clean" })
 * report.outcome // => "clean"
 * ```
 *
 * @see {@link CheckReport.Encoded} for fields such as `state` and `title`
 * @category models
 */
export class CheckReport extends S.Opaque<CheckReport, { readonly brand: unique symbol }>()(
  S.Struct({
    /** Where the check is now. The last reported state is the authoritative one. */
    state: CheckState.pipe(
      S.annotateKey({
        description: "Where the check is now. The last reported state is the authoritative one."
      })
    ),
    /** Display name, when it differs from the registry key. */
    title: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "Display name, when it differs from the registry key." })
    ),
    /** A one-line verdict, e.g. `in progress...` or `3 packages ready`. */
    outcome: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "A one-line verdict, e.g. `in progress...` or `3 packages ready`."
      })
    ),
    /** A pre-rendered markdown block of per-check detail. */
    detail: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "A pre-rendered markdown block of per-check detail." })
    ),
    /** Where the check's name should link. */
    url: S.optionalKey(S.String).pipe(S.annotateKey({ description: "Where the check's name should link." }))
  }).pipe(
    $I.annotate("CheckReport", {
      description:
        "What a run knows about one of its checks: the authoritative state, and the presentation facts a renderer projects into the document."
    })
  )
) {
  /**
   * Guards whether an unknown value is a {@link CheckReport}.
   *
   * @category predicates
   */
  static readonly is = S.is(CheckReport)
}

export declare namespace CheckReport {
  /**
   * `CheckReport` as it is encoded.
   *
   * @see {@link CheckReport} for the schema that checks fields such as `state` and `title`
   * @category models
   */
  export interface Encoded {
    readonly state: CheckState.Encoded
    readonly title?: string
    readonly outcome?: string
    readonly detail?: string
    readonly url?: string
  }
}

/**
 * An immutable check registry and its explicit first-report order.
 *
 * **Details**
 *
 * HashMap iteration has no insertion-order guarantee. Renderers traverse `order`
 * and look up entries in `checks`; replacing a check leaves its position intact.
 *
 * **Example** (Reading checks in first-report order)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as HashMap from "effect/HashMap"
 *
 * import { CheckDocumentSnapshot, CheckReport } from "@beep/github-reporting/CheckDocument"
 *
 * const snapshot = CheckDocumentSnapshot.make({
 *   checks: HashMap.make(["build", CheckReport.make({ state: "Pass" })]),
 *   order: ["build"]
 * })
 * A.join(
 *   A.map(snapshot.order, (key) => HashMap.getUnsafe(snapshot.checks, key).state),
 *   ", "
 * ) // => "Pass"
 * ```
 *
 * @see {@link CheckDocumentSnapshot.Encoded} for the `checks` and `order` fields
 * @category models
 */
export class CheckDocumentSnapshot extends S.Opaque<CheckDocumentSnapshot, { readonly brand: unique symbol }>()(
  S.Struct({
    checks: S.HashMap(S.String, CheckReport).pipe(S.annotateKey({ description: "The latest report for each check." })),
    order: S.Array(S.String).pipe(S.annotateKey({ description: "Check keys in first-report order." }))
  }).pipe(
    $I.annotate("CheckDocumentSnapshot", {
      description: "An immutable check registry and its explicit first-report order."
    })
  )
) {
  /**
   * Guards whether an unknown value is a {@link CheckDocumentSnapshot}.
   *
   * @category predicates
   */
  static readonly is = S.is(CheckDocumentSnapshot)
}

export declare namespace CheckDocumentSnapshot {
  /**
   * `CheckDocumentSnapshot` as it is encoded.
   *
   * @see {@link CheckDocumentSnapshot} for the schema that checks the `checks` and `order` fields
   * @category models
   */
  export interface Encoded {
    readonly checks: HashMap.HashMap<string, CheckReport.Encoded>
    readonly order: ReadonlyArray<string>
  }
}

interface UnadmittedRegistryState {
  readonly checks: HashMap.HashMap<string, CheckReport>
  readonly order: ReadonlyArray<string>
}

const CheckDocumentErrorKind = LiteralKit(["Render", "Read", "Sink"]).pipe(
  $I.annotate("CheckDocumentErrorKind", {
    description: "Which phase failed: regenerating the document, reading it back, or writing it."
  })
)

type CheckDocumentErrorKind = typeof CheckDocumentErrorKind.Type

const KIND_PROSE: R.ReadonlyRecord<CheckDocumentErrorKind, string> = {
  Render: "The check document could not be regenerated from the reported state",
  Read: "Reading the check document's current text failed",
  Sink: "Writing the check document failed"
}

/**
 * Raised when the check document cannot be regenerated, read back or written.
 *
 * **Details**
 *
 * `Render` — projecting the registry onto the document failed, almost always
 * because a reported `detail` contains a line the region scanner would read
 * as a marker; the underlying `ManagedDocumentError` rides in `cause`.
 * `Read` — the sink's read-back of the live document failed; its error rides
 * in `cause`. `Sink` — the consumer's write effect failed; its error rides in
 * `cause`. Callers of `flush` branch on `kind`; the background reconciler
 * never fails a fiber with this — it logs and retries on the next report.
 *
 * **Example** (Describe a failed document read)
 *
 * ```ts
 * import { CheckDocumentError } from "@beep/github-reporting/CheckDocument"
 *
 * const error = CheckDocumentError.make({ kind: "Read" })
 * error.message // => "Reading the check document's current text failed"
 * ```
 *
 * @see {@link CheckDocumentError.Encoded} for fields such as `_tag` and `kind`
 * @category errors
 */
export class CheckDocumentError extends S.TaggedError<CheckDocumentError, { readonly brand: unique symbol }>(
  $I.id("CheckDocumentError")
)(
  "CheckDocumentError",
  {
    /** Which phase failed: regenerating the document, reading it back, or writing it. */
    kind: CheckDocumentErrorKind.pipe(
      S.annotateKey({
        description: "Which phase failed: regenerating the document, reading it back, or writing it."
      })
    ),
    /** The underlying failure. */
    cause: S.optionalKey(S.Defect()).pipe(S.annotateKey({ description: "The underlying failure." }))
  },
  {
    description: "Raised when the check document cannot be regenerated, read back or written."
  }
) {
  /**
   * Describes the failed reconciliation phase independently of its underlying cause.
   *
   * **Example** (Read the sink failure message)
   *
   * ```ts
   * import { CheckDocumentError } from "@beep/github-reporting/CheckDocument"
   *
   * CheckDocumentError.make({ kind: "Sink" }).message // => "Writing the check document failed"
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return KIND_PROSE[this.kind]
  }
}

export declare namespace CheckDocumentError {
  /**
   * `CheckDocumentError` as it is encoded.
   *
   * @see {@link CheckDocumentError} for the schema that checks fields such as `_tag` and `kind`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CheckDocumentError"
    readonly kind: "Render" | "Read" | "Sink"
    readonly cause?: S.Json
  }
}

/**
 * A run's identity for staleness ordering: when it started and which run it is.
 *
 * **Details**
 *
 * Two delayed workflows can race for one document — a re-run's stale pass
 * must not overwrite a newer run's regions. The ordering is **total**:
 * `at` compares first (by DateTime order when both sides parse, treating
 * zone-less timestamps as UTC, lexically otherwise), `runId` breaks ties
 * (exactly for decimal integers, numerically for other finite spellings,
 * lexically otherwise), and two equal stamps compare
 * as at-least-as-recent — a run may refine its own regions.
 *
 * **Example** (Construct a stable run identity)
 *
 * ```ts
 * import { CheckDocumentStamp } from "@beep/github-reporting/CheckDocument"
 *
 * CheckDocumentStamp.make({ at: "2026-01-01T00:00:00Z", runId: "42" }).runId // => "42"
 * ```
 *
 * @see {@link CheckDocumentStamp.Encoded} for the `at` and `runId` fields
 * @category models
 */
export class CheckDocumentStamp extends S.Opaque<CheckDocumentStamp, { readonly brand: unique symbol }>()(
  S.Struct({
    /** When the run started — ideally an ISO-8601 instant. */
    at: S.String.pipe(S.annotateKey({ description: "When the run started — ideally an ISO-8601 instant." })),
    /** The run's identifier — on GitHub, `GITHUB_RUN_ID`. */
    runId: S.String.pipe(S.annotateKey({ description: "The run's identifier — on GitHub, `GITHUB_RUN_ID`." }))
  }).pipe(
    $I.annotate("CheckDocumentStamp", {
      description: "A run's identity for staleness ordering: when it started and which run it is."
    })
  )
) {
  /**
   * Guards whether an unknown value is a {@link CheckDocumentStamp}.
   *
   * @category predicates
   */
  static readonly is = S.is(CheckDocumentStamp)

  /**
   * Is `incoming` allowed to overwrite regions stamped `existing`?
   *
   * **Details**
   *
   * Total and reflexive: equal stamps answer `true`, so a run always may
   * rewrite what it wrote itself. Only a strictly older `incoming` answers
   * `false`.
   *
   * `at` compares as instants when both sides parse as dates and lexically
   * otherwise. A tie falls to `runId`: exact for decimal integers, numeric for
   * other finite spellings, lexical otherwise. A blank `runId` (plausible when
   * `GITHUB_RUN_ID` is unset in a local or self-hosted run) compares
   * lexically, so it never ties `"0"` and never outranks `"-1"`.
   *
   * @category predicates
   */
  static readonly isAtLeastAsRecent: {
    /**
     * Data-first: compare `incoming` against `existing`.
     *
     * **Example** (Break timestamp ties by run identifier)
     *
     * ```ts
     * import { CheckDocumentStamp } from "@beep/github-reporting/CheckDocument"
     *
     * const existing = { at: "2026-01-01T00:00:00Z", runId: "41" }
     * const incoming = { at: existing.at, runId: "42" }
     * CheckDocumentStamp.isAtLeastAsRecent(incoming, existing) // => true
     * ```
     */
    (incoming: CheckDocumentStamp.Encoded, existing: CheckDocumentStamp.Encoded): boolean
    /**
     * Data-last: fix `existing` first for use in a pipe.
     *
     * **Example** (Pipe an incoming stamp against an existing stamp)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import { CheckDocumentStamp } from "@beep/github-reporting/CheckDocument"
     *
     * const existing = { at: "2026-01-01T00:00:00Z", runId: "41" }
     * pipe({ at: existing.at, runId: "42" }, CheckDocumentStamp.isAtLeastAsRecent(existing)) // => true
     * ```
     */
    (existing: CheckDocumentStamp.Encoded): (incoming: CheckDocumentStamp.Encoded) => boolean
  } = dual(2, (incoming: CheckDocumentStamp.Encoded, existing: CheckDocumentStamp.Encoded): boolean => {
    const at = compareAt(incoming.at, existing.at)
    if (at !== 0) {
      return at > 0
    }
    return compareRunId(incoming.runId, existing.runId) >= 0
  })
}

export declare namespace CheckDocumentStamp {
  /**
   * `CheckDocumentStamp` as it is encoded.
   *
   * @see {@link CheckDocumentStamp} for the schema that checks the `at` and `runId` fields
   * @category models
   */
  export interface Encoded {
    readonly at: string
    readonly runId: string
  }
}

const compareAt: {
  (right: string): (left: string) => number
  (left: string, right: string): number
} = dual(2, (left: string, right: string): number =>
  O.match(O.all([DateTime.make(left), DateTime.make(right)]), {
    onNone: () => Str.Order(left, right),
    onSome: ([leftAt, rightAt]) => DateTime.Order(leftAt, rightAt)
  })
)

const DecimalRunId = S.Trim.pipe(
  S.decodeTo(
    S.String.check(
      S.isPattern(/^[+-]?\d+$/, {
        description: "A signed or unsigned decimal integer, without a fractional or exponent part."
      })
    )
  ),
  $I.annotate("DecimalRunId", {
    description: "A decimal integer run identifier that can be compared without rounding."
  }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

const BlankRunId = S.String.check(
  S.isPattern(/^\s*$/u, {
    description: "A run identifier containing only whitespace."
  })
).pipe(
  $I.annotate("BlankRunId", {
    description: "A blank run identifier."
  }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

const parseFiniteRunId = S.decodeUnknownOption(S.FiniteFromString)

const compareNumericOrLexical: {
  (right: string): (left: string) => number
  (left: string, right: string): number
} = dual(2, (left: string, right: string): number => {
  if (BlankRunId.is(left) || BlankRunId.is(right)) {
    return Str.Order(left, right)
  }
  return O.match(O.all([parseFiniteRunId(left), parseFiniteRunId(right)]), {
    onNone: () => Str.Order(left, right),
    onSome: ([leftId, rightId]) => Num.Order(leftId, rightId)
  })
})

const compareRunId: {
  (right: string): (left: string) => number
  (left: string, right: string): number
} = dual(2, (left: string, right: string): number =>
  O.match(
    O.all([
      O.flatMap(DecimalRunId.decodeUnknownOption(left), BI.fromString),
      O.flatMap(DecimalRunId.decodeUnknownOption(right), BI.fromString)
    ]),
    {
      onNone: () => compareNumericOrLexical(left, right),
      onSome: ([leftId, rightId]) => BI.Order(leftId, rightId)
    }
  )
)

const stampOf = (meta: R.ReadonlyRecord<string, string>): O.Option<CheckDocumentStamp.Encoded> =>
  O.map(O.all([R.get(meta, "at"), R.get(meta, "runId")]), ([at, runId]) => ({ at, runId }))

const maxStampOf = (
  regions: ReadonlyArray<{ readonly meta: R.ReadonlyRecord<string, string> }>
): O.Option<CheckDocumentStamp.Encoded> =>
  A.reduce(regions, O.none<CheckDocumentStamp.Encoded>(), (best, region) =>
    O.match(stampOf(region.meta), {
      onNone: () => best,
      onSome: (stamp) =>
        O.match(best, {
          onNone: () => O.some(stamp),
          onSome: (current) => (CheckDocumentStamp.isAtLeastAsRecent(stamp, current) ? O.some(stamp) : best)
        })
    })
  )

/**
 * The result of a document reconciliation pass: written, unchanged or stale.
 *
 * **Details**
 *
 * `Written` — the render changed and the sink wrote it. `Unchanged` — the
 * render was byte-identical, so no write was issued. `Stale` — the document
 * already carries regions from a more recent run, so the pass was dropped
 * without writing (only possible when {@link CheckDocumentOptions} supplies `stamp`).
 *
 * **Example** (Validate a reconciliation outcome)
 *
 * ```ts
 * import { CheckFlushOutcome } from "@beep/github-reporting/CheckDocument"
 *
 * CheckFlushOutcome.is("Stale") // => true
 * ```
 *
 * @see {@link CheckFlushOutcome.Encoded} for the input alternatives including `"Written"` and `"Unchanged"`
 * @category models
 */
export const CheckFlushOutcome = LiteralKit(["Written", "Unchanged", "Stale"]).pipe(
  $I.annotate("CheckFlushOutcome", {
    description: "The result of a document reconciliation pass: written, unchanged or stale."
  }),
  withStatics((schema) => ({
    /**
     * Decodes an unknown value into a {@link CheckFlushOutcome} in `Effect`.
     *
     * @category converting
     */
    decodeUnknownEffect: S.decodeUnknownEffect(schema)
  }))
)

export type CheckFlushOutcome = typeof CheckFlushOutcome.Type

export declare namespace CheckFlushOutcome {
  /**
   * `CheckFlushOutcome` as it is encoded.
   *
   * @see {@link CheckFlushOutcome} for the schema that distinguishes the cases including `"Written"` and `"Unchanged"`
   * @category models
   */
  export type Encoded = "Written" | "Unchanged" | "Stale"
}

/**
 * How a rendered document leaves the process: the narrow sink contract.
 *
 * **Details**
 *
 * The function form is one rendered document in, one write effect out —
 * nothing else. The write's success value is ignored; a failure surfaces as
 * {@link CheckDocumentError} with `kind: "Sink"`. Provide any services the
 * effects need when constructing the sink — the reconciler runs them as
 * given.
 *
 * The object form adds an optional `read`: the live document's current text,
 * fetched at the start of every pass and used as the base to reconcile
 * against instead of the last text this process wrote. `undefined` means
 * "nothing there yet" — a fresh document. A failed read surfaces as
 * `kind: "Read"`. A bare function is exactly `{ write }`.
 *
 * @category models
 */
export type CheckDocumentSink<E = unknown> =
  | ((rendered: string) => Effect.Effect<unknown, E>)
  | {
      /** Write one rendered document. */
      readonly write: (rendered: string) => Effect.Effect<unknown, E>
      /** The live document's current text, or `undefined` for none yet. */
      readonly read?: Effect.Effect<string | undefined, E> | undefined
    }

/**
 * Options for {@link CheckDocument.layer}.
 *
 * @category models
 */
export interface CheckDocumentOptions<E = unknown> {
  /**
   * Debounce parameters: `quiet` is the trailing settle window, `maxWait`
   * the staleness bound under a steady stream of reports. Defaults: 500
   * milliseconds and 3 seconds.
   */
  readonly debounce?:
    | { readonly quiet?: Duration.Input | undefined; readonly maxWait?: Duration.Input | undefined }
    | undefined
  /**
   * The document text to reconcile against initially — a PR body fetched
   * once at startup, so human content outside the managed regions survives.
   * Defaults to empty: a fresh document.
   */
  readonly initial?: string | undefined
  /** Which document, within that namespace. */
  readonly key: string
  /** The managed document's namespace, e.g. your action's name. */
  readonly namespace: string
  /**
   * The pure projection from registry state to region entries.
   *
   * **Gotchas**
   *
   * Called with the full snapshot on every reconcile pass; returns the
   * regions to replace, keyed however the consumer's document is laid out —
   * typically one region per check plus a shared status table. It must be a
   * pure function of the snapshot: rendering the same state twice must
   * produce the same entries, because byte-identical output is what
   * suppresses the write.
   */
  readonly render: (snapshot: CheckDocumentSnapshot) => ReadonlyArray<readonly [key: string, content: string]>
  /** Where the rendered document goes. */
  readonly sink: CheckDocumentSink<E>
  /**
   * How long one sink write — or one read-back, when the sink carries a
   * `read` — may run before the pass fails with `kind: "Sink"` (or
   * `kind: "Read"`). Default: 30 seconds.
   *
   * **Details**
   *
   * The reconciler serializes passes behind one permit, and the finalizer's
   * last flush waits on that same permit — so a sink that never resolves
   * would otherwise stall every later pass AND scope teardown. The bound
   * turns a hung write into the ordinary sink failure path: a background
   * pass logs and retries on the next report, `flush` surfaces the typed
   * error.
   */
  readonly sinkTimeout?: Duration.Input | undefined
  /**
   * This run's identity, for staleness ordering against other runs.
   *
   * **Details**
   *
   * A **per-run constant** — mint it once at startup, never per pass. When
   * present, every region a pass writes carries `at`/`runId` metadata, and a
   * pass whose stamp is strictly older than the most recent stamp already on
   * the document is **dropped** rather than written, so a delayed re-run can
   * never clobber a newer run's regions. Equal stamps pass: a run may refine
   * its own regions. Regions without a stamp are not evidence of a newer run
   * and never cause a drop.
   *
   * The constant is what preserves write suppression: the same run rendering
   * the same state produces byte-identical text (stamp included), so no
   * write is issued. The accepted corner is that a content-identical pass
   * therefore does not refresh the document's stamp to "now" — suppression
   * wins — which is sound because only strictly-older stamps drop.
   */
  readonly stamp?: CheckDocumentStamp.Encoded | undefined
}

/**
 * The members of the {@link CheckDocument} service: `report` a check's state,
 * read the `checks` registry and `flush` the document.
 *
 * @category services
 */
export interface CheckDocumentShape {
  /** The registry as of now, with its explicit first-report order. */
  readonly checks: Effect.Effect<CheckDocumentSnapshot>
  /**
   * Reconcile immediately, skipping the debounce.
   *
   * **Details**
   *
   * Rendering unchanged state issues no write. Call it at the end of a run;
   * the layer's finalizer also runs it, so the last burst of reports lands
   * even when the scope closes inside the quiet window. The outcome says
   * what the pass did — `Written`, `Unchanged` or `Stale`.
   */
  readonly flush: Effect.Effect<CheckFlushOutcome, CheckDocumentError>
  /**
   * Record a check's current state and schedule a reconcile.
   *
   * **Details**
   *
   * Never fails and never blocks on the write — the state lands in the
   * registry, and the debounced background pass projects it. An entry that
   * is not a valid `CheckReport` dies here, at the caller's `report`, so it
   * never reaches the background pass, the `checks` read or the final flush,
   * where it would poison the registry for the run. Reporting the
   * same key again replaces the entry; resolution is **not** terminal, so
   * `Pass` followed by `Fail` leaves `Fail` even inside one debounce window.
   */
  readonly report: {
    /**
     * Data-first: pass the check name and its report together.
     *
     * **Example** (Report a check directly)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { dual } from "effect/Function"
     *
     * import type { CheckDocumentShape } from "@beep/github-reporting/CheckDocument"
     * import { CheckDocument, CheckReport } from "@beep/github-reporting/CheckDocument"
     *
     * const double: CheckDocumentShape = CheckDocument.makeTest({
     *   report: dual(2, (_self: string, _report: CheckReport) => Effect.void)
     * })
     * Effect.isEffect(double.report("build", CheckReport.make({ state: "Pass" }))) // => true
     * ```
     */
    (self: string, report: CheckReport): Effect.Effect<void>
    /**
     * Data-last: supply the report first for use in a pipe.
     *
     * **Example** (Pipe a check name into a report)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { dual, pipe } from "effect/Function"
     *
     * import type { CheckDocumentShape } from "@beep/github-reporting/CheckDocument"
     * import { CheckDocument, CheckReport } from "@beep/github-reporting/CheckDocument"
     *
     * const double: CheckDocumentShape = CheckDocument.makeTest({
     *   report: dual(2, (_self: string, _report: CheckReport) => Effect.void)
     * })
     * Effect.isEffect(pipe("build", double.report(CheckReport.make({ state: "Pass" })))) // => true
     * ```
     */
    (report: CheckReport): (self: string) => Effect.Effect<void>
  }
}

/**
 * A living document of check state: an in-process registry the run reports
 * into, debounced onto a marker-delimited document, written through a narrow
 * sink.
 *
 * **Details**
 *
 * **Push, not pull.** The run owns its checks and knows when they resolve;
 * nothing here polls GitHub. Consumers call `report` as states change, and a
 * background fiber projects the registry onto a {@link ManagedDocument} —
 * regions replaced from current state, so a check that resolves many times
 * updates its region in place instead of appending.
 *
 * The debounce is **trailing with a max-wait, never leading**: a burst of
 * reports coalesces into one write carrying the *final* state, and a steady
 * stream still surfaces progress every `maxWait`. A pass that renders
 * byte-identical text issues no write at all.
 *
 * `layer` mints fresh state per call — one layer per document. Bind it to a
 * `const` if two parts of a program must share one registry.
 *
 * **Example** (Rendering a check status table)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as Effect from "effect/Effect"
 * import * as HashMap from "effect/HashMap"
 * import * as Layer from "effect/Layer"
 * import * as P from "effect/Predicate"
 *
 * import { CheckDocument, CheckReport } from "@beep/github-reporting/CheckDocument"
 * import { GitHubMarkdown } from "@beep/github-reporting/GitHubMarkdown"
 *
 * const layer = CheckDocument.layer({
 *   namespace: "my-action",
 *   key: "release-validation",
 *   render: ({ checks, order }) => [
 *     [
 *       "header",
 *       GitHubMarkdown.table(
 *         ["Check", "Outcome"],
 *         A.map(order, (key) => {
 *           const check = HashMap.getUnsafe(checks, key)
 *           return [key, P.isUndefined(check.outcome) ? check.state : check.outcome]
 *         })
 *       )
 *     ]
 *   ],
 *   sink: (rendered) => Effect.log(rendered)
 * })
 *
 * const program = Effect.gen(function* () {
 *   const doc = yield* CheckDocument
 *   yield* doc.report("build", CheckReport.make({ state: "Running" }))
 *   yield* doc.report("build", CheckReport.make({ state: "Pass", outcome: "clean" }))
 *   yield* doc.flush
 * })
 * Effect.isEffect(program) && Layer.isLayer(layer) // => true
 * ```
 *
 * @category services
 */
export class CheckDocument extends Context.Service<CheckDocument, CheckDocumentShape>()($I.id("CheckDocument")) {
  /**
   * The reconciler over one document.
   *
   * **Details**
   *
   * Forks the debounce fiber into the layer's scope and registers a
   * finalizer that flushes once more on the way out, so the scope closing
   * mid-window cannot strand the final state. A background pass that fails
   * logs a structured warning and leaves the registry intact — the next
   * report retries it; only `flush` surfaces the typed error.
   *
   * **Example** (Construct a document reconciler layer)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   *
   * import { CheckDocument } from "@beep/github-reporting/CheckDocument"
   *
   * const layer = CheckDocument.layer({
   *   namespace: "my-action",
   *   key: "checks",
   *   render: () => [["summary", "No checks yet"]],
   *   sink: () => Effect.void
   * })
   * Layer.isLayer(layer) // => true
   * ```
   *
   * @category layers
   */
  static layer<E>(options: CheckDocumentOptions<E>): Layer.Layer<CheckDocument> {
    return Layer.effect(CheckDocument, makeCheckDocument(options))
  }

  /**
   * An inert double; unstubbed members die naming themselves.
   *
   * **Example** (Stub an immediate flush)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { CheckDocument } from "@beep/github-reporting/CheckDocument"
   *
   * const double = CheckDocument.makeTest({ flush: Effect.succeed("Unchanged") })
   * Effect.isEffect(double.flush) // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<CheckDocumentShape>): CheckDocumentShape => {
    const report: CheckDocumentShape["report"] = P.isUndefined(overrides?.report)
      ? dual(2, (_self: string, _report: CheckReport): Effect.Effect<void> => dies("report"))
      : overrides.report
    const checks: CheckDocumentShape["checks"] = P.isUndefined(overrides?.checks) ? dies("checks") : overrides.checks
    const flush: CheckDocumentShape["flush"] = P.isUndefined(overrides?.flush) ? dies("flush") : overrides.flush
    return { report, checks, flush }
  }

  /**
   * {@link CheckDocument.makeTest} behind a `Layer`.
   *
   * **Example** (Provide a test document service)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   *
   * import { CheckDocument } from "@beep/github-reporting/CheckDocument"
   *
   * const layer = CheckDocument.layerTest({ flush: Effect.succeed("Unchanged") })
   * Layer.isLayer(layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<CheckDocumentShape>): Layer.Layer<CheckDocument> =>
    Layer.sync(CheckDocument, () => {
      const service = CheckDocument.makeTest(overrides)
      const report: CheckDocumentShape["report"] = service.report
      const checks: CheckDocumentShape["checks"] = service.checks
      const flush: CheckDocumentShape["flush"] = service.flush
      return CheckDocument.of({ report, checks, flush })
    })
}

type NormalizedSink<E> = Exclude<CheckDocumentSink<E>, (rendered: string) => Effect.Effect<unknown, E>>

interface ReconcileContext<E> {
  readonly checksRef: Ref.Ref<UnadmittedRegistryState>
  readonly options: CheckDocumentOptions<E>
  readonly passTimeout: Duration.Input
  readonly sink: NormalizedSink<E>
  readonly staleLoggedRef: Ref.Ref<boolean>
  readonly stampMeta: O.Option<R.ReadonlyRecord<string, string>>
  readonly writtenRef: Ref.Ref<string>
}

const readCurrent = <E>(context: ReconcileContext<E>): Effect.Effect<string, CheckDocumentError> =>
  O.match(O.fromUndefinedOr(context.sink.read), {
    onNone: () => Ref.get(context.writtenRef),
    onSome: (read) =>
      read.pipe(
        Effect.timeout(context.passTimeout),
        Effect.mapBoth({
          onFailure: (cause) => CheckDocumentError.make({ kind: "Read", cause }),
          onSuccess: (text) => (P.isUndefined(text) ? "" : text)
        })
      )
  })

const dropStale = Effect.fnUntraced(function* (input: {
  readonly staleLoggedRef: Ref.Ref<boolean>
  readonly incoming: CheckDocumentStamp.Encoded
  readonly existing: CheckDocumentStamp.Encoded
}): Effect.fn.Return<CheckFlushOutcome> {
  const alreadyLogged = yield* Ref.getAndSet(input.staleLoggedRef, true)
  const message = `CheckDocument pass dropped: the document carries a more recent run's regions (incoming ${input.incoming.at}/${input.incoming.runId}, existing ${input.existing.at}/${input.existing.runId})`
  yield* Bool.match(alreadyLogged, {
    onTrue: () => Effect.logDebug(message),
    onFalse: () => Effect.logInfo(message)
  })
  return CheckFlushOutcome.Enum.Stale
})

const isStalePass = Effect.fnUntraced(function* <E>(input: {
  readonly context: ReconcileContext<E>
  readonly document: ManagedDocument
}): Effect.fn.Return<boolean> {
  const incoming = O.fromUndefinedOr(input.context.options.stamp)
  if (O.isNone(incoming)) {
    return false
  }
  const existing = maxStampOf(input.document.regions)
  if (O.isSome(existing) && !CheckDocumentStamp.isAtLeastAsRecent(incoming.value, existing.value)) {
    yield* dropStale({
      staleLoggedRef: input.context.staleLoggedRef,
      incoming: incoming.value,
      existing: existing.value
    })
    return true
  }
  yield* Ref.set(input.context.staleLoggedRef, false)
  return false
})

const writeRendered = Effect.fnUntraced(function* <E>(input: {
  readonly context: ReconcileContext<E>
  readonly text: string
}): Effect.fn.Return<void, CheckDocumentError> {
  yield* input.context.sink.write(input.text).pipe(
    Effect.timeout(input.context.passTimeout),
    Effect.mapError((cause) => CheckDocumentError.make({ kind: "Sink", cause }))
  )
  yield* Ref.set(input.context.writtenRef, input.text)
})

const reconcileOnce = Effect.fn("CheckDocument.reconcile")(function* <E>(
  context: ReconcileContext<E>
): Effect.fn.Return<CheckFlushOutcome, CheckDocumentError> {
  const got = yield* Ref.get(context.checksRef)
  const checks = CheckDocumentSnapshot.make(got)
  const current = yield* readCurrent(context)
  const document = yield* ManagedDocument.parse({
    namespace: context.options.namespace,
    key: context.options.key,
    text: current
  }).pipe(Effect.mapError((cause) => CheckDocumentError.make({ kind: "Render", cause })))
  if (yield* isStalePass({ context, document })) {
    return CheckFlushOutcome.Enum.Stale
  }
  const entries = context.options.render(checks)
  const next = yield* document
    .withRegions(
      O.match(context.stampMeta, {
        onNone: () => entries,
        onSome: (stampMeta) => A.map(entries, ([key, content]) => [key, content, stampMeta] as const)
      })
    )
    .pipe(Effect.mapError((cause) => CheckDocumentError.make({ kind: "Render", cause })))
  if (next.text === current) {
    return CheckFlushOutcome.Enum.Unchanged
  }
  yield* writeRendered({ context, text: next.text })
  return CheckFlushOutcome.Enum.Written
})

const awaitSettled = Effect.fnUntraced(function* (input: {
  readonly versionRef: Ref.Ref<number>
  readonly quietMillis: number
  readonly maxWaitMillis: number
}): Effect.fn.Return<void> {
  const start = yield* Clock.currentTimeMillis
  let settled = false
  while (!settled) {
    const before = yield* Ref.get(input.versionRef)
    const pollingAt = yield* Clock.currentTimeMillis
    const remaining = Num.max(0, input.maxWaitMillis - (pollingAt - start))
    yield* Effect.sleep(Num.min(input.quietMillis, remaining))
    const after = yield* Ref.get(input.versionRef)
    const now = yield* Clock.currentTimeMillis
    settled = after === before || now - start >= input.maxWaitMillis
  }
})

const debounceLoop = Effect.fnUntraced(function* (input: {
  readonly signal: Latch.Latch
  readonly versionRef: Ref.Ref<number>
  readonly quietMillis: number
  readonly maxWaitMillis: number
  readonly flush: Effect.Effect<CheckFlushOutcome, CheckDocumentError>
}): Effect.fn.Return<void> {
  while (true) {
    yield* input.signal.await
    yield* input.signal.close
    yield* awaitSettled({
      versionRef: input.versionRef,
      quietMillis: input.quietMillis,
      maxWaitMillis: input.maxWaitMillis
    })
    yield* input.flush.pipe(
      Effect.catch((failure) =>
        Effect.logWarning(`CheckDocument reconcile failed (${failure.kind}); retrying on the next report`)
      )
    )
  }
})

const resolveDebounce = (debounce: CheckDocumentOptions<unknown>["debounce"]) => {
  const quietMillis = Duration.toMillis(P.isUndefined(debounce?.quiet) ? "500 millis" : debounce.quiet)
  const maxWaitMillis = Num.max(
    Duration.toMillis(P.isUndefined(debounce?.maxWait) ? "3 seconds" : debounce.maxWait),
    quietMillis
  )
  return { quietMillis, maxWaitMillis }
}

const makeCheckDocument = Effect.fnUntraced(function* <E>(
  options: CheckDocumentOptions<E>
): Effect.fn.Return<CheckDocumentShape, never, Scope.Scope> {
  const { quietMillis, maxWaitMillis } = resolveDebounce(options.debounce)
  const checksRef = yield* Ref.make<UnadmittedRegistryState>({ checks: HashMap.empty(), order: [] })
  const versionRef = yield* Ref.make(0)
  const signal = yield* Latch.make(false)
  const passPermit = yield* Semaphore.make(1)
  const context: ReconcileContext<E> = {
    checksRef,
    options,
    passTimeout: P.isUndefined(options.sinkTimeout) ? "30 seconds" : options.sinkTimeout,
    sink: P.isFunction(options.sink) ? { write: options.sink } : options.sink,
    staleLoggedRef: yield* Ref.make(false),
    stampMeta: O.map(O.fromUndefinedOr(options.stamp), (stamp) => ({ at: stamp.at, runId: stamp.runId })),
    writtenRef: yield* Ref.make(P.isUndefined(options.initial) ? "" : options.initial)
  }

  const flush: CheckDocumentShape["flush"] = passPermit.withPermits(1)(reconcileOnce(context))

  yield* Effect.addFinalizer(() =>
    flush.pipe(Effect.catch((failure) => Effect.logWarning(`CheckDocument final flush failed (${failure.kind})`)))
  )
  yield* Effect.forkScoped(debounceLoop({ signal, versionRef, quietMillis, maxWaitMillis, flush }))

  const report: CheckDocumentShape["report"] = dual(
    2,
    Effect.fn("CheckDocument.report")(function* (self: string, entry: CheckReport): Effect.fn.Return<void> {
      const admitted = CheckReport.make(entry)
      yield* Ref.update(checksRef, (current) => ({
        checks: HashMap.set(current.checks, self, admitted),
        order: HashMap.has(current.checks, self) ? current.order : A.append(current.order, self)
      }))
      yield* Ref.update(versionRef, Num.increment)
      yield* signal.open
    })
  )

  const checks: CheckDocumentShape["checks"] = checksRef.pipe(Ref.get, Effect.map(CheckDocumentSnapshot.make))
  return CheckDocument.of({ report, checks, flush })
})
