/**
 * The HTTP statuses `sayError` and the live reads tell apart: an answer that may pass on a later attempt (too many
 * requests, or a server's failure of its own) and every other. A refused field without a name of its own is said from
 * its key in words.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * What an HTTP status says: too many requests, a server's failure, or any other status
 *
 * **Details**
 *
 * What an HTTP status says to the page: too many requests (429), a server's failure of its own (from 500), or any other
 * status, which no later attempt changes. `httpStatusKind` reads a status into it.
 *
 * @see {@link HttpStatusKind.Encoded} for the input alternatives including `"TooMany"` and `"ServerFailed"`
 * @category models
 */
export const HttpStatusKind = LiteralKit(["TooMany", "ServerFailed", "Other"]).pipe(
  $I.annotate("HttpStatusKind", {
    description: "What an HTTP status says: too many requests, a server's failure, or any other status"
  })
)
export type HttpStatusKind = typeof HttpStatusKind.Type
export declare namespace HttpStatusKind {
  /**
   * `HttpStatusKind` written out.
   *
   * @see {@link HttpStatusKind} for the schema that distinguishes the cases including `"TooMany"` and `"ServerFailed"`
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
 * @see {@link TooManyStatus.Encoded} for the `429` input
 * @category models
 */
export const TooManyStatus = S.Literal(429).pipe(
  $I.annotate("TooManyStatus", {
    description: "The status of an answer that says too many requests."
  }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type TooManyStatus = typeof TooManyStatus.Type
export declare namespace TooManyStatus {
  /**
   * `TooManyStatus` written out.
   *
   * @see {@link TooManyStatus} for the schema that checks the `429` input
   * @category models
   */
  export type Encoded = 429
}

/**
 * The status of an answer that says the server failed.
 *
 * **Details**
 *
 *
 *
 * @see {@link ServerStatus.Encoded} for the server status supplied as a number
 * @category models
 */
export const ServerStatus = S.Int.check(S.isGreaterThanOrEqualTo(500)).pipe(
  $I.annotate("ServerStatus", {
    description: "The status of an answer that says the server failed."
  }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type ServerStatus = typeof ServerStatus.Type
export declare namespace ServerStatus {
  /**
   * `ServerStatus` written out.
   *
   * @see {@link ServerStatus} for the schema that checks the server status supplied as a number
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
 * @see {@link StatusMayPass.Encoded} for the status may pass supplied as a number
 * @see {@link ServerStatus} for the server failure codes
 * @see {@link TooManyStatus} for the response for too many requests
 * @category models
 */
export const StatusMayPass = S.Union([TooManyStatus, ServerStatus]).pipe(
  $I.annotate("StatusMayPass", {
    description: "An HTTP status that may pass on a later attempt."
  })
)
export type StatusMayPass = typeof StatusMayPass.Type
export declare namespace StatusMayPass {
  /**
   * `StatusMayPass` written out.
   *
   * @see {@link StatusMayPass} for the schema that checks the status may pass supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * A request field key in readable words.
 *
 * **Details**
 *
 * `rowNumber` decodes to "row number". The words are plain text: they hold a space, which no field key may.
 *
 * @see {@link ReadableFieldKey.Encoded} for the key as the request writes it
 * @category models
 */
export const ReadableFieldKey = S.String.pipe(
  S.decode(SchemaTransformation.transform({ decode: Str.replace(/([a-z])([A-Z])/g, "$1 $2"), encode: (key) => key })),
  S.decode(SchemaTransformation.toLowerCase()),
  $I.annotate("ReadableFieldKey", {
    description: "A request field key in readable words."
  }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)
export type ReadableFieldKey = typeof ReadableFieldKey.Type
export declare namespace ReadableFieldKey {
  /**
   * `ReadableFieldKey` written out.
   *
   * @see {@link ReadableFieldKey} for the schema that reads the key as words
   * @category models
   */
  export type Encoded = string
}
