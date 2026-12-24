/**
 * The interchange projection of a source-text identity: a `prov:Entity` at the
 * instance IRI of its capture id, with its kept fields on `text:` predicates.
 *
 * **Details**
 *
 * The scope reference is never written. A reader supplies it on decode, the
 * capture id is minted again from the decoded fields and that scope, and the
 * result must name the entity's subject.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Digest from "effect/crypto/Digest"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { mintCaptureId } from "@beep/text/Capture"
import { SourceTextIdentity } from "@beep/text/SourceTextIdentity"

import { instanceIri } from "./InstanceIri.ts"
import { Entity, ObjectRef, ProvBundle } from "./Prov.schema.ts"
import type { ProvRdfCodecError } from "./ProvRdf.ts"
import { provBundleToDataset } from "./ProvRdf.ts"
import type { Dataset, ObjectTerm, Quad, Subject } from "./Rdf.ts"
import { Literal, NamedNode, SimpleLiteralForm, makeDataset, makeLiteral, makeNamedNode, makeQuad } from "./Rdf.ts"
import { iri } from "./Registry.ts"
import { RDF_TYPE } from "./Vocab/Rdf.ts"
import { $I } from "./internal/identity.ts"

/**
 * Why a dataset was refused as the interchange projection of a source-text identity.
 *
 * **Details**
 *
 * `IntegrityMismatch` covers a tampered or malformed kept field and a decode
 * under another scope: the minted capture id no longer names the subject.
 *
 * **Example** (Read a refusal reason)
 *
 * ```ts
 * import { SourceTextEntityRefusalReason } from "@beep/rdf/SourceTextEntity"
 *
 * SourceTextEntityRefusalReason.is.UnknownQuad("UnknownQuad") // => true
 * ```
 *
 * @see {@link SourceTextEntityRefusalReason.Encoded} for the input alternatives including `"MissingField"` and `"DuplicateField"`
 * @see {@link SourceTextEntityRefused} for the error carrying this reason
 * @category models
 */
export const SourceTextEntityRefusalReason = LiteralKit([
  "MissingField",
  "DuplicateField",
  "UnknownQuad",
  "NotACapture",
  "IntegrityMismatch"
]).pipe(
  $I.annotate("SourceTextEntityRefusalReason", {
    description: "Why a dataset was refused as the interchange projection of a source-text identity."
  })
)

export type SourceTextEntityRefusalReason = typeof SourceTextEntityRefusalReason.Type

export declare namespace SourceTextEntityRefusalReason {
  /**
   * Wire shape of a {@link SourceTextEntityRefusalReason}.
   *
   * @see {@link SourceTextEntityRefusalReason} for the schema that distinguishes the cases including `"MissingField"` and `"DuplicateField"`
   * @category models
   */
  export type Encoded = "MissingField" | "DuplicateField" | "UnknownQuad" | "NotACapture" | "IntegrityMismatch"
}

/**
 * A dataset is not the prov:Entity projection of a source-text identity under the reader's scope.
 *
 * **Example** (Describe a refusal)
 *
 * ```ts
 * import { SourceTextEntityRefused } from "@beep/rdf/SourceTextEntity"
 *
 * SourceTextEntityRefused.make({ reason: "MissingField" }).reason // => "MissingField"
 * ```
 *
 * @see {@link SourceTextEntityRefused.Encoded} for the `_tag` and `reason` fields
 * @category errors
 */
export class SourceTextEntityRefused extends S.TaggedError<SourceTextEntityRefused, { readonly brand: unique symbol }>(
  $I.id("SourceTextEntityRefused")
)(
  "SourceTextEntityRefused",
  {
    reason: SourceTextEntityRefusalReason
  },
  {
    description: "A dataset is not the prov:Entity projection of a source-text identity under the reader's scope."
  }
) {
  /**
   * Type guard for `SourceTextEntityRefused`.
   *
   * **Example** (Narrow a refusal value)
   *
   * ```ts
   * import { SourceTextEntityRefused } from "@beep/rdf/SourceTextEntity"
   *
   * SourceTextEntityRefused.is(SourceTextEntityRefused.make({ reason: "MissingField" })) // => true
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(SourceTextEntityRefused)
}

export declare namespace SourceTextEntityRefused {
  /**
   * Wire shape of a {@link SourceTextEntityRefused}.
   *
   * @see {@link SourceTextEntityRefused} for the schema that checks the `_tag` and `reason` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SourceTextEntityRefused"
    readonly reason: SourceTextEntityRefusalReason.Encoded
  }
}

/**
 * The error channel of both projection directions.
 *
 * @category errors
 */
export type SourceTextEntityError =
  | SourceTextEntityRefused
  | Effect.Error<ReturnType<typeof mintCaptureId>>
  | ProvRdfCodecError

const captureClass = makeNamedNode(iri("text:SourceTextCapture"))

const keptPredicates = {
  sourceRef: makeNamedNode(iri("text:sourceRef")),
  locator: makeNamedNode(iri("text:locator")),
  sourceDigest: makeNamedNode(iri("text:sourceDigest")),
  textDigest: makeNamedNode(iri("text:textDigest")),
  extractorName: makeNamedNode(iri("text:extractorName")),
  extractorVersion: makeNamedNode(iri("text:extractorVersion")),
  normalizationVersion: makeNamedNode(iri("text:normalizationVersion"))
}

const keptFields = (identity: SourceTextIdentity): ReadonlyArray<readonly [NamedNode, string]> => [
  [keptPredicates.sourceRef, identity.sourceRef],
  [keptPredicates.locator, identity.locator],
  [keptPredicates.sourceDigest, identity.sourceDigest],
  [keptPredicates.textDigest, identity.textDigest],
  [keptPredicates.extractorName, identity.extractor.name],
  [keptPredicates.extractorVersion, identity.extractor.version],
  [keptPredicates.normalizationVersion, identity.normalizationVersion]
]

const refused = (reason: SourceTextEntityRefusalReason): SourceTextEntityRefused =>
  SourceTextEntityRefused.make({ reason })

const decodeIdentity = S.decodeUnknownEffect(SourceTextIdentity)

const decodeObjectRef = S.decodeEffect(ObjectRef)

const isCaptureType = (quad: Quad): boolean =>
  quad.predicate.value === RDF_TYPE.value && NamedNode.is(quad.object) && quad.object.value === captureClass.value

const captureSubject = (quads: ReadonlyArray<Quad>): Result.Result<Subject, SourceTextEntityRefused> =>
  pipe(
    A.filter(quads, isCaptureType),
    A.map((quad) => quad.subject),
    A.match({
      onEmpty: () => Result.fail(refused("NotACapture")),
      onNonEmpty: (subjects) =>
        subjects.length === 1 ? Result.succeed(A.headNonEmpty(subjects)) : Result.fail(refused("NotACapture"))
    })
  )

const simpleValue = (object: ObjectTerm): Result.Result<string, SourceTextEntityRefused> =>
  Literal.is(object) && SimpleLiteralForm.is(object.form)
    ? Result.succeed(object.value)
    : Result.fail(refused("IntegrityMismatch"))

const keptValue =
  (options: { readonly quads: ReadonlyArray<Quad>; readonly subject: Subject }) =>
  (predicate: NamedNode): Result.Result<string, SourceTextEntityRefused> =>
    pipe(
      A.filter(
        options.quads,
        (quad) =>
          quad.subject.termType === options.subject.termType &&
          quad.subject.value === options.subject.value &&
          quad.predicate.value === predicate.value
      ),
      A.match({
        onEmpty: () => Result.fail(refused("MissingField")),
        onNonEmpty: (matches) =>
          matches.length === 1 ? simpleValue(A.headNonEmpty(matches).object) : Result.fail(refused("DuplicateField"))
      })
    )

/**
 * Project a source-text identity to its `prov:Entity` dataset.
 *
 * **Example** (Project an identity)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as HashSet from "effect/HashSet"
 * import * as S from "effect/Schema"
 * import * as Str from "effect/String"
 * import { toDataset } from "@beep/rdf/SourceTextEntity"
 * import { SourceTextIdentity } from "@beep/text/SourceTextIdentity"
 *
 * const program = Effect.gen(function* () {
 *   const identity = yield* S.decodeEffect(SourceTextIdentity)({
 *     scopeRef: "matter:example",
 *     sourceRef: "source:example",
 *     locator: "documents/source.txt",
 *     sourceDigest: `sha256:${Str.repeat(64)("a")}`,
 *     textDigest: `sha256:${Str.repeat(64)("b")}`,
 *     extractor: { name: "utf8", version: "1" },
 *     normalizationVersion: "1"
 *   })
 *   const dataset = yield* toDataset(identity)
 *   yield* dataset.quads.pipe(HashSet.size, Effect.log)
 * })
 * void program
 * ```
 *
 * @category converting
 */
export const toDataset = Effect.fn("SourceTextEntity.toDataset")(function* (
  identity: SourceTextIdentity
): Effect.fn.Return<Dataset, SourceTextEntityError | S.SchemaError, Digest.Digest> {
  const captureId = yield* mintCaptureId(identity)
  const subjectIri = instanceIri(captureId)
  const subject = makeNamedNode(subjectIri)
  const entityId = yield* decodeObjectRef(subjectIri)
  const entity = yield* Effect.fromResult(
    provBundleToDataset(ProvBundle.make({ records: [Entity.make({ id: O.some(entityId) })] }))
  )
  const kept = A.map(keptFields(identity), ([predicate, value]) => makeQuad(subject, predicate, makeLiteral(value)))
  return makeDataset([...entity.quads, makeQuad(subject, RDF_TYPE, captureClass), ...kept])
})

/**
 * Read a source-text identity back from its `prov:Entity` dataset under the
 * reader's scope.
 *
 * **Details**
 *
 * The decoder refuses a dataset with no single capture subject, a missing or
 * repeated kept field, a capture id that does not name the subject, and any
 * quad the projection of the decoded identity would not write.
 *
 * **Example** (Round-trip an identity)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import * as Str from "effect/String"
 * import { fromDataset, toDataset } from "@beep/rdf/SourceTextEntity"
 * import { SourceTextIdentity } from "@beep/text/SourceTextIdentity"
 *
 * const program = Effect.gen(function* () {
 *   const identity = yield* S.decodeEffect(SourceTextIdentity)({
 *     scopeRef: "matter:example",
 *     sourceRef: "source:example",
 *     locator: "documents/source.txt",
 *     sourceDigest: `sha256:${Str.repeat(64)("a")}`,
 *     textDigest: `sha256:${Str.repeat(64)("b")}`,
 *     extractor: { name: "utf8", version: "1" },
 *     normalizationVersion: "1"
 *   })
 *   const decoded = yield* toDataset(identity).pipe(Effect.flatMap(fromDataset("matter:example")))
 *   yield* Effect.log(decoded.sourceRef)
 * })
 * void program
 * ```
 *
 * @category converting
 */
export const fromDataset = (scopeRef: string) =>
  Effect.fn("SourceTextEntity.fromDataset")(function* (
    dataset: Dataset
  ): Effect.fn.Return<SourceTextIdentity, SourceTextEntityError | S.SchemaError, Digest.Digest> {
    const quads = A.fromIterable(dataset.quads)
    const subject = yield* Effect.fromResult(captureSubject(quads))
    const field = keptValue({ quads, subject })
    const values = yield* Effect.fromResult(
      Result.all({
        sourceRef: field(keptPredicates.sourceRef),
        locator: field(keptPredicates.locator),
        sourceDigest: field(keptPredicates.sourceDigest),
        textDigest: field(keptPredicates.textDigest),
        extractorName: field(keptPredicates.extractorName),
        extractorVersion: field(keptPredicates.extractorVersion),
        normalizationVersion: field(keptPredicates.normalizationVersion)
      })
    )
    const identity = yield* decodeIdentity({
      scopeRef,
      sourceRef: values.sourceRef,
      locator: values.locator,
      sourceDigest: values.sourceDigest,
      textDigest: values.textDigest,
      extractor: { name: values.extractorName, version: values.extractorVersion },
      normalizationVersion: values.normalizationVersion
    }).pipe(Effect.mapError(() => refused("IntegrityMismatch")))
    const captureId = yield* mintCaptureId(identity)
    if (instanceIri(captureId) !== subject.value) {
      return yield* refused("IntegrityMismatch")
    }
    const expected = yield* toDataset(identity)
    if (dataset.quads.pipe(HashSet.difference(expected.quads), HashSet.size) > 0) {
      return yield* refused("UnknownQuad")
    }
    if (expected.quads.pipe(HashSet.difference(dataset.quads), HashSet.size) > 0) {
      return yield* refused("MissingField")
    }
    return identity
  })
