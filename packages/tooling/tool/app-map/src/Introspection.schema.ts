/**
 * The one introspection request a target may receive, as it is kept in the target's raw folder.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

const endpoint = S.NonEmptyString.pipe(S.annotateKey({ description: "GraphQL endpoint that received the request" }))
const date = S.NonEmptyString.pipe(S.annotateKey({ description: "ISO time at which the record was written" }))

/**
 * The state of the single introspection request
 *
 * **Details**
 *
 * `Sent` is written before the request leaves, so a crash cannot lead to a second request. Every state blocks
 * another request; only removing the file by hand allows one.
 *
 * @see {@link IntrospectionRecord.Encoded} for the cases tagged `Sent` and `Kept` among others
 * @category models
 */
export const IntrospectionRecord = S.TaggedUnion({
  Sent: { endpoint, date },
  Kept: {
    endpoint,
    date,
    schema: S.JsonObject.pipe(S.annotateKey({ description: "The data member of the introspection answer" }))
  },
  Refused: {
    endpoint,
    date,
    status: S.Int.pipe(S.annotateKey({ description: "HTTP status of the refusing answer" })),
    errors: S.Array(S.String.pipe(S.annotateKey({ description: "A GraphQL error message" }))).pipe(
      S.annotateKey({ description: "GraphQL error messages in the answer" })
    )
  },
  Unanswered: { endpoint, date }
}).pipe($I.annotate("IntrospectionRecord", { description: "The state of the single introspection request" }))
export type IntrospectionRecord = typeof IntrospectionRecord.Type

/**
 * The record file that keeps one introspection answer or its refusal
 *
 * @see {@link IntrospectionFile.Encoded} for the introspection file supplied as a string
 * @see {@link IntrospectionRecord} for the decoded states and when a request can be sent
 * @category models
 */
export const IntrospectionFile = S.fromJsonString(IntrospectionRecord).pipe(
  $I.annotate("IntrospectionFile", {
    description: "The record file that keeps one introspection answer or its refusal"
  }),
  withStatics((file) => ({ decodeEffect: S.decodeEffect(file), encodeEffect: S.encodeEffect(file) }))
)
export type IntrospectionFile = typeof IntrospectionFile.Type

export declare namespace IntrospectionFile {
  /**
   * The record file's JSON text.
   *
   * @see {@link IntrospectionFile} for the schema that checks the introspection file supplied as a string
   * @category models
   */
  export type Encoded = string
}

export declare namespace IntrospectionRecord {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link IntrospectionRecord} for the schema that checks the cases tagged `Sent` and `Kept` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Sent"; readonly endpoint: string; readonly date: string }
    | {
        readonly _tag: "Kept"
        readonly endpoint: string
        readonly date: string
        readonly schema: { readonly [key: string]: S.Json }
      }
    | {
        readonly _tag: "Refused"
        readonly endpoint: string
        readonly date: string
        readonly status: number
        readonly errors: ReadonlyArray<string>
      }
    | { readonly _tag: "Unanswered"; readonly endpoint: string; readonly date: string }
}
