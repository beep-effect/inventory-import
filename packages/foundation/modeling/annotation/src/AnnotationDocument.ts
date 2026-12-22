/**
 * Annotation documents: the schema ingredients of a caller-owned document over
 * one text capture, its pure checks, and its one checked codec.
 *
 * **Details**
 *
 * A document holds its capture (`text`), an anchors table keyed by occurrence
 * id, an annotations table keyed by annotation id, and attribution keyed by
 * annotation id with one {@link Generation} per activity. The schema checks
 * what needs no hash; {@link makeDocumentCodec} adds the key verification
 * that does, refuses a repeated key, writes one canonical JSON form, and
 * assembles a document from unkeyed parts.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import { constFalse, constTrue } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Digest from "effect/crypto/Digest"

import type { PreimageMintError } from "@beep/jsonc/Mint"
import type { ActivityId } from "@beep/schema/ContentHash"
import { ContentHash } from "@beep/schema/ContentHash"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { Anchored, OccurrenceId, mintOccurrenceId } from "@beep/text/Occurrence"
import { SourceTextIdentity } from "@beep/text/SourceTextIdentity"

import { AnnotationId } from "./AnnotationId.schema.ts"
import { Generation, mintRunEntityId } from "./Generation.ts"
import type { Annotation, AnnotationKind, ClosedKindRegistry, KindRegistry } from "./Kind.ts"
import { mintAnnotationId } from "./Kind.ts"
import { canonicalDocumentJson, decodeEnvelope, refuseRepeatedKeys } from "./internal/documentJson.ts"
import { $I } from "./internal/identity.ts"

/**
 * A keyed table of an annotation document.
 *
 * **Details**
 *
 * Duplicate-key diagnostics identify the table by its JSON property name.
 *
 * **Example** (Recognize a table name)
 *
 * ```ts
 * import { DocumentTable } from "@beep/annotation/AnnotationDocument"
 * import * as S from "effect/Schema"
 *
 * S.is(DocumentTable)("anchors") // => true
 * S.is(DocumentTable)("text") // => false
 * ```
 *
 * @see {@link DocumentTable.Encoded} for the input alternatives including `"anchors"` and `"annotations"`
 * @see {@link DocumentKeyRepeated} for the duplicate-key diagnostic that identifies this table
 * @category models
 */
// literal-case: these are property names in the upstream annotation document JSON format.
export const DocumentTable = LiteralKit(["anchors", "annotations", "attribution"]).pipe(
  $I.annotate("DocumentTable", { description: "A keyed table of an annotation document." })
)

export type DocumentTable = typeof DocumentTable.Type

export declare namespace DocumentTable {
  /**
   * JSON property name identifying the keyed table.
   *
   * @see {@link DocumentTable} for the schema that distinguishes the cases including `"anchors"` and `"annotations"`
   * @category models
   */
  export type Encoded = "anchors" | "annotations" | "attribution"
}

const sameCapture = S.toEquivalence(SourceTextIdentity)

/**
 * The kind-independent view every document built from
 * {@link makeAnnotationDocument} satisfies: annotations are read as
 * `{ _tag, targets, body }` with the body unread.
 *
 * **Gotchas**
 *
 * Only the type is exported, not a schema: a branded schema would be
 * nominal, and no caller-owned document would satisfy it.
 *
 * @category models
 */
export interface AnnotationDocumentView {
  readonly text: SourceTextIdentity
  readonly anchors: HashMap.HashMap<OccurrenceId, Anchored>
  readonly annotations: HashMap.HashMap<AnnotationId, AnnotationKind<string, typeof S.Unknown, string>["case"]["Type"]>
  readonly attribution: HashMap.HashMap<AnnotationId, HashSet.HashSet<Generation>>
}

const everyTargetResolves = (document: AnnotationDocumentView): boolean =>
  HashMap.every(document.annotations, (annotation) =>
    HashSet.every(annotation.targets, (target) => HashMap.has(document.anchors, target))
  )

const everyAnnotationAttributed = (document: AnnotationDocumentView): boolean =>
  HashMap.every(document.annotations, (_, id) =>
    document.attribution.pipe(
      HashMap.get(id),
      O.exists((generations) => !HashSet.isEmpty(generations))
    )
  )

const everyAnchorOnCapture = (document: AnnotationDocumentView): boolean =>
  HashMap.every(document.anchors, (anchored) => sameCapture(Anchored.source(anchored), document.text))

const attributionWellKeyed = (document: AnnotationDocumentView): boolean =>
  HashMap.every(
    document.attribution,
    (generations, id) =>
      HashMap.has(document.annotations, id) &&
      HashSet.every(generations, (generation) => Eq.equals(generation.content, id)) &&
      generations.pipe(
        HashSet.map((generation) => generation.activity),
        HashSet.size
      ) === HashSet.size(generations)
  )

/**
 * The pure document checks: every target has an anchors row, every
 * annotation is attributed, every anchor's receipt names the capture, and
 * attribution is keyed by annotation with one generation per activity.
 *
 * **Details**
 *
 * Whether a key is the hash of its value needs the digest service, so the
 * checked decode of the document codec verifies keys after these
 * checks pass.
 *
 * @category predicates
 */
export const AnnotationDocumentChecks = S.makeFilterGroup(
  [
    S.makeFilter(everyTargetResolves, {
      description: "Every annotation target has a row in the anchors table."
    }),
    S.makeFilter(everyAnnotationAttributed, {
      description: "Every annotation has a non-empty generation set."
    }),
    S.makeFilter(everyAnchorOnCapture, {
      description: "Every anchors row carries a receipt whose source is the document's capture."
    }),
    S.makeFilter(attributionWellKeyed, {
      description: "Attribution keys are annotations, each generation names its key, one generation per activity."
    })
  ],
  { description: "The pure invariants of an annotation document." }
)

/**
 * Whether every annotation id a body references names an annotation of the
 * document whose kind the referencing kind may reference.
 *
 * @category predicates
 */
export const referencesResolve = (kinds: KindRegistry) => {
  const handlers = R.map(kinds, (kind) => {
    const allowed = (target: { readonly _tag: string }) =>
      A.some(kind.references, (name) => Match.value(target).pipe(Match.tag(name, constTrue), Match.orElse(constFalse)))
    return (annotation: { readonly _tag: string; readonly body: unknown }) => (document: AnnotationDocumentView) =>
      A.every(A.fromIterable(kind.referencedIds(annotation.body)), (id) =>
        document.annotations.pipe(HashMap.get(id), O.exists(allowed))
      )
  })
  return (document: AnnotationDocumentView): boolean =>
    HashMap.every(document.annotations, (annotation) =>
      Match.value(annotation).pipe(
        Match.tags(handlers),
        Match.option,
        O.exists((resolve) => resolve(document))
      )
    )
}

const referencesResolveCheck = (kinds: KindRegistry) =>
  S.makeFilter(referencesResolve(kinds), {
    description: "Every referenced annotation id resolves to an annotation of an allowed kind in the document."
  })

/**
 * Schema ingredients of a caller-owned annotation document over a closed kind
 * registry: the annotation union, the four fields and the checks.
 *
 * **Details**
 *
 * The caller wraps `fields` in its own annotated `S.Opaque` struct and
 * applies `checks`, which hold {@link AnnotationDocumentChecks} and the
 * registry's {@link referencesResolve}.
 *
 * @category constructors
 */
export const makeAnnotationDocument = <const Kinds extends KindRegistry & ClosedKindRegistry<Kinds>>(kinds: Kinds) => {
  const cases: ReadonlyArray<Kinds[keyof Kinds & string]["case"]> = R.collect(kinds, (_key, kind) => kind.case)
  const Annotation = S.Union(cases)
  return {
    Annotation,
    fields: {
      text: SourceTextIdentity,
      anchors: S.HashMap(OccurrenceId, Anchored),
      annotations: S.HashMap(AnnotationId, Annotation),
      attribution: S.HashMap(AnnotationId, S.HashSet(Generation))
    },
    checks: S.makeFilterGroup([AnnotationDocumentChecks, referencesResolveCheck(kinds)], {
      description: "The pure document invariants plus body reference resolution."
    })
  }
}

/**
 * A document key that does not equal the content hash of its value: an anchors key that is not the occurrence id of
 * its row, an annotation key that is not the content id of its annotation, or a generation whose run is not the hash
 * of its pair.
 *
 * **Example** (Read the mismatched table)
 *
 * ```ts
 * import { DocumentKeyMismatch } from "@beep/annotation/AnnotationDocument"
 * import { ContentHash } from "@beep/schema/ContentHash"
 *
 * const error = DocumentKeyMismatch.make({
 *   table: "annotations",
 *   key: ContentHash.make("sha256:8a816f6d07f571cb31aba23d9650d0cb67c72ce6832c12b6c89f388b6fd9ddb9"),
 * })
 * error.table // => "annotations"
 * ```
 *
 * @see {@link DocumentKeyMismatch.Encoded} for fields such as `_tag` and `table`
 * @category errors
 */
export class DocumentKeyMismatch extends S.TaggedError<DocumentKeyMismatch, { readonly brand: unique symbol }>(
  $I.id("DocumentKeyMismatch")
)(
  "DocumentKeyMismatch",
  { table: DocumentTable, key: ContentHash },
  {
    description:
      "A document key that does not equal the content hash of its value: an anchors key that is not the occurrence id of its row, an annotation key that is not the content id of its annotation, or a generation whose run is not the hash of its pair."
  }
) {}

export declare namespace DocumentKeyMismatch {
  /**
   * Wire shape of a {@link DocumentKeyMismatch}.
   *
   * @see {@link DocumentKeyMismatch} for the schema that checks fields such as `_tag` and `table`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DocumentKeyMismatch"
    readonly table: DocumentTable.Encoded
    readonly key: `sha256:${string}`
  }
}

/**
 * A key that appears twice in one keyed table of a document's JSON, which the bare schema would keep as its last
 * entry and drop the first without notice.
 *
 * **Example** (Read the repeated key)
 *
 * ```ts
 * import { DocumentKeyRepeated } from "@beep/annotation/AnnotationDocument"
 *
 * const error = DocumentKeyRepeated.make({ table: "anchors", key: "sha256:aa" })
 * error.key // => "sha256:aa"
 * ```
 *
 * @see {@link DocumentKeyRepeated.Encoded} for fields such as `_tag` and `table`
 * @category errors
 */
export class DocumentKeyRepeated extends S.TaggedError<DocumentKeyRepeated, { readonly brand: unique symbol }>(
  $I.id("DocumentKeyRepeated")
)(
  "DocumentKeyRepeated",
  { table: DocumentTable, key: S.String },
  {
    description:
      "A key that appears twice in one keyed table of a document's JSON, which the bare schema would keep as its last entry and drop the first without notice."
  }
) {}

export declare namespace DocumentKeyRepeated {
  /**
   * Wire shape of a {@link DocumentKeyRepeated}.
   *
   * @see {@link DocumentKeyRepeated} for the schema that checks fields such as `_tag` and `table`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DocumentKeyRepeated"
    readonly table: DocumentTable.Encoded
    readonly key: string
  }
}

/**
 * Why the parts of an annotation document do not make a document: an anchor names another capture, a target has no
 * anchor, or a body reference names no annotation of an allowed kind.
 *
 * **Example** (Check a refusal reason)
 *
 * ```ts
 * import { DocumentAssemblyRefusal } from "@beep/annotation/AnnotationDocument"
 *
 * DocumentAssemblyRefusal.is.TargetWithoutAnchor("TargetWithoutAnchor") // => true
 * ```
 *
 * @see {@link DocumentAssemblyRefusal.Encoded} for the input alternatives including `"AnchorOffCapture"` and `"TargetWithoutAnchor"`
 * @category models
 */
export const DocumentAssemblyRefusal = LiteralKit([
  "AnchorOffCapture",
  "TargetWithoutAnchor",
  "ReferenceUnresolved"
]).pipe(
  $I.annotate("DocumentAssemblyRefusal", {
    description:
      "Why the parts of an annotation document do not make a document: an anchor names another capture, a target has no anchor, or a body reference names no annotation of an allowed kind."
  })
)

export type DocumentAssemblyRefusal = typeof DocumentAssemblyRefusal.Type

export declare namespace DocumentAssemblyRefusal {
  /**
   * Wire spelling of the refusal reason.
   *
   * @see {@link DocumentAssemblyRefusal} for the schema that distinguishes the cases including `"AnchorOffCapture"` and `"TargetWithoutAnchor"`
   * @category models
   */
  export type Encoded = "AnchorOffCapture" | "TargetWithoutAnchor" | "ReferenceUnresolved"
}

/**
 * The parts given to a document codec's assemble do not make a document.
 *
 * **Example** (Read the assembly refusal)
 *
 * ```ts
 * import { DocumentAssemblyRefused } from "@beep/annotation/AnnotationDocument"
 *
 * DocumentAssemblyRefused.make({ reason: "ReferenceUnresolved" }).reason // => "ReferenceUnresolved"
 * ```
 *
 * @see {@link DocumentAssemblyRefused.Encoded} for the `_tag` and `reason` fields
 * @category errors
 */
export class DocumentAssemblyRefused extends S.TaggedError<DocumentAssemblyRefused, { readonly brand: unique symbol }>(
  $I.id("DocumentAssemblyRefused")
)(
  "DocumentAssemblyRefused",
  { reason: DocumentAssemblyRefusal },
  { description: "The parts given to a document codec's assemble do not make a document." }
) {}

export declare namespace DocumentAssemblyRefused {
  /**
   * Wire shape of a {@link DocumentAssemblyRefused}.
   *
   * @see {@link DocumentAssemblyRefused} for the schema that checks the `_tag` and `reason` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DocumentAssemblyRefused"
    readonly reason: DocumentAssemblyRefusal.Encoded
  }
}

class EncodedDocumentUnreadable extends S.TaggedError<EncodedDocumentUnreadable, { readonly brand: unique symbol }>(
  $I.id("EncodedDocumentUnreadable")
)(
  "EncodedDocumentUnreadable",
  {},
  { description: "A document the schema itself encoded does not read back as the keyed tables of a document." }
) {}

type AnnotationShape =
  AnnotationDocumentView["annotations"] extends HashMap.HashMap<AnnotationId, infer Value> ? Value : never

type DocumentJson = ReturnType<typeof canonicalDocumentJson>

const requireKey =
  (expected: { readonly table: DocumentTable; readonly key: ContentHash }) =>
  (minted: ContentHash): Effect.Effect<void, DocumentKeyMismatch> =>
    Eq.equals(minted, expected.key) ? Effect.void : Effect.fail(DocumentKeyMismatch.make(expected))

/**
 * The one codec of a caller-owned document schema: the checked decode, the canonical encode, and the assembler.
 *
 * **Details**
 *
 * - `decode(input)` reads the JSON envelope, refuses a repeated key with
 *   {@link DocumentKeyRepeated}, decodes through the schema's JSON codec (the
 *   pure checks), then verifies that every key is the hash of its value, else
 *   {@link DocumentKeyMismatch}. It is the only decode path for document JSON
 *   from the wire or storage.
 * - `encode(document)` writes every table sorted by encoded key and every
 *   generation set sorted by run, so one document has one JSON form.
 * - `assemble(parts)` mints every key from a capture, one generation, anchors
 *   and annotations, refuses with {@link DocumentAssemblyRefused}, and
 *   validates the result through the schema's type side.
 *
 * The config holds the document schema and the kind registry its annotations belong to.
 *
 * **Gotchas**
 *
 * The bare schema stays exported for composition and generators. It accepts a
 * document whose keys were consistently forged; only `decode` refuses one.
 *
 * **Example** (Build the codec of the text document)
 *
 * ```ts
 * import { makeDocumentCodec } from "@beep/annotation/AnnotationDocument"
 * import { DocumentKinds, TextDocument } from "@beep/annotation/Kinds"
 * import * as Effect from "effect/Effect"
 *
 * const codec = makeDocumentCodec({ schema: TextDocument, kinds: DocumentKinds })
 * Effect.isEffect(codec.decode({})) // => true
 * ```
 *
 * @category constructors
 */
export const makeDocumentCodec = <
  Document extends S.Top & {
    readonly Type: AnnotationDocumentView
    readonly DecodingServices: never
    readonly EncodingServices: never
  },
  Kinds extends KindRegistry
>(config: {
  readonly schema: Document
  readonly kinds: Kinds
}) => {
  const json = S.toCodecJson(config.schema).pipe(
    withStatics((wire) => ({ decodeUnknownEffect: S.decodeUnknownEffect(wire), encodeEffect: S.encodeEffect(wire) }))
  )
  const validate = S.decodeUnknownEffect(S.toType(config.schema))
  const mintAnnotation = mintAnnotationId(config.kinds)
  const assemblyChecks: ReadonlyArray<
    readonly [DocumentAssemblyRefusal, (document: AnnotationDocumentView) => boolean]
  > = [
    ["AnchorOffCapture", everyAnchorOnCapture],
    ["TargetWithoutAnchor", everyTargetResolves],
    ["ReferenceUnresolved", referencesResolve(config.kinds)]
  ]

  const verify = Effect.fnUntraced(function* (
    document: AnnotationDocumentView
  ): Effect.fn.Return<void, DocumentKeyMismatch | PreimageMintError, Digest.Digest> {
    yield* Effect.forEach(
      document.anchors.pipe(HashMap.toEntries),
      ([key, anchored]) => Effect.flatMap(mintOccurrenceId(anchored), requireKey({ table: "anchors", key })),
      { concurrency: 1, discard: true }
    )
    yield* Effect.forEach(
      document.annotations.pipe(HashMap.toEntries),
      ([key, annotation]) => Effect.flatMap(mintAnnotation(annotation), requireKey({ table: "annotations", key })),
      { concurrency: 1, discard: true }
    )
    yield* Effect.forEach(
      A.flatMap(HashMap.toValues(document.attribution), A.fromIterable),
      (generation) =>
        Effect.flatMap(
          mintRunEntityId(generation.content, generation.activity),
          requireKey({ table: "attribution", key: generation.run })
        ),
      { concurrency: 1, discard: true }
    )
  })

  const decode = Effect.fn("AnnotationDocument.decodeChecked")(function* (
    input: unknown
  ): Effect.fn.Return<
    Document["Type"],
    S.SchemaError | DocumentKeyRepeated | DocumentKeyMismatch | PreimageMintError,
    Digest.Digest
  > {
    const envelope = yield* decodeEnvelope(input)
    yield* O.match(refuseRepeatedKeys(envelope), {
      onNone: () => Effect.void,
      onSome: (repeated) => Effect.fail(DocumentKeyRepeated.make(repeated))
    })
    const document = yield* json.decodeUnknownEffect(input)
    yield* verify(document)
    return document
  })

  const encode = Effect.fn("AnnotationDocument.encode")(function* (
    document: Document["Type"]
  ): Effect.fn.Return<DocumentJson, S.SchemaError> {
    const encoded = yield* json.encodeEffect(document)
    const envelope = yield* decodeEnvelope(encoded).pipe(
      Effect.catchTag("SchemaError", () => Effect.die(EncodedDocumentUnreadable.make({})))
    )
    return canonicalDocumentJson(envelope)
  })

  const assemble = Effect.fn("AnnotationDocument.assemble")(function* (parts: {
    readonly text: SourceTextIdentity
    readonly generation: { readonly activity: ActivityId; readonly at: O.Option<DateTime.Utc> }
    readonly anchors: Iterable<Anchored>
    readonly annotations: Iterable<Annotation<Kinds> & AnnotationShape>
  }): Effect.fn.Return<Document["Type"], DocumentAssemblyRefused | PreimageMintError, Digest.Digest> {
    const anchorRows = A.fromIterable(parts.anchors)
    const occurrenceIds = yield* Effect.forEach(anchorRows, mintOccurrenceId, { concurrency: 1 })
    const rows = A.fromIterable(parts.annotations)
    const annotationIds = yield* Effect.forEach(rows, mintAnnotation, { concurrency: 1 })
    const { activity, at } = parts.generation
    const generations = yield* Effect.forEach(
      annotationIds,
      (content) =>
        Effect.map(
          mintRunEntityId(content, activity),
          (run) => [content, HashSet.make(Generation.make({ run, content, activity, at }))] as const
        ),
      { concurrency: 1 }
    )
    const candidate: AnnotationDocumentView = {
      text: parts.text,
      anchors: HashMap.fromIterable(A.zip(occurrenceIds, anchorRows)),
      annotations: HashMap.fromIterable(A.zip(annotationIds, rows)),
      attribution: HashMap.fromIterable(generations)
    }
    const refusal = A.findFirst(assemblyChecks, ([reason, holds]) => (holds(candidate) ? O.none() : O.some(reason)))
    return yield* O.match(refusal, {
      onNone: () => validate(candidate),
      onSome: (reason) => Effect.fail(DocumentAssemblyRefused.make({ reason }))
    })
  })

  return { decode, encode, assemble }
}
