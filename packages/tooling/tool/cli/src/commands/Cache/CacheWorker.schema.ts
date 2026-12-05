/**
 * What the cache Worker answers, as schemas: an answer's status and bytes, the code of a refusal's JSON body, and the
 * hash `cache probe` stores its bytes under.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * One answer of the cache Worker
 *
 * **Details**
 *
 * Its status and its body's bytes.
 *
 * @category models
 */
export class WorkerAnswer extends S.Opaque<WorkerAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.Int.check(S.isBetween({ minimum: 100, maximum: 599 })).pipe(
      S.annotateKey({ description: "The HTTP status" })
    ),
    body: S.Uint8Array.pipe(S.annotateKey({ description: "The body's bytes" }))
  }).pipe($I.annotate("WorkerAnswer", { description: "One answer of the cache Worker" }))
) {}

export declare namespace WorkerAnswer {
  /**
   * The value as it is written, encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly status: number
    readonly body: Uint8Array
  }
}

/**
 * The JSON body of a refusal
 *
 * **Details**
 *
 * Only its code is read, such as `read_only`.
 *
 * @category models
 */
export class WorkerRefusal extends S.Opaque<WorkerRefusal, { readonly brand: unique symbol }>()(
  S.Struct({
    code: S.String.pipe(S.annotateKey({ description: "Why it was refused, such as read_only" }))
  }).pipe($I.annotate("WorkerRefusal", { description: "The JSON body of a refusal" }))
) {}

export declare namespace WorkerRefusal {
  /**
   * The value as it is written, encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly code: string
  }
}

/**
 * A refusal's code from the text of its body; none when the body is not such JSON.
 *
 * @category getters
 */
export const refusalCodeOf = (text: string): O.Option<string> =>
  S.decodeOption(S.fromJsonString(WorkerRefusal))(text).pipe(O.map((refusal) => refusal.code))

/**
 * An artifact's hash: 64 lower-case hexadecimal digits
 *
 * **Details**
 *
 * `cache probe` stores its bytes under the SHA-256 of a random value, which no turbo task's hash (16 digits) can be.
 *
 * @category models
 */
export const ArtifactHash = S.String.check(
  S.isPattern(/^[0-9a-f]{64}$/, { expected: "64 lower-case hexadecimal digits" })
).pipe($I.annotate("ArtifactHash", { description: "An artifact's hash: 64 lower-case hexadecimal digits" }))

export type ArtifactHash = typeof ArtifactHash.Type
export declare namespace ArtifactHash {
  /**
   * The value as it is written, encoded.
   *
   * @category models
   */
  export type Encoded = string
}
