/**
 * Containment: the strict order structure and segmentation annotations form
 * over one capture.
 *
 * **Details**
 *
 * `outer` contains `inner` when both have one target and a containment level,
 * `outer`'s range covers `inner`'s and `outer`'s level is not higher, and
 * strictly lower on equal spans. Ranges are the anchors' UTF-16 code unit
 * ranges. Extraction kinds, which have no level, and multi-target annotations
 * take part in no containment. A one-sentence paragraph contains its sentence;
 * a word whose range includes a sentence does not.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { Anchored } from "@beep/text/Occurrence"
import type { Position } from "@beep/text/OffsetUnit"

import type { AnnotationDocumentView } from "./AnnotationDocument.ts"
import type { AnnotationId } from "./AnnotationId.schema.ts"
import type { KindRegistry } from "./Kind.ts"

type Located = { readonly range: Position; readonly level: number }

const levelOf = (kinds: KindRegistry) => {
  const handlers = R.map(kinds, (kind) => () => kind.level)
  const find = Match.type<{ readonly _tag: string }>().pipe(Match.tags(handlers), Match.option)
  return (annotation: { readonly _tag: string }): O.Option<number> => O.flatten(find(annotation))
}

const locate = (input: {
  readonly level: (annotation: { readonly _tag: string }) => O.Option<number>
  readonly document: AnnotationDocumentView
  readonly id: AnnotationId
}): O.Option<Located> =>
  input.document.annotations.pipe(
    HashMap.get(input.id),
    O.flatMap((annotation) =>
      O.all({
        range: annotation.targets.pipe(
          A.fromIterable,
          O.liftPredicate((targets) => A.isReadonlyArrayEmpty(A.drop(targets, 1))),
          O.flatMap(A.head),
          O.flatMap((target) => HashMap.get(input.document.anchors, target)),
          O.map(Anchored.range)
        ),
        level: input.level(annotation)
      })
    )
  )

const covers: {
  (inner: Located): (outer: Located) => boolean
  (outer: Located, inner: Located): boolean
} = dual(2, (outer: Located, inner: Located): boolean => {
  const within = outer.range.start <= inner.range.start && inner.range.end <= outer.range.end
  const sameSpan = outer.range.start === inner.range.start && outer.range.end === inner.range.end
  return within && (sameSpan ? outer.level < inner.level : outer.level <= inner.level)
})

/**
 * Whether annotation `outer` contains annotation `inner` in a document, over a kind registry that supplies the
 * levels.
 *
 * **Details**
 *
 * True when both have one target and a level, `outer`'s range covers
 * `inner`'s, and `outer.level <= inner.level`, strictly on equal spans. An id
 * absent from the document, a kind outside the registry, an extraction kind
 * and a multi-target annotation all give `false`.
 *
 * **Example** (Ask whether a paragraph contains a sentence)
 *
 * ```ts
 * import { contains } from "@beep/annotation/Containment"
 * import type { AnnotationId } from "@beep/annotation/AnnotationId"
 * import { DocumentKinds } from "@beep/annotation/Kinds"
 * import type { TextDocument } from "@beep/annotation/Kinds"
 *
 * const holds = (document: TextDocument, paragraph: AnnotationId, sentence: AnnotationId) =>
 *   contains(DocumentKinds)(document, paragraph, sentence)
 * typeof holds // => "function"
 * ```
 *
 * @category predicates
 */
export const contains = (
  kinds: KindRegistry
): {
  (outer: AnnotationId, inner: AnnotationId): (document: AnnotationDocumentView) => boolean
  (document: AnnotationDocumentView, outer: AnnotationId, inner: AnnotationId): boolean
} => {
  const level = levelOf(kinds)
  return dual(3, (document: AnnotationDocumentView, outer: AnnotationId, inner: AnnotationId): boolean =>
    O.exists(O.all([locate({ level, document, id: outer }), locate({ level, document, id: inner })]), ([o, i]) =>
      covers(o, i)
    )
  )
}
