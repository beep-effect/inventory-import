/**
 * The GraphQL operations a target's client sends, grouped and typed against the kept schema.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

const hash = S.String.check(S.isPattern(/^[a-f0-9]{64}$/)).pipe(
  S.annotateKey({ description: "SHA-256 of the document text, or the persisted-query hash the client sent" })
)
const name = S.OptionFromOptionalKey(S.String).pipe(S.annotateKey({ description: "Operation name, when it has one" }))
const sources = S.Array(
  S.Literals(["Capture", "Bundle"]).pipe(S.annotateKey({ description: "Where the document was found" }))
).pipe(S.annotateKey({ description: "Where the document was found: the capture, a saved bundle or both" }))
const seen = S.Int.pipe(S.annotateKey({ description: "Requests in the capture that sent it" }))

/**
 * Captured and bundled GraphQL operations, typed against the kept schema, with what the schema rejected
 *
 * **Details**
 *
 * Operations are grouped by document hash and operation name; each lists its root fields with their types and its
 * variables with theirs. Root fields that no accepted operation selects are listed as `Type.field`.
 *
 * @see {@link OperationsReport.Encoded} for fields such as `target` and `schemaDate`
 * @category models
 */
export class OperationsReport extends S.Opaque<OperationsReport, { readonly brand: unique symbol }>()(
  S.Struct({
    target: S.NonEmptyString.pipe(S.annotateKey({ description: "Target identifier" })),
    schemaDate: S.NonEmptyString.pipe(S.annotateKey({ description: "When the schema used was kept" })),
    operations: S.Array(
      S.Struct({
        hash,
        name,
        kind: S.Literals(["Query", "Mutation", "Subscription"]).pipe(
          S.annotateKey({ description: "The operation's type" })
        ),
        roots: S.Array(
          S.Struct({
            field: S.String.pipe(S.annotateKey({ description: "Schema name of the root field" })),
            type: S.String.pipe(S.annotateKey({ description: "Its return type" }))
          }).pipe(S.annotateKey({ description: "A root field the operation selects" }))
        ).pipe(S.annotateKey({ description: "Root fields with their types" })),
        variables: S.Array(
          S.Struct({
            name: S.String.pipe(S.annotateKey({ description: "Variable name" })),
            type: S.String.pipe(S.annotateKey({ description: "Declared variable type" }))
          }).pipe(S.annotateKey({ description: "A declared variable" }))
        ).pipe(S.annotateKey({ description: "Variables with their types" })),
        sources,
        seen
      }).pipe(S.annotateKey({ description: "An operation the schema accepts" }))
    ).pipe(S.annotateKey({ description: "Operations the schema accepts" })),
    rejected: S.Array(
      S.Struct({
        hash,
        name,
        sources,
        seen,
        reasons: S.Array(S.String.pipe(S.annotateKey({ description: "Why it was rejected" }))).pipe(
          S.annotateKey({ description: "Validation messages, or why no document was found" })
        )
      }).pipe(S.annotateKey({ description: "An operation the schema rejects" }))
    ).pipe(S.annotateKey({ description: "Operations the schema rejects or that have no document" })),
    unusedRootFields: S.Array(S.String.pipe(S.annotateKey({ description: "A root field as Type.field" }))).pipe(
      S.annotateKey({ description: "Root fields no accepted operation selects" })
    )
  }).pipe(
    $I.annotate("OperationsReport", {
      description:
        "Captured and bundled GraphQL operations, typed against the kept schema, with what the schema rejected"
    })
  )
) {
  static readonly FromJson = S.fromJsonString(OperationsReport).pipe(
    withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec) }))
  )
}

export declare namespace OperationsReport {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link OperationsReport} for the schema that checks fields such as `target` and `schemaDate`
   * @category models
   */
  export interface Encoded {
    readonly target: string
    readonly schemaDate: string
    readonly operations: ReadonlyArray<{
      readonly hash: string
      readonly name?: string
      readonly kind: "Query" | "Mutation" | "Subscription"
      readonly roots: ReadonlyArray<{ readonly field: string; readonly type: string }>
      readonly variables: ReadonlyArray<{ readonly name: string; readonly type: string }>
      readonly sources: ReadonlyArray<"Capture" | "Bundle">
      readonly seen: number
    }>
    readonly rejected: ReadonlyArray<{
      readonly hash: string
      readonly name?: string
      readonly sources: ReadonlyArray<"Capture" | "Bundle">
      readonly seen: number
      readonly reasons: ReadonlyArray<string>
    }>
    readonly unusedRootFields: ReadonlyArray<string>
  }
}
