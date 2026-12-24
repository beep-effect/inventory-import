/**
 * Typed path-safety failures.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { alwaysEquivalent } from "@beep/schema/SchemaUtils/toEquivalence"

import { $I } from "../internal/identity.ts"

/**
 * Fail-closed reasons a candidate path was rejected: it escapes the allowed root, the pinned canonical root is not
 * absolute, or the root or candidate could not be canonicalized.
 *
 * **Details**
 *
 * Every reason is fail-closed: the guard refuses access rather than guessing.
 *
 * **Example** (Check the escapes-root reason)
 *
 * ```ts
 * import { PathSafetyViolationReason } from "@beep/file-processing/PathSafety/PathSafety"
 *
 * PathSafetyViolationReason.is.EscapesRoot("EscapesRoot") // => true
 * PathSafetyViolationReason.is.EscapesRoot("RootNotResolvable") // => false
 * ```
 *
 * @see {@link PathSafetyViolationReason.Encoded} for the input alternatives including `"EscapesRoot"` and `"CanonicalRootNotAbsolute"`
 * @category models
 */
export const PathSafetyViolationReason = LiteralKit([
  "EscapesRoot",
  "CanonicalRootNotAbsolute",
  "RootNotResolvable",
  "CandidateNotResolvable"
]).pipe(
  $I.annotate("PathSafetyViolationReason", {
    description:
      "Fail-closed reasons a candidate path was rejected: it escapes the allowed root, the pinned canonical root is not absolute, or the root or candidate could not be canonicalized."
  })
)

export type PathSafetyViolationReason = typeof PathSafetyViolationReason.Type

export declare namespace PathSafetyViolationReason {
  /**
   * Encoded representation of {@link PathSafetyViolationReason}.
   *
   * @see {@link PathSafetyViolationReason} for the schema that distinguishes the cases including `"EscapesRoot"` and `"CanonicalRootNotAbsolute"`
   * @category models
   */
  export type Encoded = "EscapesRoot" | "CanonicalRootNotAbsolute" | "RootNotResolvable" | "CandidateNotResolvable"
}

/**
 * Typed, fail-closed error raised when a candidate path escapes its allowed root or cannot be canonicalized.
 *
 * **Details**
 *
 * Carries the sanitized allowed root, the original candidate path, and (when the candidate canonicalized) the
 * resolved real path that escaped the root. An opaque `cause` never decides equality.
 *
 * **Example** (Create an escapes-root error)
 *
 * ```ts
 * import { PathSafetyError } from "@beep/file-processing/PathSafety/PathSafety"
 *
 * const error = PathSafetyError.escapesRoot({
 *   root: "/srv/data",
 *   candidate: "../etc/passwd",
 *   resolved: "/etc/passwd"
 * })
 * error.reason // => "EscapesRoot"
 * ```
 *
 * @see {@link PathSafetyError.Encoded} for fields such as `_tag` and `candidate`
 * @category errors
 */
export class PathSafetyError extends S.TaggedError<PathSafetyError, { readonly brand: unique symbol }>(
  $I.id("PathSafetyError")
)(
  "PathSafetyError",
  {
    candidate: S.String,
    cause: S.OptionFromOptionalKey(S.Defect({ includeStack: true }).pipe(S.overrideToEquivalence(alwaysEquivalent))),
    message: S.String,
    reason: PathSafetyViolationReason,
    resolved: S.OptionFromOptionalKey(S.String),
    root: S.String
  },
  {
    description:
      "Typed, fail-closed error raised when a candidate path escapes its allowed root or cannot be canonicalized."
  }
) {
  /**
   * Construct an `EscapesRoot` violation.
   *
   * **Example** (Reject a path outside the root)
   *
   * ```ts
   * import { PathSafetyError } from "@beep/file-processing/PathSafety/PathSafety"
   *
   * PathSafetyError.escapesRoot({ root: "/srv", candidate: "../x", resolved: "/x" }).reason // => "EscapesRoot"
   * ```
   *
   * @category constructors
   */
  static readonly escapesRoot = (options: {
    readonly root: string
    readonly candidate: string
    readonly resolved: string
  }): PathSafetyError =>
    PathSafetyError.make({
      candidate: options.candidate,
      cause: O.none(),
      message: `Path "${options.candidate}" resolves to "${options.resolved}" which escapes the allowed root "${options.root}".`,
      reason: "EscapesRoot",
      resolved: O.some(options.resolved),
      root: options.root
    })

  /**
   * Construct a `RootNotResolvable` violation.
   *
   * **Example** (Reject a root that cannot be canonicalized)
   *
   * ```ts
   * import { PathSafetyError } from "@beep/file-processing/PathSafety/PathSafety"
   *
   * PathSafetyError.rootNotResolvable({ root: "/missing", candidate: "a.txt", cause: "ENOENT" }).reason
   * // => "RootNotResolvable"
   * ```
   *
   * @category constructors
   */
  static readonly rootNotResolvable = (options: {
    readonly root: string
    readonly candidate: string
    readonly cause: unknown
  }): PathSafetyError =>
    PathSafetyError.make({
      candidate: options.candidate,
      cause: O.some(options.cause),
      message: `Allowed root "${options.root}" could not be canonicalized.`,
      reason: "RootNotResolvable",
      resolved: O.none(),
      root: options.root
    })

  /**
   * Construct a `CanonicalRootNotAbsolute` violation.
   *
   * **Example** (Reject a relative pinned root)
   *
   * ```ts
   * import { PathSafetyError } from "@beep/file-processing/PathSafety/PathSafety"
   *
   * PathSafetyError.canonicalRootNotAbsolute({ root: "srv", candidate: "a.txt" }).reason
   * // => "CanonicalRootNotAbsolute"
   * ```
   *
   * @category constructors
   */
  static readonly canonicalRootNotAbsolute = (options: {
    readonly root: string
    readonly candidate: string
  }): PathSafetyError =>
    PathSafetyError.make({
      candidate: options.candidate,
      cause: O.none(),
      message: `Pinned canonical root "${options.root}" must be an absolute path.`,
      reason: "CanonicalRootNotAbsolute",
      resolved: O.none(),
      root: options.root
    })

  /**
   * Construct a `CandidateNotResolvable` violation.
   *
   * **Example** (Reject a candidate that cannot be canonicalized)
   *
   * ```ts
   * import { PathSafetyError } from "@beep/file-processing/PathSafety/PathSafety"
   *
   * PathSafetyError.candidateNotResolvable({ root: "/srv", candidate: "a.txt", cause: "EACCES" }).reason
   * // => "CandidateNotResolvable"
   * ```
   *
   * @category constructors
   */
  static readonly candidateNotResolvable = (options: {
    readonly root: string
    readonly candidate: string
    readonly cause: unknown
  }): PathSafetyError =>
    PathSafetyError.make({
      candidate: options.candidate,
      cause: O.some(options.cause),
      message: `Candidate path "${options.candidate}" could not be canonicalized under root "${options.root}".`,
      reason: "CandidateNotResolvable",
      resolved: O.none(),
      root: options.root
    })

  /**
   * Tell whether a value is a `PathSafetyError`.
   *
   * **Example** (Recognise a refused path)
   *
   * ```ts
   * import { PathSafetyError } from "@beep/file-processing/PathSafety/PathSafety"
   *
   * PathSafetyError.is(PathSafetyError.escapesRoot({ root: "/srv", candidate: "../x", resolved: "/x" })) // => true
   * PathSafetyError.is("EscapesRoot") // => false
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(PathSafetyError)
}

export declare namespace PathSafetyError {
  /**
   * Encoded representation of {@link PathSafetyError}.
   *
   * @see {@link PathSafetyError} for the schema that checks fields such as `_tag` and `candidate`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "PathSafetyError"
    readonly candidate: string
    readonly cause?: S.Json
    readonly message: string
    readonly reason: PathSafetyViolationReason.Encoded
    readonly resolved?: string
    readonly root: string
  }
}
