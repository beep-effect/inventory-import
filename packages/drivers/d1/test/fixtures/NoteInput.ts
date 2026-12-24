/**
 * Fixture codecs shared by the integration and generation suites.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../src/internal/identity.ts"

/**
 * The nonempty identifier of a fixture note
 *
 * @see {@link NoteId.Encoded} for the note id supplied as a string
 */
export const NoteId = S.NonEmptyString.pipe(
  S.brand("NoteId"),
  $I.annotate("NoteId", { description: "The nonempty identifier of a fixture note" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema),
    is: S.is(schema)
  }))
)
/** The decoded fixture identifier. */
export type NoteId = typeof NoteId.Type

/** The identifier bound to SQL. */
export declare namespace NoteId {
  /**
   * The input representation of `NoteId`.
   *
   * @see {@link NoteId} for the schema that checks the note id supplied as a string
   * @category models
   */
  export type Encoded = string
}

const Body = S.String.check(S.isMaxLength(200)).pipe(
  $I.annotate("Body", { description: "The note text bound to a statement, limited to 200 characters" })
)

/**
 * A note to insert from the JSON input
 *
 * @see {@link NoteInput.Encoded} for the input fields `id` and `body`
 */
export class NoteInput extends S.Opaque<NoteInput, { readonly brand: unique symbol }>()(
  S.Struct({
    id: NoteId.pipe(S.annotateKey({ description: "The note identifier" })),
    body: Body.pipe(S.annotateKey({ description: "The note text to bind, limited to 200 characters" }))
  }).pipe($I.annotate("NoteInput", { description: "A note to insert from the JSON input" }))
) {}
/** The note represented inside the bound JSON text. */
export declare namespace NoteInput {
  /**
   * The input representation of `NoteInput`.
   *
   * @see {@link NoteInput} for the schema that checks the input fields `id` and `body`
   * @category models
   */
  export interface Encoded {
    readonly id: NoteId.Encoded
    readonly body: string
  }
}

/**
 * The notes a batch statement writes from JSON
 *
 * **Details**
 *
 * The `notes` string contains a JSON array of {@link NoteInput} values.
 *
 * @see {@link JsonBatchRequest.Encoded} for the input field `notes`
 */
export class JsonBatchRequest extends S.Opaque<JsonBatchRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    notes: S.suspend(() => NoteInput).pipe(
      S.annotateKey({ description: "One note to write from the JSON input" }),
      S.Array,
      S.fromJsonString,
      S.annotateKey({ description: "The notes bound as JSON" })
    )
  }).pipe($I.annotate("JsonBatchRequest", { description: "The notes a batch statement writes from JSON" }))
) {}

/** The batch request as bound to SQL. */
export declare namespace JsonBatchRequest {
  /**
   * The input representation of `JsonBatchRequest`.
   *
   * @see {@link JsonBatchRequest} for the schema that checks the input field `notes`
   * @category models
   */
  export interface Encoded {
    readonly notes: string
  }
}
