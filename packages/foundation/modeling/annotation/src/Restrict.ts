/**
 * Restriction: the part of an annotation document that holds a closed set of
 * kinds.
 *
 * **Details**
 *
 * A kind set is closed when every kind its kinds' bodies may reference is in
 * it. {@link restrict} keeps the annotations of a closed set, the anchors
 * their targets use and their attribution, and refuses an open set with
 * {@link RestrictionNotClosed} instead of dropping a dependent or widening.
 * {@link restrictToOa} narrows a text document to the five OA kinds.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { constFalse, constTrue, identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { CanonicalHashSet } from "@beep/schema/CanonicalHashSet"
import type { OccurrenceId } from "@beep/text/Occurrence"
import { defect } from "@beep/utils/Defect"

import type { AnnotationDocumentView } from "./AnnotationDocument.ts"
import type { KindName, KindRegistry } from "./Kind.ts"
import type { TextDocument } from "./Kinds.schema.ts"
import { DocumentKinds, OaDocument, OaKinds } from "./Kinds.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * The kinds a restriction must add to be closed under body references.
 *
 * **Example** (Read the missing kinds)
 *
 * ```ts
 * import { RestrictionNotClosed } from "@beep/annotation/Restrict"
 * import * as HashSet from "effect/HashSet"
 *
 * HashSet.has(RestrictionNotClosed.make({ missing: HashSet.make("Mention") }).missing, "Mention") // => true
 * ```
 *
 * @see {@link RestrictionNotClosed.Encoded} for the `_tag` and `missing` fields
 * @category errors
 */
export class RestrictionNotClosed extends S.TaggedError<RestrictionNotClosed, { readonly brand: unique symbol }>(
  $I.id("RestrictionNotClosed")
)(
  "RestrictionNotClosed",
  { missing: CanonicalHashSet(S.NonEmptyString) },
  { description: "The kinds a restriction must add to be closed under body references." }
) {}

export declare namespace RestrictionNotClosed {
  /**
   * Wire shape of a {@link RestrictionNotClosed}: the missing kind names ascending.
   *
   * @see {@link RestrictionNotClosed} for the schema that checks the `_tag` and `missing` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "RestrictionNotClosed"
    readonly missing: ReadonlyArray<string>
  }
}

class OaRestrictionBroken extends S.TaggedError<OaRestrictionBroken, { readonly brand: unique symbol }>(
  $I.id("OaRestrictionBroken")
)(
  "OaRestrictionBroken",
  {},
  { description: "A text document restricted to the OA kinds did not read as an OA document." }
) {}

/**
 * The least superset of a kind set that is closed under each kind's `references`, over a kind registry.
 *
 * **Example** (Close a relation over its Mentions)
 *
 * ```ts
 * import type { KindName } from "@beep/annotation/Kind"
 * import { DocumentKinds } from "@beep/annotation/Kinds"
 * import { closure } from "@beep/annotation/Restrict"
 * import * as HashSet from "effect/HashSet"
 *
 * const relations: ReadonlyArray<KindName<typeof DocumentKinds>> = ["RelationCandidate"]
 * HashSet.fromIterable(relations).pipe(closure(DocumentKinds), HashSet.has("Mention")) // => true
 * ```
 *
 * @category combinators
 */
export const closure = <const Kinds extends KindRegistry>(kinds: Kinds) => {
  const names = R.keys(kinds)
  const close = (kept: HashSet.HashSet<KindName<Kinds>>): HashSet.HashSet<KindName<Kinds>> => {
    const next = HashSet.union(
      kept,
      HashSet.fromIterable(
        A.filter(names, (name) =>
          HashSet.some(kept, (keptName) =>
            O.exists(R.get(kinds, keptName), (kind) => A.contains(kind.references, name))
          )
        )
      )
    )
    return HashSet.size(next) === HashSet.size(kept) ? kept : close(next)
  }
  return close
}

const tagged = (annotation: { readonly _tag: string }) => (name: string) =>
  Match.value(annotation).pipe(Match.tag(name, constTrue), Match.orElse(constFalse))

/**
 * Restrict a document to a closed kind set of a kind registry: the annotations of the kept kinds, the anchors their
 * targets use, and their attribution.
 *
 * **Details**
 *
 * The kept names are registered kind names by type. A set that is not closed
 * under body references is refused with {@link RestrictionNotClosed}; the
 * restriction never drops a dependent and never widens the set.
 *
 * **Example** (Keep the Mentions of a document)
 *
 * ```ts
 * import type { KindName } from "@beep/annotation/Kind"
 * import { DocumentKinds } from "@beep/annotation/Kinds"
 * import type { TextDocument } from "@beep/annotation/Kinds"
 * import { restrict } from "@beep/annotation/Restrict"
 * import * as HashSet from "effect/HashSet"
 *
 * const keep: ReadonlyArray<KindName<typeof DocumentKinds>> = ["Mention"]
 * const mentions = (document: TextDocument) => restrict(DocumentKinds)(HashSet.fromIterable(keep))(document)
 * typeof mentions // => "function"
 * ```
 *
 * @category combinators
 */
export const restrict = <const Kinds extends KindRegistry>(kinds: Kinds) => {
  const close = closure(kinds)
  return (keep: HashSet.HashSet<KindName<Kinds>>) => {
    const missing = keep.pipe(close, HashSet.difference(keep))
    const kept: HashSet.HashSet<string> = keep
    return <Document extends AnnotationDocumentView>(
      document: Document
    ): Result.Result<Document, RestrictionNotClosed> => {
      if (!HashSet.isEmpty(missing)) {
        return Result.fail(RestrictionNotClosed.make({ missing }))
      }
      const annotations = HashMap.filter(document.annotations, (annotation) => HashSet.some(kept, tagged(annotation)))
      const used = HashMap.reduce(annotations, HashSet.empty<OccurrenceId>(), (targets, annotation) =>
        HashSet.union(targets, annotation.targets)
      )
      return Result.succeed(
        Object.assign({}, document, {
          anchors: HashMap.filter(document.anchors, (_, id) => HashSet.has(used, id)),
          annotations,
          attribution: HashMap.filter(document.attribution, (_, id) => HashMap.has(annotations, id))
        })
      )
    }
  }
}

const restrictToOaKinds = restrict(DocumentKinds)(HashSet.fromIterable(R.keys(OaKinds)))

const toOaDocument = S.decodeUnknownResult(S.toType(OaDocument))

/**
 * Narrow a text document to the five OA kinds: {@link restrict} to their
 * names, then a decode of the result's type side through `OaDocument`.
 *
 * **Details**
 *
 * The OA kinds reference no kind, so the restriction cannot refuse, and every
 * annotation it keeps is of an OA kind, so the decode cannot fail. Either
 * failure would be a defect and throws. An `ExtractionDocument` widens to a
 * `TextDocument` first.
 *
 * **Example** (Narrow a document for the OA encoder)
 *
 * ```ts
 * import type { TextDocument } from "@beep/annotation/Kinds"
 * import { restrictToOa } from "@beep/annotation/Restrict"
 *
 * const forExport = (document: TextDocument) => restrictToOa(document)
 * typeof forExport // => "function"
 * ```
 *
 * @category combinators
 */
export const restrictToOa = (document: TextDocument): OaDocument =>
  Result.match(restrictToOaKinds(document).pipe(Result.flatMap(toOaDocument)), {
    onSuccess: identity,
    onFailure: () => defect(OaRestrictionBroken.make({}))
  })
