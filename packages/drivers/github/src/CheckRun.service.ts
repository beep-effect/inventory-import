/**
 * Check runs through GitHub's Checks API.
 *
 * **Details**
 *
 * Creates, updates and concludes check runs on a commit, caps rendered output to GitHub's byte limits, and provides a
 * bracket that always concludes the run, whether the wrapped work succeeds, fails or is interrupted.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import * as Utf8 from "@beep/text/Utf8"
import * as O from "@beep/utils/Option"

import { GitHubClient } from "./GitHubClient.service.ts"
import { GitHubError } from "./GitHubError.rules.ts"
import { Repo } from "./Repo.service.ts"
import { $I } from "./internal/identity.ts"
import { numericId } from "./internal/ids.ts"
import { UnstubbedTarget, unstubbedFor } from "./internal/testDouble.ts"

/**
 * How a check run finished.
 *
 * **Example** (Recognize a neutral conclusion)
 *
 * ```ts
 * import { CheckConclusion } from "@beep/github/CheckRun"
 *
 * CheckConclusion.is.neutral("neutral") // => true
 * ```
 *
 * @see {@link CheckConclusion.Encoded} for the input alternatives including `"success"` and `"failure"`
 * @category models
 */
// literal-case: GitHub's check-run conclusion values, as its Checks API spells them
export const CheckConclusion = LiteralKit([
  "success",
  "failure",
  "neutral",
  "cancelled",
  "timed_out",
  "action_required",
  "skipped"
]).pipe($I.annotate("CheckConclusion", { description: "How a check run finished." }))

export type CheckConclusion = typeof CheckConclusion.Type

export declare namespace CheckConclusion {
  /**
   * {@link CheckConclusion} as it is encoded.
   *
   * @see {@link CheckConclusion} for the schema that distinguishes the cases including `"success"` and `"failure"`
   * @category models
   */
  export type Encoded = "success" | "failure" | "neutral" | "cancelled" | "timed_out" | "action_required" | "skipped"
}

/**
 * How serious an annotation is.
 *
 * **Example** (Recognize a warning level)
 *
 * ```ts
 * import { AnnotationLevel } from "@beep/github/CheckRun"
 *
 * AnnotationLevel.is.warning("warning") // => true
 * ```
 *
 * @see {@link AnnotationLevel.Encoded} for the input alternatives including `"notice"` and `"warning"`
 * @category models
 */
// literal-case: GitHub's check-run annotation levels, as its Checks API spells them
export const AnnotationLevel = LiteralKit(["notice", "warning", "failure"]).pipe(
  $I.annotate("AnnotationLevel", { description: "How serious an annotation is." })
)

export type AnnotationLevel = typeof AnnotationLevel.Type

export declare namespace AnnotationLevel {
  /**
   * {@link AnnotationLevel} as it is encoded.
   *
   * @see {@link AnnotationLevel} for the schema that distinguishes the cases including `"notice"` and `"warning"`
   * @category models
   */
  export type Encoded = "notice" | "warning" | "failure"
}

/**
 * One annotation on a check run.
 *
 * **Example** (Annotate a repository line)
 *
 * ```ts
 * import { Annotation } from "@beep/github/CheckRun"
 *
 * const annotation = Annotation.make({
 *   path: "src/main.ts",
 *   startLine: 1,
 *   endLine: 1,
 *   level: "warning",
 *   message: "Review this line."
 * })
 * annotation.level // => "warning"
 * ```
 *
 * @see {@link Annotation.Encoded} for fields such as `path` and `startLine`
 * @see {@link AnnotationLevel} for the notice, warning and failure levels for a finding
 * @category models
 */
export class Annotation extends S.Opaque<Annotation, { readonly brand: unique symbol }>()(
  S.Struct({
    /** Repository-relative path. */
    path: S.String.pipe(S.annotateKey({ description: "Repository-relative path." })),
    /** First line of the range, 1-based. */
    startLine: S.Int.pipe(S.annotateKey({ description: "First line of the range, 1-based." })),
    /** Last line of the range, 1-based. */
    endLine: S.Int.pipe(S.annotateKey({ description: "Last line of the range, 1-based." })),
    /** How serious the annotated finding is. */
    level: AnnotationLevel.pipe(
      S.annotateKey({ description: "How serious the annotated finding is: `notice`, `warning` or `failure`." })
    ),
    /** The explanation GitHub displays for the annotated line range. */
    message: S.String.pipe(
      S.annotateKey({ description: "The explanation GitHub displays for the annotated line range." })
    ),
    /** An optional heading GitHub displays for the annotated finding. */
    title: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "An optional heading GitHub displays for the annotated finding." })
    )
  }).pipe($I.annotate("Annotation", { description: "One annotation on a check run." }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace Annotation {
  /**
   * {@link Annotation} as it is encoded.
   *
   * @see {@link Annotation} for the schema that checks fields such as `path` and `startLine`
   * @category models
   */
  export interface Encoded {
    readonly path: string
    readonly startLine: number
    readonly endLine: number
    readonly level: AnnotationLevel.Encoded
    readonly message: string
    readonly title?: string
  }
}

/**
 * A check run's rendered output.
 *
 * **Gotchas**
 *
 * GitHub's limits are **byte** limits, and that distinction is the whole reason this class exists rather than a
 * struct: `✅`, `❌`, `🦋` and `│` cost several bytes each, so a character-count check passes while the request comes
 * back 422 saying *"summary exceeds a maximum bytesize of 65535"*. Use {@link CheckRunOutput.truncated} to cut an
 * output to fit.
 *
 * **Example** (Construct rendered check output)
 *
 * ```ts
 * import { CheckRunOutput } from "@beep/github/CheckRun"
 *
 * const output = CheckRunOutput.make({ title: "lint", summary: "No findings." })
 * output.truncated().summary // => "No findings."
 * ```
 *
 * @see {@link CheckRunOutput.Encoded} for the `title`, `summary`, `text` and `annotations` fields
 * @category models
 */
export class CheckRunOutput extends S.Class<CheckRunOutput, { readonly brand: unique symbol }>($I.id("CheckRunOutput"))(
  {
    /** The heading GitHub displays above the check run's summary. */
    title: S.String.pipe(S.annotateKey({ description: "The heading GitHub displays above the check run's summary." })),
    /** Markdown shown under the title. Capped at 65535 **bytes**. */
    summary: S.String.pipe(
      S.annotateKey({ description: "Markdown shown under the title. Capped at 65535 **bytes**." })
    ),
    /** Longer markdown. Capped at 65535 **bytes**. */
    text: S.optionalKey(S.String).pipe(S.annotateKey({ description: "Longer markdown. Capped at 65535 **bytes**." })),
    /** At most 50 per request; the rest are dropped by {@link CheckRunOutput.truncated}. */
    annotations: Annotation.pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({ description: "At most 50 per request; the rest are dropped by CheckRunOutput.truncated." })
    )
  },
  { description: "A check run's rendered output." }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)

  /**
   * GitHub's cap on `summary` and `text`, in UTF-8 bytes.
   *
   * **Example** (Inspect the UTF-8 byte limit)
   *
   * ```ts
   * import { CheckRunOutput } from "@beep/github/CheckRun"
   *
   * CheckRunOutput.LIMIT_BYTES // => 65535
   * ```
   *
   * @category constants
   */
  static readonly LIMIT_BYTES = 65_535

  /**
   * GitHub's cap on annotations per request.
   *
   * **Example** (Inspect the annotation limit)
   *
   * ```ts
   * import { CheckRunOutput } from "@beep/github/CheckRun"
   *
   * CheckRunOutput.MAX_ANNOTATIONS // => 50
   * ```
   *
   * @category constants
   */
  static readonly MAX_ANNOTATIONS = 50

  /**
   * Appended when a field had to be cut.
   *
   * **Example** (Inspect the truncation notice)
   *
   * ```ts
   * import { CheckRunOutput } from "@beep/github/CheckRun"
   *
   * CheckRunOutput.NOTICE // => "\n\n_…truncated (exceeded GitHub's 65535-byte check limit)._"
   * ```
   *
   * @category constants
   */
  static readonly NOTICE = "\n\n_…truncated (exceeded GitHub's 65535-byte check limit)._"

  /**
   * This output, cut to fit GitHub's limits.
   *
   * **Details**
   *
   * Pure, so the byte arithmetic is testable with no client, no layer and no network, which is what lets a property
   * test hammer it with arbitrary multi-byte input.
   *
   * **Example** (Truncate oversized check output)
   *
   * ```ts
   * import * as Str from "effect/String"
   *
   * import { CheckRunOutput } from "@beep/github/CheckRun"
   *
   * const output = CheckRunOutput.make({ title: "lint", summary: Str.repeat(70_000)("x") })
   * Str.endsWith(CheckRunOutput.NOTICE)(output.truncated().summary) // => true
   * ```
   *
   * @category formatting
   */
  truncated(): CheckRunOutput {
    return CheckRunOutput.make({
      title: this.title,
      summary: capBytes(this.summary),
      ...O.getSomesStruct({
        text: O.map(O.fromUndefinedOr(this.text), capBytes),
        annotations: O.map(O.fromUndefinedOr(this.annotations), A.take(CheckRunOutput.MAX_ANNOTATIONS))
      })
    })
  }
}

export declare namespace CheckRunOutput {
  /**
   * {@link CheckRunOutput} as it is encoded.
   *
   * @see {@link CheckRunOutput} for the schema that checks the `title`, `summary`, `text` and `annotations` fields
   * @category models
   */
  export interface Encoded {
    readonly title: string
    readonly summary: string
    readonly text?: string
    readonly annotations?: ReadonlyArray<Annotation.Encoded>
  }
}

const checkOutputLimit = ByteSize.bytes(CheckRunOutput.LIMIT_BYTES)
const prefixByteOffset = ByteSize.toNumberUnsafe(
  ByteSize.subtractUnsafe(checkOutputLimit, Utf8.size(CheckRunOutput.NOTICE))
)

const isContinuationByte = (byte: number | undefined): boolean => P.isNotUndefined(byte) && (byte & 0xc0) === 0x80

// Cut `value` to GitHub's byte budget without leaving a broken code point: a cut inside a UTF-8 sequence moves back to
// its leading byte before decoding, so complete characters, an existing U+FFFD included, survive.
const capBytes = (value: string): string => {
  if (ByteSize.isLessThanOrEqualTo(Utf8.size(value), checkOutputLimit)) return value
  const bytes = new TextEncoder().encode(value)
  let end = prefixByteOffset
  while (end > 0 && isContinuationByte(bytes[end])) end -= 1
  return `${new TextDecoder().decode(bytes.subarray(0, end))}${CheckRunOutput.NOTICE}`
}

/**
 * Native App, full head and external publication identity; no response bodies.
 *
 * **Details**
 *
 * The authenticated response supplies the native identity on {@link CheckRunRef}. This metadata is not
 * authentication by itself: a trusted consumer verifies the client authority, the exact App, the head and the
 * publication binding before acting.
 *
 * **Example** (Describe a native identity)
 *
 * ```ts
 * import { CheckRunNativeIdentity } from "@beep/github/CheckRun"
 *
 * const identity = CheckRunNativeIdentity.make({
 *   applicationId: 456,
 *   headSha: "0123456789012345678901234567890123456789",
 *   externalId: "owner-release-1",
 *   conclusion: "success"
 * })
 * identity.applicationId // => 456
 * ```
 *
 * @see {@link CheckRunNativeIdentity.Encoded} for fields such as `applicationId` and `headSha`
 * @category models
 */
export class CheckRunNativeIdentity extends S.Opaque<CheckRunNativeIdentity, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The GitHub App that owns the run, from the same response. */
    applicationId: S.Int.check(S.isGreaterThan(0)).pipe(
      S.annotateKey({ description: "The GitHub App that owns the run, from the same response." })
    ),
    /** The full head commit sha the run is on. */
    headSha: S.String.check(S.isPattern(/^[a-f0-9]{40}$/)).pipe(
      S.annotateKey({ description: "The full head commit sha the run is on." })
    ),
    /** The external publication reference, or null when the run carries none. */
    externalId: S.NullOr(S.String).pipe(
      S.annotateKey({ description: "The external publication reference, or null when the run carries none." })
    ),
    /** The run's conclusion, or null while it is not concluded. */
    conclusion: S.NullOr(S.String).pipe(
      S.annotateKey({ description: "The run's conclusion, or null while it is not concluded." })
    )
  }).pipe(
    $I.annotate("CheckRunNativeIdentity", {
      description: "Native App, full head and external publication identity; no response bodies."
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace CheckRunNativeIdentity {
  /**
   * {@link CheckRunNativeIdentity} as it is encoded.
   *
   * @see {@link CheckRunNativeIdentity} for the schema that checks fields such as `applicationId` and `headSha`
   * @category models
   */
  export interface Encoded {
    readonly applicationId: number
    readonly headSha: string
    readonly externalId: string | null
    readonly conclusion: string | null
  }
}

/**
 * Optional check publication correlation; never an idempotency guarantee.
 *
 * **Details**
 *
 * Supplied when creating or concluding an owned check run. GitHub's external id is a correlation field, not a
 * uniqueness or retry fence: an ambiguous publication still needs durable local fencing and a read back through
 * {@link CheckRunNativeIdentity}.
 *
 * **Example** (Bind a publication reference)
 *
 * ```ts
 * import { CheckRunCorrelationOptions } from "@beep/github/CheckRun"
 *
 * CheckRunCorrelationOptions.make({ externalId: "owned-release-1" }).externalId // => "owned-release-1"
 * ```
 *
 * @see {@link CheckRunCorrelationOptions.Encoded} for the `externalId` field
 * @category models
 */
export class CheckRunCorrelationOptions extends S.Opaque<
  CheckRunCorrelationOptions,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    /** The external publication reference GitHub stores on the run. */
    externalId: S.optionalKey(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The external publication reference GitHub stores on the run." })
    )
  }).pipe(
    $I.annotate("CheckRunCorrelationOptions", {
      description: "Optional check publication correlation; never an idempotency guarantee."
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)

  /**
   * No correlation: the run carries no external id.
   *
   * **Example** (Create a run without a publication reference)
   *
   * ```ts
   * import { CheckRunCorrelationOptions } from "@beep/github/CheckRun"
   *
   * CheckRunCorrelationOptions.empty.externalId // => undefined
   * ```
   *
   * @category constants
   */
  static readonly empty: CheckRunCorrelationOptions = CheckRunCorrelationOptions.make({})
}

export declare namespace CheckRunCorrelationOptions {
  /**
   * {@link CheckRunCorrelationOptions} as it is encoded.
   *
   * @see {@link CheckRunCorrelationOptions} for the schema that checks the `externalId` field
   * @category models
   */
  export interface Encoded {
    readonly externalId?: string
  }
}

/**
 * A check run as GitHub reports it.
 *
 * **Example** (Read a check run identifier)
 *
 * ```ts
 * import { CheckRunRef } from "@beep/github/CheckRun"
 *
 * const run = CheckRunRef.make({ id: 42, name: "lint", url: "https://example.com/check/42", status: "in_progress" })
 * run.id // => 42
 * ```
 *
 * @see {@link CheckRunRef.Encoded} for fields such as `id` and `name`
 * @category models
 */
export class CheckRunRef extends S.Opaque<CheckRunRef, { readonly brand: unique symbol }>()(
  S.Struct({
    /** GitHub's identifier for reading, updating and concluding this check run. */
    id: S.Int.pipe(
      S.annotateKey({ description: "GitHub's identifier for reading, updating and concluding this check run." })
    ),
    /** The label supplied when the check run was created, as reported by GitHub. */
    name: S.String.pipe(
      S.annotateKey({ description: "The label supplied when the check run was created, as reported by GitHub." })
    ),
    /** The web URL. */
    url: S.String.pipe(S.annotateKey({ description: "The web URL." })),
    /** The check run's execution status as reported by GitHub. */
    status: S.String.pipe(S.annotateKey({ description: "The check run's execution status as reported by GitHub." })),
    /** The run's native identity, when the response carried every part of it. */
    nativeIdentity: S.optionalKey(CheckRunNativeIdentity).pipe(
      S.annotateKey({ description: "The run's native identity, when the response carried every part of it." })
    )
  }).pipe($I.annotate("CheckRunRef", { description: "A check run as GitHub reports it." }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace CheckRunRef {
  /**
   * {@link CheckRunRef} as it is encoded.
   *
   * @see {@link CheckRunRef} for the schema that checks fields such as `id` and `name`
   * @category models
   */
  export interface Encoded {
    readonly id: number
    readonly name: string
    readonly url: string
    readonly status: string
    readonly nativeIdentity?: CheckRunNativeIdentity.Encoded
  }
}

/**
 * How a check run concluded: its conclusion, and the output to write with it.
 *
 * **Details**
 *
 * Leave `output` out to conclude without touching the run's rendered output: whatever the last
 * {@link CheckRunShape.update} wrote stays.
 *
 * **Example** (Record an advisory verdict)
 *
 * ```ts
 * import { CheckRunOutput, CheckRunVerdict } from "@beep/github/CheckRun"
 *
 * const verdict = CheckRunVerdict.make({
 *   conclusion: "neutral",
 *   output: CheckRunOutput.make({ title: "lint", summary: "3 findings" })
 * })
 * verdict.conclusion // => "neutral"
 * ```
 *
 * @see {@link CheckRunVerdict.Encoded} for the `conclusion` and `output` fields
 * @category models
 */
export class CheckRunVerdict extends S.Opaque<CheckRunVerdict, { readonly brand: unique symbol }>()(
  S.Struct({
    /** How the run finished. */
    conclusion: CheckConclusion.pipe(S.annotateKey({ description: "How the run finished." })),
    /** The output to write with the conclusion; absent leaves the run's output as it is. */
    output: S.optionalKey(CheckRunOutput).pipe(
      S.annotateKey({
        description: "The output to write with the conclusion; absent leaves the run's output as it is."
      })
    )
  }).pipe(
    $I.annotate("CheckRunVerdict", {
      description: "How a check run concluded: its conclusion, and the output to write with it."
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace CheckRunVerdict {
  /**
   * {@link CheckRunVerdict} as it is encoded.
   *
   * @see {@link CheckRunVerdict} for the schema that checks the `conclusion` and `output` fields
   * @category models
   */
  export interface Encoded {
    readonly conclusion: CheckConclusion.Encoded
    readonly output?: CheckRunOutput.Encoded
  }
}

/**
 * Conclude the surrounding {@link CheckRunShape.withCheckRun} explicitly.
 *
 * **Details**
 *
 * **Recording, not sending.** The call stores the verdict; the bracket's finalizer writes it exactly once, on
 * whichever path `use` leaves by. That is what makes an explicit conclusion survive a later failure or an interrupt,
 * and what keeps the completion a single request no matter how many times this is called. Calling it twice keeps the
 * **last** verdict.
 *
 * Its error channel is `never` because the finalizer owns the reporting: a caller that could observe a failed
 * conclusion here would have to decide what to do about it while already on the way out.
 *
 * @category models
 */
export type ConcludeCheckRun = (verdict: CheckRunVerdict) => Effect.Effect<void>

/**
 * Create, update and conclude GitHub check runs on a commit, including a bracket that always concludes the run.
 *
 * **Details**
 *
 * Every member resolves the target repository from the `Repo` service in `R`.
 *
 * @category services
 */
export interface CheckRunShape {
  /**
   * Finish a run.
   *
   * **Details**
   *
   * Data-first `complete(id, verdict, options)`; data-last `complete(verdict, options)(id)`. Pass
   * `CheckRunCorrelationOptions.empty` for no external id.
   */
  readonly complete: {
    /**
     * Data-last: the verdict and the correlation first, then the run id.
     *
     * **Example** (Conclude a run given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { CheckRunShape } from "@beep/github/CheckRun"
     * import { CheckRun, CheckRunCorrelationOptions, CheckRunVerdict } from "@beep/github/CheckRun"
     *
     * const program = Effect.gen(function* () {
     *   const checks: CheckRunShape = yield* CheckRun
     *   const pass = checks.complete(CheckRunVerdict.make({ conclusion: "success" }), CheckRunCorrelationOptions.empty)
     *   return yield* pass(42)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      verdict: CheckRunVerdict,
      options: CheckRunCorrelationOptions
    ): (self: number) => Effect.Effect<void, GitHubError, Repo>
    /**
     * Data-first: the run id, the verdict and the correlation in one call.
     *
     * **Example** (Conclude a run as skipped)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { CheckRunShape } from "@beep/github/CheckRun"
     * import { CheckRun, CheckRunCorrelationOptions, CheckRunVerdict } from "@beep/github/CheckRun"
     *
     * const program = Effect.gen(function* () {
     *   const checks: CheckRunShape = yield* CheckRun
     *   return yield* checks.complete(42, CheckRunVerdict.make({ conclusion: "skipped" }), CheckRunCorrelationOptions.empty)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: number,
      verdict: CheckRunVerdict,
      options: CheckRunCorrelationOptions
    ): Effect.Effect<void, GitHubError, Repo>
  }

  /**
   * Start an in-progress check run against a commit.
   *
   * **Details**
   *
   * Data-first `create(name, headSha, options)`; data-last `create(headSha, options)(name)`. Pass
   * `CheckRunCorrelationOptions.empty` for no external id.
   */
  readonly create: {
    /**
     * Data-last: the head sha and the correlation first, then the name.
     *
     * **Example** (Start a run named last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { CheckRunShape } from "@beep/github/CheckRun"
     * import { CheckRun, CheckRunCorrelationOptions } from "@beep/github/CheckRun"
     *
     * const program = Effect.gen(function* () {
     *   const checks: CheckRunShape = yield* CheckRun
     *   const onHead = checks.create("abc123", CheckRunCorrelationOptions.empty)
     *   return yield* onHead("lint")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      headSha: string,
      options: CheckRunCorrelationOptions
    ): (self: string) => Effect.Effect<CheckRunRef, GitHubError, Repo>
    /**
     * Data-first: the name, the head sha and the correlation in one call.
     *
     * **Example** (Start a lint run)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { CheckRunShape } from "@beep/github/CheckRun"
     * import { CheckRun, CheckRunCorrelationOptions } from "@beep/github/CheckRun"
     *
     * const program = Effect.gen(function* () {
     *   const checks: CheckRunShape = yield* CheckRun
     *   return yield* checks.create("lint", "abc123", CheckRunCorrelationOptions.empty)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, headSha: string, options: CheckRunCorrelationOptions): Effect.Effect<CheckRunRef, GitHubError, Repo>
  }

  /** Read a check run by id. */
  readonly get: (id: number) => Effect.Effect<CheckRunRef, GitHubError, Repo>

  /**
   * Update an in-flight run's output.
   *
   * **Details**
   *
   * Data-first `update(id, output)`; data-last `update(output)(id)`. The output is cut to GitHub's limits first.
   */
  readonly update: {
    /**
     * Data-last: the output first, then the run id.
     *
     * **Example** (Update a run given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { CheckRunShape } from "@beep/github/CheckRun"
     * import { CheckRun, CheckRunOutput } from "@beep/github/CheckRun"
     *
     * const program = Effect.gen(function* () {
     *   const checks: CheckRunShape = yield* CheckRun
     *   const report = checks.update(CheckRunOutput.make({ title: "lint", summary: "Running." }))
     *   return yield* report(42)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (output: CheckRunOutput): (self: number) => Effect.Effect<void, GitHubError, Repo>
    /**
     * Data-first: the run id and the output in one call.
     *
     * **Example** (Report progress on a run)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { CheckRunShape } from "@beep/github/CheckRun"
     * import { CheckRun, CheckRunOutput } from "@beep/github/CheckRun"
     *
     * const program = Effect.gen(function* () {
     *   const checks: CheckRunShape = yield* CheckRun
     *   return yield* checks.update(42, CheckRunOutput.make({ title: "lint", summary: "Running." }))
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: number, output: CheckRunOutput): Effect.Effect<void, GitHubError, Repo>
  }

  /**
   * Run `use` inside a check run, concluding it however `use` exits.
   *
   * **Details**
   *
   * Data-first `withCheckRun(name, headSha, use)`; data-last `withCheckRun(headSha, use)(name)`.
   *
   * **Every exit reaches a terminal state.** Left to itself the bracket concludes `"success"` on success, `"failure"`
   * on a typed failure or a defect, and `"cancelled"` on an interrupt. A run left `in_progress` is never reaped by
   * GitHub and blocks branch protection until someone deletes it by hand, so the finalizer is exit-aware rather than a
   * `tap`/`tapError` pair, which fires on the first two only.
   *
   * **`use` can override that verdict**, which is how the other four conclusions are reachable. `conclude` records
   * one; a recorded verdict **wins on every exit path**, including failure and interruption, because how a check ran
   * and how the surrounding program ended are different questions. A findings-derived `"neutral"` is the motivating
   * case: the work ran fine and the result is advisory.
   *
   * Only the success path can fail the effect on the conclusion's behalf. Neither an interrupt nor an existing failure
   * is replaced by whatever went wrong while reporting it.
   *
   * `use` keeps its own `R` and its own `A`, so the bracket composes with whatever services the wrapped work needs.
   */
  readonly withCheckRun: {
    /**
     * Data-last: the head sha and the work first, then the name.
     *
     * **Example** (Bracket work in a run named last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { CheckRunShape } from "@beep/github/CheckRun"
     * import { CheckRun } from "@beep/github/CheckRun"
     *
     * const program = Effect.gen(function* () {
     *   const checks: CheckRunShape = yield* CheckRun
     *   const onHead = checks.withCheckRun("abc123", (id) => Effect.succeed(id))
     *   return yield* onHead("lint")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    <A, E, R>(
      headSha: string,
      use: (id: number, conclude: ConcludeCheckRun) => Effect.Effect<A, E, R>
    ): (self: string) => Effect.Effect<A, E | GitHubError, R | Repo>
    /**
     * Data-first: the name, the head sha and the work in one call.
     *
     * **Example** (Conclude a lint check with a neutral verdict)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { CheckRunShape } from "@beep/github/CheckRun"
     * import { CheckRun, CheckRunOutput, CheckRunVerdict } from "@beep/github/CheckRun"
     *
     * const program = Effect.gen(function* () {
     *   const checks: CheckRunShape = yield* CheckRun
     *   return yield* checks.withCheckRun("lint", "abc123", (_id, conclude) =>
     *     conclude(
     *       CheckRunVerdict.make({
     *         conclusion: "neutral",
     *         output: CheckRunOutput.make({ title: "lint", summary: "3 findings" })
     *       })
     *     ).pipe(Effect.as(3))
     *   )
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    <A, E, R>(
      self: string,
      headSha: string,
      use: (id: number, conclude: ConcludeCheckRun) => Effect.Effect<A, E, R>
    ): Effect.Effect<A, E | GitHubError, R | Repo>
  }
}

const unstubbed = unstubbedFor(UnstubbedTarget.make({ service: "CheckRun" }))

/**
 * Create, update and conclude GitHub check runs, including the {@link CheckRunShape.withCheckRun} bracket that always
 * reaches a terminal state.
 *
 * **Details**
 *
 * Provide it with {@link CheckRun.layer}, which needs a `GitHubClient`; each method also needs a `Repo` in `R`.
 *
 * **Example** (Compose the CheckRun service)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { CheckRun, CheckRunCorrelationOptions } from "@beep/github/CheckRun"
 *
 * const program = Effect.flatMap(CheckRun, (checks) =>
 *   checks.create("lint", "abc123", CheckRunCorrelationOptions.empty)
 * )
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category services
 */
export class CheckRun extends Context.Service<CheckRun, CheckRunShape>()($I.id("CheckRun")) {
  /**
   * The live service, built over a `GitHubClient`.
   *
   * **Example** (Build the live CheckRun layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { CheckRun } from "@beep/github/CheckRun"
   *
   * Layer.isLayer(CheckRun.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<CheckRun, never, GitHubClient> = Layer.effect(
    CheckRun,
    Effect.gen(function* () {
      const client = yield* GitHubClient

      const create: CheckRunShape["create"] = dual(
        3,
        Effect.fn("CheckRun.create")(function* (
          self: string,
          headSha: string,
          options: CheckRunCorrelationOptions
        ): Effect.fn.Return<CheckRunRef, GitHubError, Repo> {
          const { owner, repo } = yield* Repo
          const now = yield* DateTime.now
          const created = yield* client.request("POST /repos/{owner}/{repo}/check-runs", {
            owner,
            repo,
            name: self,
            head_sha: headSha,
            status: "in_progress",
            started_at: DateTime.formatIso(now),
            ...O.getSomesStruct({ external_id: O.fromUndefinedOr(options.externalId) })
          })
          return yield* refOf(created, "CheckRun.create")
        })
      )

      const complete: CheckRunShape["complete"] = dual(
        3,
        Effect.fn("CheckRun.complete")(function* (
          self: number,
          verdict: CheckRunVerdict,
          options: CheckRunCorrelationOptions
        ): Effect.fn.Return<void, GitHubError, Repo> {
          const { owner, repo } = yield* Repo
          const now = yield* DateTime.now
          yield* client.request("PATCH /repos/{owner}/{repo}/check-runs/{check_run_id}", {
            owner,
            repo,
            check_run_id: self,
            status: "completed",
            conclusion: verdict.conclusion,
            completed_at: DateTime.formatIso(now),
            ...O.getSomesStruct({
              external_id: O.fromUndefinedOr(options.externalId),
              output: O.map(O.fromUndefinedOr(verdict.output), wireOutput)
            })
          })
        })
      )

      const get: CheckRunShape["get"] = Effect.fn("CheckRun.get")(function* (
        id: number
      ): Effect.fn.Return<CheckRunRef, GitHubError, Repo> {
        const { owner, repo } = yield* Repo
        const raw = yield* client.request("GET /repos/{owner}/{repo}/check-runs/{check_run_id}", {
          owner,
          repo,
          check_run_id: id
        })
        return yield* refOf(raw, "CheckRun.get")
      })

      const update: CheckRunShape["update"] = dual(
        2,
        Effect.fn("CheckRun.update")(function* (
          self: number,
          output: CheckRunOutput
        ): Effect.fn.Return<void, GitHubError, Repo> {
          const { owner, repo } = yield* Repo
          yield* client.request("PATCH /repos/{owner}/{repo}/check-runs/{check_run_id}", {
            owner,
            repo,
            check_run_id: self,
            output: wireOutput(output)
          })
        })
      )

      const withCheckRun: CheckRunShape["withCheckRun"] = dual(
        3,
        Effect.fn("CheckRun.withCheckRun")(function* <A, E, R>(
          self: string,
          headSha: string,
          use: (id: number, conclude: ConcludeCheckRun) => Effect.Effect<A, E, R>
        ): Effect.fn.Return<A, E | GitHubError, R | Repo> {
          const run = yield* create(self, headSha, CheckRunCorrelationOptions.empty)
          const recorded = yield* Ref.make(O.none<CheckRunVerdict>())
          const conclude: ConcludeCheckRun = (verdict) => Ref.set(recorded, O.some(verdict))
          return yield* Effect.suspend(() => use(run.id, conclude)).pipe(
            Effect.onExit((exit) =>
              recorded.pipe(
                Ref.get,
                Effect.flatMap((chosen) => concludeFor({ name: self, id: run.id, exit, recorded: chosen, complete }))
              )
            )
          )
        })
      )

      return CheckRun.of({ complete, create, get, update, withCheckRun })
    })
  )

  /**
   * An in-memory double; an unstubbed member returns an effect that dies naming itself.
   *
   * **Example** (Stub CheckRun operations)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   *
   * import { CheckRun, CheckRunOutput } from "@beep/github/CheckRun"
   *
   * const checks = CheckRun.makeTest({ update: dual(2, (_id: number, _output: CheckRunOutput) => Effect.void) })
   * Effect.isEffect(checks.update(42, CheckRunOutput.make({ title: "lint", summary: "Running." }))) // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<CheckRunShape>): CheckRunShape => {
    const given: Partial<CheckRunShape> = P.isUndefined(overrides) ? {} : overrides
    const complete: CheckRunShape["complete"] = P.isUndefined(given.complete)
      ? dual(3, (_self: number, _verdict: unknown, _options: unknown) => Effect.die(unstubbed("complete")))
      : given.complete
    const create: CheckRunShape["create"] = P.isUndefined(given.create)
      ? dual(3, (_self: string, _headSha: string, _options: unknown) => Effect.die(unstubbed("create")))
      : given.create
    const get: CheckRunShape["get"] = P.isUndefined(given.get) ? () => Effect.die(unstubbed("get")) : given.get
    const update: CheckRunShape["update"] = P.isUndefined(given.update)
      ? dual(2, (_self: number, _output: unknown) => Effect.die(unstubbed("update")))
      : given.update
    const withCheckRun: CheckRunShape["withCheckRun"] = P.isUndefined(given.withCheckRun)
      ? dual(3, (_self: string, _headSha: string, _use: unknown) => Effect.die(unstubbed("withCheckRun")))
      : given.withCheckRun
    return { complete, create, get, update, withCheckRun }
  }

  /**
   * {@link CheckRun.makeTest} behind a `Layer`.
   *
   * **Example** (Provide a CheckRun test layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { CheckRun } from "@beep/github/CheckRun"
   *
   * Layer.isLayer(CheckRun.layerTest()) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<CheckRunShape>): Layer.Layer<CheckRun> =>
    Layer.sync(CheckRun, () => {
      const shape = CheckRun.makeTest(overrides)
      const complete: CheckRunShape["complete"] = shape.complete
      const create: CheckRunShape["create"] = shape.create
      const get: CheckRunShape["get"] = shape.get
      const update: CheckRunShape["update"] = shape.update
      const withCheckRun: CheckRunShape["withCheckRun"] = shape.withCheckRun
      return CheckRun.of({ complete, create, get, update, withCheckRun })
    })
}

const wireAnnotation = (annotation: Annotation) => ({
  path: annotation.path,
  start_line: annotation.startLine,
  end_line: annotation.endLine,
  annotation_level: annotation.level,
  message: annotation.message,
  ...O.getSomesStruct({ title: O.fromUndefinedOr(annotation.title) })
})

const wireOutput = (output: CheckRunOutput) => {
  const capped = output.truncated()
  return {
    title: capped.title,
    summary: capped.summary,
    ...O.getSomesStruct({
      text: O.fromUndefinedOr(capped.text),
      annotations: O.map(O.fromUndefinedOr(capped.annotations), A.map(wireAnnotation))
    })
  }
}

// What the bracket concludes when `use` recorded nothing. Exit-aware, because a `tap`/`tapError` pair is not: those
// fire on success and on a typed failure, while an interrupted `use` (a cancelled workflow, a job timeout, a losing
// branch of a race) and a defect hit neither, and the run would stay `in_progress`, which GitHub never reaps.
const defaultConclusion: {
  (exit: Exit.Exit<unknown, unknown>): (name: string) => CheckRunVerdict
  (name: string, exit: Exit.Exit<unknown, unknown>): CheckRunVerdict
} = dual(2, (name: string, exit: Exit.Exit<unknown, unknown>): CheckRunVerdict => {
  if (Exit.isSuccess(exit)) {
    return CheckRunVerdict.make({
      conclusion: CheckConclusion.Enum.success,
      output: CheckRunOutput.make({ title: name, summary: "Completed successfully." })
    })
  }
  const cancelled = Cause.hasInterruptsOnly(exit.cause)
  return CheckRunVerdict.make({
    conclusion: cancelled ? CheckConclusion.Enum.cancelled : CheckConclusion.Enum.failure,
    output: CheckRunOutput.make({ title: name, summary: cancelled ? "Cancelled before completion." : "Failed." })
  })
})

interface ConcludeRequest {
  readonly name: string
  readonly id: number
  readonly exit: Exit.Exit<unknown, unknown>
  readonly recorded: O.Option<CheckRunVerdict>
  readonly complete: CheckRunShape["complete"]
}

// Conclude a bracketed run with the verdict `use` recorded, or the exit's default. A recorded verdict wins on every
// exit path: how the check ran and how the surrounding program ended are different questions, and only `use` knows
// the first. `Effect.onExit` runs this uninterruptibly, so the concluding request survives the interrupt that
// triggered it. Only the success path keeps the error channel; on the others the write is ignored, so neither an
// interrupt nor an existing failure is replaced by whatever went wrong while reporting it.
const concludeFor = (request: ConcludeRequest): Effect.Effect<void, GitHubError, Repo> => {
  const write = (verdict: CheckRunVerdict): Effect.Effect<void, GitHubError, Repo> =>
    request.complete(request.id, verdict, CheckRunCorrelationOptions.empty)
  const written = O.match(request.recorded, {
    onNone: () => write(defaultConclusion(request.name, request.exit)),
    onSome: write
  })
  return Exit.isSuccess(request.exit)
    ? written
    : Effect.ignore(written, {
        log: "Warn",
        message: "CheckRun.withCheckRun: the conclusion of a run that failed or was interrupted could not be written"
      })
}

class CheckRunResponse extends S.Opaque<CheckRunResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.Union([S.Finite, S.BigInt]),
    name: S.String,
    html_url: S.String.pipe(S.NullOr, S.optionalKey),
    status: S.String,
    app: S.optionalKey(S.Struct({ id: S.Int.check(S.isGreaterThan(0)) })),
    head_sha: S.optionalKey(S.String),
    external_id: S.String.pipe(S.NullOr, S.optionalKey),
    conclusion: S.String.pipe(S.NullOr, S.optionalKey)
  }).pipe($I.annotate("CheckRunResponse", { description: "The selected fields of a check-run response." }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

// The native identity, only when the response carried every part of it.
const nativeIdentityOf = (raw: CheckRunResponse): O.Option<CheckRunNativeIdentity.Encoded> =>
  P.isNotUndefined(raw.app) &&
  P.isNotUndefined(raw.head_sha) &&
  P.isNotUndefined(raw.external_id) &&
  P.isNotUndefined(raw.conclusion)
    ? O.some({
        applicationId: raw.app.id,
        headSha: raw.head_sha,
        externalId: raw.external_id,
        conclusion: raw.conclusion
      })
    : O.none()

const refOf: {
  (operation: string): (input: unknown) => Effect.Effect<CheckRunRef, GitHubError>
  (input: unknown, operation: string): Effect.Effect<CheckRunRef, GitHubError>
} = dual(
  2,
  Effect.fn("CheckRun.refOf")(function* (
    input: unknown,
    operation: string
  ): Effect.fn.Return<CheckRunRef, GitHubError> {
    const unexpected = (cause: unknown): GitHubError =>
      GitHubError.decode(operation, { reason: "GitHub returned an unexpected check run", cause })
    const raw = yield* CheckRunResponse.decodeUnknownEffect(input).pipe(Effect.mapError(unexpected))
    return yield* CheckRunRef.decodeEffect({
      id: numericId(raw.id),
      name: raw.name,
      url: P.isString(raw.html_url) ? raw.html_url : "",
      status: raw.status,
      ...O.getSomesStruct({ nativeIdentity: nativeIdentityOf(raw) })
    }).pipe(Effect.mapError(unexpected))
  })
)
