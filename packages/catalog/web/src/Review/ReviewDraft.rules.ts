/**
 * How the review names decisions taken back by a column match.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { WordsShape } from "@beep/locale/Words"

import { ReviewNotice, reviewNotices } from "@inventory/catalog-contract/Import/ReviewNotice.catalog"
import { englishWords, fieldBook } from "@inventory/catalog-contract/Import/RowReason.catalog"
import type { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
import type { TakenBackKind } from "@inventory/catalog-contract/Import/values/TakenBackKind.value"
import { Field } from "@inventory/catalog-contract/values/Field.value"

/**
 * The decisions the server did not apply, in a sentence, each by what it was and its row: "Unit cost on row 55; the
 * Replace on row 7 (SKU matched again)". An accept is named by its field alone, as it always was.
 *
 * @category formatting
 */
export const acceptsSentenceFor =
  (words: WordsShape) =>
  (accepts: ReadonlyArray<StaleAccept>): string =>
    A.join(
      A.map(accepts, (taken) => {
        const sayNotice = words.say(reviewNotices)
        const row = sayNotice(ReviewNotice.cases.FollowingRow.make({ place: Str.replace(/^row-/, "")(taken.rowId) }))
        const field = O.match(S.decodeUnknownOption(Field)(taken.field), {
          onNone: () => taken.field,
          onSome: words.say(fieldBook)
        })
        const said: Record<TakenBackKind, string> = {
          Accept: sayNotice(ReviewNotice.cases.Accept.make({ field, row })),
          Stored: sayNotice(ReviewNotice.cases.Stored.make({ field, row })),
          Twin: sayNotice(ReviewNotice.cases.Twin.make({ field, row })),
          Undo: sayNotice(ReviewNotice.cases.Undo.make({ field, row }))
        }
        return said[taken.kind]
      }),
      "; "
    )

/**
 * Describe the accepted review decisions in English.
 *
 * @category formatting
 */
export const acceptsSentence = acceptsSentenceFor(englishWords)
