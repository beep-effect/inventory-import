/**
 * The check-state vocabulary a run reports, and its projection onto GitHub's
 * check-run status and conclusion.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * A check state outside the vocabulary was projected.
 *
 * **Details**
 *
 * {@link projectCheckState} expects a member of {@link CheckState}.
 *
 * **Example** (Construct a vocabulary projection error)
 *
 * ```ts
 * import { UnhandledCheckStateError } from "@beep/github-reporting/CheckState"
 *
 * const error = UnhandledCheckStateError.make({ message: "Unhandled check state" })
 * error.message // => "Unhandled check state"
 * ```
 *
 * @see {@link UnhandledCheckStateError.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class UnhandledCheckStateError extends S.TaggedError<
  UnhandledCheckStateError,
  { readonly brand: unique symbol }
>($I.id("UnhandledCheckStateError"))(
  "UnhandledCheckStateError",
  {
    message: S.String.pipe(S.annotateKey({ description: "Explanation of the unexpected check state." }))
  },
  {
    description: "A check state outside the vocabulary was projected."
  }
) {
  /**
   * Decodes an encoded {@link UnhandledCheckStateError} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(UnhandledCheckStateError)

  /**
   * Encodes an {@link UnhandledCheckStateError} in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(UnhandledCheckStateError)

  /**
   * Structural equivalence over two {@link UnhandledCheckStateError} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(UnhandledCheckStateError)
}

export declare namespace UnhandledCheckStateError {
  /**
   * `UnhandledCheckStateError` as it is encoded.
   *
   * @see {@link UnhandledCheckStateError} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "UnhandledCheckStateError"
    readonly message: string
  }
}

/**
 * The kit's check-state vocabulary.
 *
 * **Details**
 *
 * Deliberately **wider than GitHub's own check-run conclusions**: `Running` is
 * a first-class state rather than the absence of a conclusion, and
 * `UserInteractionRequired` names a release pipeline waiting on a human. A
 * check's lifecycle is a *sequence* of these states, and only the last one is
 * authoritative — resolution is not a terminal transition, so a check may run
 * `Running`, `Pass`, `Running`, `Fail` in order, and that means `Fail`.
 *
 * Every state projects onto GitHub's check-run wire vocabulary through
 * {@link projectCheckState}. GitHub's `cancelled` conclusion has no
 * counterpart here on purpose: cancellation is something the runner does *to*
 * a run, not a state a pipeline reports about its own checks.
 *
 * **Example** (Validate a running check state)
 *
 * ```ts
 * import { CheckState } from "@beep/github-reporting/CheckState"
 *
 * CheckState.is("Running") // => true
 * ```
 *
 * @see {@link CheckState.Encoded} for the input alternatives including `"Running"` and `"Pass"`
 * @category models
 */
export const CheckState = LiteralKit([
  "Running",
  "Pass",
  "Fail",
  "Warn",
  "UserInteractionRequired",
  "Skipped",
  "Timeout"
]).pipe(
  $I.annotate("CheckState", { description: "The kit's check-state vocabulary." }),
  withStatics((schema) => ({
    /**
     * Decodes a {@link CheckState} in `Effect`.
     *
     * @category converting
     */
    decodeEffect: S.decodeEffect(schema),
    /**
     * Decodes a {@link CheckState} synchronously as a `Result`.
     *
     * @category converting
     */
    decodeResult: S.decodeResult(schema),
    /**
     * Decodes an unknown value into a {@link CheckState} `Result`.
     *
     * @category converting
     */
    decodeUnknownResult: S.decodeUnknownResult(schema),
    /**
     * Encodes a {@link CheckState} in `Effect`.
     *
     * @category converting
     */
    encodeEffect: S.encodeEffect(schema),
    /**
     * Structural equivalence over two {@link CheckState} values.
     *
     * @category predicates
     */
    equivalence: S.toEquivalence(schema)
  }))
)

export type CheckState = typeof CheckState.Type

export declare namespace CheckState {
  /**
   * `CheckState` as it is encoded.
   *
   * @see {@link CheckState} for the schema that distinguishes the cases including `"Running"` and `"Pass"`
   * @category models
   */
  export type Encoded = "Running" | "Pass" | "Fail" | "Warn" | "UserInteractionRequired" | "Skipped" | "Timeout"
}

/**
 * The GitHub check-run conclusions the kit vocabulary can produce.
 *
 * **Details**
 *
 * A subset of GitHub's conclusion set, spelled structurally so a pure
 * vocabulary module does not put a GitHub client runtime on its import graph.
 *
 * **Example** (Validate a CheckRunConclusion value)
 *
 * ```ts
 * import { CheckRunConclusion } from "@beep/github-reporting/CheckState"
 *
 * CheckRunConclusion.is("success") // => true
 * ```
 *
 * @see {@link CheckRunConclusion.Encoded} for the input alternatives including `"success"` and `"failure"`
 * @see {@link CheckState} for the states from which conclusions are projected
 * @category models
 */
// literal-case: GitHub REST API check-run conclusion spellings
export const CheckRunConclusion = LiteralKit([
  "success",
  "failure",
  "neutral",
  "skipped",
  "timed_out",
  "action_required"
]).pipe(
  $I.annotate("CheckRunConclusion", {
    description: "The GitHub check-run conclusions the kit vocabulary can produce."
  }),
  withStatics((schema) => ({
    /**
     * Decodes a {@link CheckRunConclusion} in `Effect`.
     *
     * @category converting
     */
    decodeEffect: S.decodeEffect(schema)
  }))
)

export type CheckRunConclusion = typeof CheckRunConclusion.Type

export declare namespace CheckRunConclusion {
  /**
   * `CheckRunConclusion` as it is encoded.
   *
   * @see {@link CheckRunConclusion} for the schema that distinguishes the cases including `"success"` and `"failure"`
   * @category models
   */
  export type Encoded = "success" | "failure" | "neutral" | "skipped" | "timed_out" | "action_required"
}

// literal-case: GitHub REST API check-run status spellings
const CheckRunStatus = LiteralKit(["in_progress", "completed"]).pipe(
  $I.annotate("CheckRunStatus", { description: "The statuses produced by a kit check-state projection." })
)

/**
 * An in-progress check run, carrying no conclusion.
 *
 * **Example** (Construct an in-progress projection)
 *
 * ```ts
 * import { CheckRunInProgress } from "@beep/github-reporting/CheckState"
 *
 * CheckRunInProgress.make({}).status // => "in_progress"
 * ```
 *
 * @see {@link CheckRunInProgress.Encoded} for the `status` field
 * @category models
 */
export class CheckRunInProgress extends S.Opaque<CheckRunInProgress, { readonly brand: unique symbol }>()(
  S.Struct({
    /**
     * Always `in_progress`: an active check without a conclusion.
     */
    status: S.tag(CheckRunStatus.Enum.in_progress).pipe(
      S.annotateKey({ description: "An active check without a conclusion." })
    )
  }).pipe($I.annotate("CheckRunInProgress", { description: "An in-progress check run, carrying no conclusion." }))
) {}

export declare namespace CheckRunInProgress {
  /**
   * `CheckRunInProgress` as it is encoded.
   *
   * @see {@link CheckRunInProgress} for the schema that checks the `status` field
   * @category models
   */
  export interface Encoded {
    readonly status: "in_progress"
  }
}

/**
 * A completed check run and its conclusion.
 *
 * **Example** (Construct a completed projection)
 *
 * ```ts
 * import { CheckRunCompleted } from "@beep/github-reporting/CheckState"
 *
 * CheckRunCompleted.make({ conclusion: "success" }).status // => "completed"
 * ```
 *
 * @see {@link CheckRunCompleted.Encoded} for the `status` and `conclusion` fields
 * @category models
 */
export class CheckRunCompleted extends S.Opaque<CheckRunCompleted, { readonly brand: unique symbol }>()(
  S.Struct({
    /**
     * Always `completed`: a finished check carrying its conclusion.
     */
    status: S.tag(CheckRunStatus.Enum.completed).pipe(
      S.annotateKey({ description: "A finished check carrying its conclusion." })
    ),
    /**
     * The completed check's wire conclusion.
     */
    conclusion: CheckRunConclusion.pipe(S.annotateKey({ description: "The completed check's wire conclusion." }))
  }).pipe($I.annotate("CheckRunCompleted", { description: "A completed check run and its conclusion." }))
) {}

export declare namespace CheckRunCompleted {
  /**
   * `CheckRunCompleted` as it is encoded.
   *
   * @see {@link CheckRunCompleted} for the schema that checks the `status` and `conclusion` fields
   * @category models
   */
  export interface Encoded {
    readonly status: "completed"
    readonly conclusion: CheckRunConclusion.Encoded
  }
}

/**
 * A plain-object wire projection with a conclusion exactly for completed checks.
 *
 * **Details**
 *
 * A discriminated union rather than two optional fields, because the wire
 * protocol's own invariant is conditional: an in-progress check run *has* no
 * conclusion, and a completed one always does. Both members are branded
 * `S.Opaque` structs, so values are plain objects; build them with
 * `CheckRunInProgress.make` and `CheckRunCompleted.make`, or decode them.
 *
 * Use {@link CheckRunInProgress} for an active run and {@link CheckRunCompleted} for a finished run.
 *
 * **Example** (Validate a CheckRunProjection value)
 *
 * ```ts
 * import { CheckRunProjection } from "@beep/github-reporting/CheckState"
 *
 * CheckRunProjection.is({ status: "completed", conclusion: "success" }) // => true
 * ```
 *
 * @see {@link CheckRunProjection.Encoded} for the input alternatives `CheckRunInProgress.Encoded` and `CheckRunCompleted.Encoded`
 * @category models
 */
export const CheckRunProjection = S.Union([CheckRunInProgress, CheckRunCompleted]).pipe(
  S.toTaggedUnion("status"),
  $I.annotate("CheckRunProjection", {
    description: "A plain-object wire projection with a conclusion exactly for completed checks."
  }),
  withStatics((schema) => ({
    /**
     * Decodes a {@link CheckRunProjection} in `Effect`.
     *
     * @category converting
     */
    decodeEffect: S.decodeEffect(schema),
    /**
     * Encodes a {@link CheckRunProjection} in `Effect`.
     *
     * @category converting
     */
    encodeEffect: S.encodeEffect(schema),
    /**
     * Guards whether an unknown value is a {@link CheckRunProjection}.
     *
     * @category predicates
     */
    is: S.is(schema)
  }))
)

export type CheckRunProjection = typeof CheckRunProjection.Type

export declare namespace CheckRunProjection {
  /**
   * `CheckRunProjection` as it is encoded.
   *
   * @see {@link CheckRunProjection} for the schema that distinguishes the cases `CheckRunInProgress.Encoded` and `CheckRunCompleted.Encoded`
   * @category models
   */
  export type Encoded = CheckRunInProgress.Encoded | CheckRunCompleted.Encoded
}

const completed = (conclusion: CheckRunConclusion): CheckRunProjection => CheckRunCompleted.make({ conclusion })

/**
 * Project a kit check state onto GitHub's check-run wire vocabulary.
 *
 * **Details**
 *
 * The canonical mapping: `Running` is `in_progress`; everything else is
 * `completed` with `Pass → success`, `Fail → failure`, `Warn → neutral`
 * (GitHub has no warning conclusion, and `neutral` is its non-failing,
 * non-success verdict), `UserInteractionRequired → action_required`,
 * `Skipped → skipped` and `Timeout → timed_out`.
 *
 * **Example** (Project a warning onto GitHub conclusions)
 *
 * ```ts
 * import { projectCheckState } from "@beep/github-reporting/CheckState"
 *
 * projectCheckState("Warn").status // => "completed"
 * ```
 *
 * @category converting
 */
export const projectCheckState = (state: CheckState): CheckRunProjection =>
  CheckState.match(state, {
    Running: (): CheckRunProjection => CheckRunInProgress.make({}),
    Pass: () => completed("success"),
    Fail: () => completed("failure"),
    Warn: () => completed("neutral"),
    UserInteractionRequired: () => completed("action_required"),
    Skipped: () => completed("skipped"),
    Timeout: () => completed("timed_out")
  })
