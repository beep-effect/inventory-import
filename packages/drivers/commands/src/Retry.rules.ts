/**
 * Which command failures are worth retrying, and the retry policy that retries only those.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as PlatformError from "effect/PlatformError"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { getSomesStruct } from "@beep/utils/Option"

import type { CommandFailedError } from "./Run.schema.ts"
import { CommandFailureKind } from "./Run.schema.ts"
import { $I } from "./internal/identity.ts"
import { LowerCaseText } from "./internal/text.ts"

/**
 * The texts that mark a failure as transient: network and socket errors a second attempt can get past. Matching
 * ignores case.
 *
 * **Example** (Read a transient marker)
 *
 * ```ts
 * import * as A from "effect/Array"
 *
 * import { TRANSIENT_PATTERNS } from "@beep/commands/Retry"
 *
 * A.contains(TRANSIENT_PATTERNS, "ECONNRESET")
 * // => true
 * ```
 *
 * @category constants
 */
export const TRANSIENT_PATTERNS: ReadonlyArray<string> = [
  "EAI_AGAIN",
  "ECONNABORTED",
  "ECONNREFUSED",
  "ECONNRESET",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ENOTFOUND",
  "EPIPE",
  "ETIMEDOUT",
  "fetch failed",
  "socket hang up"
]

/** Everything a failure said, in lower case: its standard error, its standard output and its platform failure. */
const haystack = (error: CommandFailedError): string => {
  const parts = A.getSomes([
    O.fromUndefinedOr(error.stderr),
    O.fromUndefinedOr(error.stdout),
    PlatformError.isPlatformError(error.cause) ? O.some(error.cause.message) : O.none()
  ])
  return A.join(A.getSomes(A.map(parts, LowerCaseText.decodeOption)), "\n")
}

/** Whether a failure said any of the patterns, ignoring case. */
const matches: {
  (patterns: ReadonlyArray<string>): (error: CommandFailedError) => boolean
  (error: CommandFailedError, patterns: ReadonlyArray<string>): boolean
} = dual(2, (error: CommandFailedError, patterns: ReadonlyArray<string>): boolean => {
  const text = haystack(error)
  return A.some(A.getSomes(A.map(patterns, LowerCaseText.decodeOption)), (pattern) => Str.includes(pattern)(text))
})

/** Whether a command failure is worth retrying: never a timeout or a missing executable, else a transient marker. */
const isTransient = (error: CommandFailedError): boolean =>
  CommandFailureKind.match(error.kind, {
    Timeout: () => false,
    Spawn: () => !error.notFound,
    NonZero: () => matches(error, TRANSIENT_PATTERNS)
  })

/** The retry policy's settings: how many retries, and the extra markers that make a failure transient. */
class TransientOptions extends S.Opaque<TransientOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    times: S.Number.pipe(
      S.withConstructorDefault(Effect.succeed(2)),
      S.annotateKey({ description: "How many retries after the first attempt, 2 when none was given." })
    ),
    also: S.Array(S.String).pipe(
      S.withConstructorDefault(Effect.succeed([])),
      S.annotateKey({ description: "Extra texts that mark a failure as transient, none when none were given." })
    )
  }).pipe(
    $I.annotate("TransientOptions", {
      description: "The retry policy's settings: how many retries, and the extra markers of a transient failure."
    })
  )
) {}

declare namespace TransientOptions {
  export interface Encoded {
    readonly times: number
    readonly also: ReadonlyArray<string>
  }
}

/** The retry policy {@link Retry.transient} gives: which failures to retry, how often, and how far apart. */
interface TransientPolicy {
  readonly while: (error: CommandFailedError) => boolean
  readonly schedule: Schedule.Schedule<Duration.Duration>
  readonly times: number
}

/** The retry policy for transient command failures, with the given retries and extra markers. */
const transient = (options?: {
  readonly times?: number | undefined
  readonly also?: ReadonlyArray<string> | undefined
}): TransientPolicy => {
  const { times, also } = TransientOptions.make(
    getSomesStruct({ times: O.fromUndefinedOr(options?.times), also: O.fromUndefinedOr(options?.also) })
  )
  return {
    while: (error: CommandFailedError) =>
      isTransient(error) || (!CommandFailureKind.is.Timeout(error.kind) && matches(error, also)),
    schedule: Duration.millis(200).pipe(Schedule.exponential, Schedule.jittered),
    times
  }
}

/**
 * Retrying a command only when its failure is transient.
 *
 * **Details**
 *
 * A timeout is never retried: the command already ran for its whole budget. A missing executable is never retried: it
 * will still be missing. Any other spawn failure is retried, and a non-zero exit is retried when its output names a
 * network or socket error.
 *
 * **Example** (Retry a fetch only while it fails transiently)
 *
 * ```ts
 * import { Retry } from "@beep/commands/Retry"
 *
 * Retry.transient({ times: 3 }).times
 * // => 3
 * ```
 *
 * @category predicates
 */
export abstract class Retry {
  /**
   * Whether a command failure is worth retrying.
   *
   * **Example** (Never retry a timeout)
   *
   * ```ts
   * import * as ChildProcess from "effect/process/ChildProcess"
   *
   * import { Retry } from "@beep/commands/Retry"
   * import { CommandFailedError } from "@beep/commands/Run"
   *
   * Retry.isTransient(CommandFailedError.timedOut(ChildProcess.make("slow", [])))
   * // => false
   * ```
   *
   * @category predicates
   */
  static readonly isTransient = isTransient

  /**
   * The retry options for `Effect.retry`: retry while the failure is transient (or names one of `also`), `times`
   * retries (2 by default), backing off from 200 ms with jitter.
   *
   * **Example** (Build the retry options)
   *
   * ```ts
   * import { Retry } from "@beep/commands/Retry"
   *
   * Retry.transient().times
   * // => 2
   * ```
   *
   * @category constructors
   */
  static readonly transient = transient

  /**
   * The texts that mark a failure as transient; see {@link TRANSIENT_PATTERNS}.
   *
   * **Example** (Read a transient marker)
   *
   * ```ts
   * import * as A from "effect/Array"
   *
   * import { Retry } from "@beep/commands/Retry"
   *
   * A.contains(Retry.TRANSIENT_PATTERNS, "EPIPE")
   * // => true
   * ```
   *
   * @category constants
   */
  static readonly TRANSIENT_PATTERNS = TRANSIENT_PATTERNS
}
