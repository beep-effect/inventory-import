/**
 * Merge: the union of two annotation documents over one text capture.
 *
 * **Details**
 *
 * Every table of a document is content-keyed, so the union of two documents
 * is idempotent, commutative and associative. A merge refuses two documents on
 * different captures with `@beep/text`'s `CaptureMismatch`, and a union that
 * would give one (content, activity) pair two times with
 * {@link GenerationTimeConflict}. Both refusals are the same value in either
 * argument order: the captures are ordered by their eight fields, and the
 * least conflict is reported with the earlier time on the left.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { ActivityId } from "@beep/schema/ContentHash"
import { absentAsNone } from "@beep/schema/Wire"
import { CaptureMismatch } from "@beep/text/LocatorMap"
import { SourceTextIdentity } from "@beep/text/SourceTextIdentity"

import type { AnnotationDocumentView } from "./AnnotationDocument.ts"
import { AnnotationId } from "./AnnotationId.schema.ts"
import type { Generation } from "./Generation.ts"
import { $I } from "./internal/identity.ts"

const sameCapture = S.toEquivalence(SourceTextIdentity)

/**
 * Two generations of one (content, activity) pair that state different times, None against Some included, the
 * earlier time on the left and None first.
 *
 * **Example** (Read the conflicting pair)
 *
 * ```ts
 * import { AnnotationId } from "@beep/annotation/AnnotationId"
 * import { GenerationTimeConflict } from "@beep/annotation/Merge"
 * import { ActivityId } from "@beep/schema/ContentHash"
 * import * as DateTime from "effect/DateTime"
 * import * as O from "effect/Option"
 *
 * const conflict = GenerationTimeConflict.make({
 *   annotation: AnnotationId.make("sha256:8a816f6d07f571cb31aba23d9650d0cb67c72ce6832c12b6c89f388b6fd9ddb9"),
 *   activity: ActivityId.make("sha256:2a2b259a63e6402ee336c2e1d4f1023b98bee9880bfa586fface844bca277388"),
 *   left: O.none(),
 *   right: O.some(DateTime.makeUnsafe(0)),
 * })
 * O.isNone(conflict.left) // => true
 * ```
 *
 * @see {@link GenerationTimeConflict.Encoded} for fields such as `_tag` and `annotation`
 * @category errors
 */
export class GenerationTimeConflict extends S.TaggedError<GenerationTimeConflict, { readonly brand: unique symbol }>(
  $I.id("GenerationTimeConflict")
)(
  "GenerationTimeConflict",
  {
    annotation: AnnotationId,
    activity: ActivityId,
    left: absentAsNone(S.DateTimeUtcFromMillis, { description: "The earlier stated time; absent when none." }),
    right: absentAsNone(S.DateTimeUtcFromMillis, { description: "The later stated time; absent when none." })
  },
  {
    description:
      "Two generations of one (content, activity) pair that state different times, None against Some included, the earlier time on the left and None first."
  }
) {
  static readonly is = S.is(this)
}

export declare namespace GenerationTimeConflict {
  /**
   * Wire shape of a {@link GenerationTimeConflict}: each time in epoch milliseconds, absent when none was stated.
   *
   * @see {@link GenerationTimeConflict} for the schema that checks fields such as `_tag` and `annotation`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "GenerationTimeConflict"
    readonly annotation: AnnotationId.Encoded
    readonly activity: `sha256:${string}`
    readonly left?: number
    readonly right?: number
  }
}

const captureOrder: Order.Order<SourceTextIdentity> = Order.mapInput(
  A.makeOrder(Order.String),
  (capture: SourceTextIdentity): ReadonlyArray<string> => [
    capture.scopeRef,
    capture.sourceRef,
    capture.locator,
    capture.sourceDigest,
    capture.textDigest,
    capture.extractor.name,
    capture.extractor.version,
    capture.normalizationVersion
  ]
)

const timeOrder: Order.Order<O.Option<DateTime.Utc>> = O.makeOrder(DateTime.Order)

const conflictOrder: Order.Order<GenerationTimeConflict> = Order.mapInput(
  A.makeOrder(Order.String),
  (conflict: GenerationTimeConflict): ReadonlyArray<string> => [conflict.annotation, conflict.activity]
)

const conflictsOfAttributionRow = ([annotation, generations]: readonly [
  AnnotationId,
  HashSet.HashSet<Generation>
]): ReadonlyArray<GenerationTimeConflict> =>
  generations.pipe(
    A.groupBy((generation) => generation.activity),
    R.values,
    A.flatMap((group): ReadonlyArray<GenerationTimeConflict> =>
      A.match(A.drop(group, 1), {
        onEmpty: A.empty,
        onNonEmpty: () => {
          const times = A.map(group, (generation) => generation.at)
          return [
            GenerationTimeConflict.make({
              annotation,
              activity: A.headNonEmpty(group).activity,
              left: A.min(times, timeOrder),
              right: A.max(times, timeOrder)
            })
          ]
        }
      })
    )
  )

type Attribution = AnnotationDocumentView["attribution"]

const unionAttribution: {
  (that: Attribution): (self: Attribution) => Attribution
  (self: Attribution, that: Attribution): Attribution
} = dual(2, (self: Attribution, that: Attribution): Attribution =>
  HashMap.reduce(that, self, (merged, generations, id) =>
    HashMap.set(
      merged,
      id,
      merged.pipe(HashMap.get(id), O.match({ onNone: () => generations, onSome: HashSet.union(generations) }))
    )
  )
)

/**
 * Merge two annotation documents over one capture: the union of their
 * anchors, annotations and attribution sets.
 *
 * **Details**
 *
 * Refuses documents on different captures with `CaptureMismatch`, its two
 * captures ordered by their eight fields, and a union that gives one
 * (content, activity) pair two times with the least
 * {@link GenerationTimeConflict} by (annotation id, activity id). So
 * `merge(a, b)` and `merge(b, a)` are the same `Result`, refusals included.
 *
 * @category combinators
 */
export const merge: {
  /**
   * Data-last: the second document first, for a pipe.
   *
   * **Example** (Merge a document into itself in a pipe)
   *
   * ```ts
   * import type { TextDocument } from "@beep/annotation/Kinds"
   * import { merge } from "@beep/annotation/Merge"
   * import { pipe } from "effect/Function"
   *
   * const twice = (document: TextDocument) => pipe(document, merge(document))
   * typeof twice // => "function"
   * ```
   */
  <Document extends AnnotationDocumentView>(
    that: Document
  ): (self: Document) => Result.Result<Document, CaptureMismatch | GenerationTimeConflict>
  /**
   * Data-first: both documents in one call.
   *
   * **Example** (Merge a document with itself)
   *
   * ```ts
   * import type { TextDocument } from "@beep/annotation/Kinds"
   * import { merge } from "@beep/annotation/Merge"
   *
   * const twice = (document: TextDocument) => merge(document, document)
   * typeof twice // => "function"
   * ```
   */
  <Document extends AnnotationDocumentView>(
    self: Document,
    that: Document
  ): Result.Result<Document, CaptureMismatch | GenerationTimeConflict>
} = dual(
  2,
  <Document extends AnnotationDocumentView>(
    self: Document,
    that: Document
  ): Result.Result<Document, CaptureMismatch | GenerationTimeConflict> => {
    if (!sameCapture(self.text, that.text)) {
      return Result.fail(
        CaptureMismatch.make({
          left: Order.min(captureOrder)(self.text, that.text),
          right: Order.max(captureOrder)(self.text, that.text)
        })
      )
    }
    const attribution = unionAttribution(self.attribution, that.attribution)
    const conflicts = A.flatMap(HashMap.toEntries(attribution), conflictsOfAttributionRow)
    return A.match(conflicts, {
      onEmpty: () =>
        Result.succeed(
          Object.assign({}, self, {
            anchors: HashMap.union(self.anchors, that.anchors),
            annotations: HashMap.union(self.annotations, that.annotations),
            attribution
          })
        ),
      onNonEmpty: (found) => Result.fail(A.min(found, conflictOrder))
    })
  }
)
