/**
 * The keyed tables of a serialized annotation document.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { Anchored, OccurrenceId } from "@beep/text/Occurrence"
import { SourceTextIdentity } from "@beep/text/SourceTextIdentity"

import { AnnotationId, AnnotationTargets } from "./AnnotationId.schema.ts"
import { Generation } from "./Generation.ts"
import type { ClosedKindRegistry, KindRegistry } from "./Kind.ts"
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
   * @category models
   */
  export type Encoded = "anchors" | "annotations" | "attribution"
}

const sameCapture = S.toEquivalence(SourceTextIdentity)

const AnnotationDocumentView = S.Struct({
  text: SourceTextIdentity,
  anchors: S.HashMap(OccurrenceId, Anchored),
  annotations: S.HashMap(AnnotationId, S.Struct({ _tag: S.String, targets: AnnotationTargets, body: S.Unknown })),
  attribution: S.HashMap(AnnotationId, S.HashSet(Generation))
}).pipe(
  $I.annotate("AnnotationDocumentView", {
    description: "The kind-independent view of an annotation document over one text capture."
  })
)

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
export type AnnotationDocumentView = typeof AnnotationDocumentView.Type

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
    const allowed = S.is(S.Struct({ _tag: S.Literals(kind.references) }))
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
  const cases: ReadonlyArray<Kinds[keyof Kinds & string]["case"]> = A.map(R.values(kinds), (kind) => kind.case)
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
