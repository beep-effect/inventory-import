/**
 * An import as stored, without its rows: what both stores read back and the handlers work from.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedHeadJson } from "@inventory/catalog-contract/Staging/values/StagedHeadJson.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Invariant } from "@inventory/kernel/Invariant"
import { Instant } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"
import { DraftStampJson } from "./DraftStamp.value.ts"
import { DraftStatus } from "./DraftStatus.value.ts"
import { MovesJson } from "./MovesJson.value.ts"
import { TakenBackJson } from "./TakenBackJson.value.ts"

const head = StagedHead.pipe(S.toType, S.Option)

/**
 * A draft's staged head, or none when it was staged with none
 *
 * **Details**
 *
 * A draft's stored head, read as an Option: `''` is a draft whose upload was gone when it was staged, any other text
 * is the staged head's JSON. One member a case, as `optionalPart` reads a stored part.
 *
 * @see {@link DraftHead.Encoded} for the draft head supplied as a string
 * @category models
 */
export const DraftHead = S.Union([
  S.Literal("").pipe(
    S.decodeTo(head.check(S.makeFilter(O.isNone, { title: "No staged head" })), {
      decode: SchemaGetter.transform(() => O.none()),
      encode: SchemaGetter.transform((): "" => "")
    })
  ),
  StagedHeadJson.pipe(
    S.decodeTo(head.check(S.makeFilter(O.isSome, { title: "A staged head" })), {
      decode: SchemaGetter.transform(O.some),
      encode: SchemaGetter.transformOptional(O.flatten)
    })
  )
]).pipe($I.annotate("DraftHead", { description: "A draft's staged head, or none when it was staged with none" }))
export type DraftHead = typeof DraftHead.Type
export declare namespace DraftHead {
  /**
   * The `DraftHead` shape as it is encoded.
   *
   * @see {@link DraftHead} for the schema that checks the draft head supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * An import as stored, without its rows
 *
 * @see {@link Draft.Encoded} for fields such as `id` and `fileName`
 * @category models
 */
export class Draft extends S.Opaque<Draft, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ImportId,
    fileName: S.String,
    head: DraftHead,
    rowCount: S.Int,
    status: DraftStatus,
    actorName: S.String,
    createdAt: Instant,
    confirmed: S.OptionFromNullOr(DraftStampJson).pipe(
      S.annotateKey({ description: "Who confirmed the import and when; none for an import never confirmed" })
    ),
    revision: S.Int,
    needsAtStart: S.Int,
    modelStaged: S.BooleanFromBit.pipe(
      S.annotateKey({ description: "Whether the draft projection recorded the upload" }),
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    ),
    choicesJson: S.String.annotateKey({
      description:
        "The chosen columns' JSON text, kept as stored: every save, decide and match compares it byte for byte to know the choices did not change"
    }),
    moves: MovesJson.annotateKey({
      description: "Every field that began to read another column at a match, oldest first: stored as `movesJson`"
    }),
    takenBack: TakenBackJson.annotateKey({
      description:
        "What each match of the open import took back from the stored decisions, oldest first: stored as `takenBackJson`; empty once it is confirmed"
    }),
    takenBackFrom: S.Int.annotateKey({
      description:
        "The revision from which `takenBack` holds what every match took back: 0 for an import created since it was kept, the confirm's revision after a confirm let them go. A match at or before it took back what no entry says"
    })
  }).pipe($I.annotate("Draft", { description: "An import as stored, without its rows" }))
) {
  /**
   * The staged head a draft's columns are read from. A draft staged with none (its upload gone) has no columns to
   * read: asking for them is a defect, as a stored head that does not decode was.
   */
  static readonly stagedHead = (draft: Draft): Effect.Effect<StagedHead> =>
    O.match(draft.head, {
      onNone: () => Effect.die(Invariant.make({ message: `the draft ${draft.id} was staged with no head` })),
      onSome: Effect.succeed
    })
}
export declare namespace Draft {
  /**
   * The `Draft` shape as it is encoded.
   *
   * @see {@link Draft} for the schema that checks fields such as `id` and `fileName`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly fileName: string
    readonly head: DraftHead.Encoded
    readonly rowCount: number
    readonly status: DraftStatus.Encoded
    readonly actorName: string
    readonly createdAt: Instant.Encoded
    readonly confirmed: DraftStampJson.Encoded | null
    readonly revision: number
    readonly needsAtStart: number
    readonly modelStaged?: 0 | 1
    readonly choicesJson: string
    readonly moves: MovesJson.Encoded
    readonly takenBack: TakenBackJson.Encoded
    readonly takenBackFrom: number
  }
}
