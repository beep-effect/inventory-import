/**
 * What the cache Worker is asked and answers, as schemas: where and as whom it is asked, an answer's status and bytes, the code of a refusal's JSON body, and the
 * hash `cache probe` stores its bytes under.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * Where and as whom the cache Worker is asked
 *
 * **Details**
 *
 * The token is redacted, so a call printed or formatted never shows it.
 *
 * @see {@link WorkerCall.Encoded} for fields such as `api` and `team`
 * @category models
 */
export class WorkerCall extends S.Opaque<WorkerCall, { readonly brand: unique symbol }>()(
  S.Struct({
    api: S.String.pipe(S.annotateKey({ description: "The cache Worker's address" })),
    team: S.String.pipe(S.annotateKey({ description: "The team the artifacts are kept under" })),
    token: S.Redacted(S.String).pipe(S.annotateKey({ description: "The cache token, sent as a bearer" }))
  }).pipe($I.annotate("WorkerCall", { description: "Where and as whom the cache Worker is asked" }))
) {}

export declare namespace WorkerCall {
  /**
   * The value as it is written, encoded.
   *
   * @see {@link WorkerCall} for the schema that checks input fields such as `api` and `team`
   * @category models
   */
  export interface Encoded {
    readonly api: string
    readonly team: string
    readonly token: Redacted.Redacted<string>
  }
}

/**
 * One answer of the cache Worker
 *
 * **Details**
 *
 * Its status and its body's bytes.
 *
 * @see {@link WorkerAnswer.Encoded} for the `status` and `body` fields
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
   * @see {@link WorkerAnswer} for the schema that checks input fields such as `status` and `body`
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
 * @see {@link WorkerRefusal.Encoded} for the `code` field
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
   * @see {@link WorkerRefusal} for the schema that checks input field `code`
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
 * @see {@link ArtifactHash.Encoded} for the artifact hash supplied as a string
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
   * @see {@link ArtifactHash} for the schema that checks the artifact hash supplied as a string
   * @category models
   */
  export type Encoded = string
}
