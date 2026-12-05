/**
 * The HTTP statuses `sayError` and the live reads tell apart: an answer that may pass on a later attempt (too many
 * requests, or a server's failure of its own) and every other.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * What an HTTP status says: too many requests, a server's failure, or any other status
 *
 * **Details**
 *
 * What an HTTP status says to the page: too many requests (429), a server's failure of its own (from 500), or any other
 * status, which no later attempt changes. `httpStatusKind` reads a status into it.
 *
 * @category models
 */
export const HttpStatusKind = LiteralKit(["TooMany", "ServerFailed", "Other"]).pipe(
  $I.annotate("HttpStatusKind", {
    description: "What an HTTP status says: too many requests, a server's failure, or any other status"
  })
)
/** The decoded value of `HttpStatusKind`. */
export type HttpStatusKind = typeof HttpStatusKind.Type
export declare namespace HttpStatusKind {
  /**
   * `HttpStatusKind` written out.
   *
   * @category models
   */
  export type Encoded = "TooMany" | "ServerFailed" | "Other"
}

/**
 * The status of an answer that says too many requests.
 *
 * **Details**
 *
 * "Too many requests": the one status below 500 that may pass on a later attempt.
 *
 * @category models
 */
export const TooManyStatus = S.Literal(429).pipe(
  $I.annotate("TooManyStatus", {
    description: "The status of an answer that says too many requests."
  })
)
/** The decoded value of `TooManyStatus`. */
export type TooManyStatus = typeof TooManyStatus.Type
export declare namespace TooManyStatus {
  /**
   * `TooManyStatus` written out.
   *
   * @category models
   */
  export type Encoded = 429
}

/**
 * The status of an answer that says the server failed.
 *
 * **Details**
 *
 * A server's failure of its own: any status from 500.
 *
 * @category models
 */
export const ServerStatus = S.Int.check(S.isGreaterThanOrEqualTo(500)).pipe(
  $I.annotate("ServerStatus", {
    description: "The status of an answer that says the server failed."
  })
)
/** The decoded value of `ServerStatus`. */
export type ServerStatus = typeof ServerStatus.Type
export declare namespace ServerStatus {
  /**
   * `ServerStatus` written out.
   *
   * @category models
   */
  export type Encoded = number
}

/**
 * An HTTP status that may pass on a later attempt.
 *
 * **Details**
 *
 * An HTTP status that may pass on a later attempt: too many requests, or a server's failure.
 *
 * @category models
 */
export const StatusMayPass = S.Union([TooManyStatus, ServerStatus]).pipe(
  $I.annotate("StatusMayPass", {
    description: "An HTTP status that may pass on a later attempt."
  })
)
/** The decoded value of `StatusMayPass`. */
export type StatusMayPass = typeof StatusMayPass.Type
export declare namespace StatusMayPass {
  /**
   * `StatusMayPass` written out.
   *
   * @category models
   */
  export type Encoded = number
}
