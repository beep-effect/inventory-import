/**
 * The JSON envelope of an annotation document: the three keyed tables as entry
 * arrays, read before the document schema so a repeated key is refused, and
 * sorted after the schema encode so one document has one byte form.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"

import type { DocumentTable } from "../AnnotationDocument.ts"
import { $I } from "./identity.ts"

const Rest = [S.Record(S.String, S.Unknown)] as const

const TableEntry = S.Tuple([S.String, S.Unknown])

const GenerationJson = S.StructWithRest(S.Struct({ run: S.String }), Rest)

const AttributionEntry = S.Tuple([S.String, S.Array(GenerationJson)])

const DocumentEnvelope = S.StructWithRest(
  S.Struct({
    anchors: S.Array(TableEntry),
    annotations: S.Array(TableEntry),
    attribution: S.Array(AttributionEntry)
  }),
  Rest
).pipe(
  $I.annotate("DocumentEnvelope", {
    description: "The keyed tables of an encoded annotation document, as entry arrays."
  })
)

/**
 * The document JSON as far as key handling needs it: the three keyed tables
 * as entry arrays, every other field unread.
 */
type DocumentEnvelope = typeof DocumentEnvelope.Type

/**
 * Decode unknown input as a document envelope.
 *
 * @category converting
 */
export const decodeEnvelope = (input: unknown): Effect.Effect<DocumentEnvelope, S.SchemaError> =>
  S.decodeUnknownEffect(DocumentEnvelope)(input)

const byKey = Order.mapInput(Order.String, (entry: readonly [string, unknown]) => entry[0])

const byRun = Order.mapInput(Order.String, (generation: { readonly run: string }) => generation.run)

/**
 * Sort every table by its encoded key and every generation set by its run id.
 *
 * @category combinators
 */
export const canonicalDocumentJson = (envelope: DocumentEnvelope): DocumentEnvelope => ({
  ...envelope,
  anchors: A.sort(envelope.anchors, byKey),
  annotations: A.sort(envelope.annotations, byKey),
  attribution: A.map(A.sort(envelope.attribution, byKey), ([key, generations]) => [key, A.sort(generations, byRun)])
})

const leastRepeatedKey = (entries: ReadonlyArray<readonly [string, unknown]>): O.Option<string> => {
  const keys = A.sort(
    A.map(entries, ([key]) => key),
    Order.String
  )
  return A.findFirst(A.zip(keys, A.drop(keys, 1)), ([key, next]) => (key === next ? O.some(key) : O.none()))
}

const tables: ReadonlyArray<DocumentTable> = ["anchors", "annotations", "attribution"]

/**
 * The first table, in the order anchors, annotations, attribution, that holds
 * a repeated key, with its least repeated key.
 *
 * @category getters
 */
export const refuseRepeatedKeys = (
  envelope: DocumentEnvelope
): O.Option<{ readonly table: DocumentTable; readonly key: string }> =>
  A.findFirst(tables, (table) => O.map(leastRepeatedKey(envelope[table]), (key) => ({ table, key })))
