/**
 * Fixture codecs shared by the integration and generation suites.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $D1Id } from "../../src/internal/identity.ts"

const $I = $D1Id.create("D1TestFixtures")

/** The nonempty identifier of a fixture note. */
export const NoteId = S.NonEmptyString.pipe(
  S.brand("NoteId"),
  $I.annoteSchema("NoteId", { description: "The nonempty identifier of a fixture note" })
)
/** The decoded fixture identifier. */
export type NoteId = typeof NoteId.Type

/** The identifier bound to SQL. */
export declare namespace NoteId {
  export type Encoded = string
}

const Body = S.String.check(S.isMaxLength(200)).pipe(
  $I.annoteSchema("Body", { description: "The note text bound to a statement, limited to 200 characters" })
)

/** The input fields for a fixture note insert. */
export class NoteInput extends S.Opaque<NoteInput, { readonly brand: unique symbol }>()(
  S.Struct({
    id: NoteId.pipe(S.annotateKey({ description: "The note identifier" })),
    body: Body.pipe(S.annotateKey({ description: "The note text to bind, limited to 200 characters" }))
  }).pipe($I.annoteSchema("NoteInput", { description: "A note to insert from the JSON input" }))
) {}
/** The note represented inside the bound JSON text. */
export declare namespace NoteInput {
  export interface Encoded {
    readonly id: NoteId.Encoded
    readonly body: string
  }
}

/** The notes a batch statement writes from JSON. */
export class JsonBatchRequest extends S.Opaque<JsonBatchRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    notes: S.suspend(() => NoteInput).pipe(
      S.annotateKey({ description: "One note to write from the JSON input" }),
      S.Array,
      S.fromJsonString,
      S.annotateKey({ description: "The notes bound as JSON" })
    )
  }).pipe($I.annoteSchema("JsonBatchRequest", { description: "The notes a batch statement writes from JSON" }))
) {}

/** The batch request as bound to SQL. */
export declare namespace JsonBatchRequest {
  export interface Encoded {
    readonly notes: string
  }
}
