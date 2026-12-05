/**
 * A tab's notices as this browser keeps them, worked out of `Notice`, with the text they are kept as. The one thing not
 * to break: the text a tab wrote before a release is read by the next one.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Notice, hasNoticeTime } from "./Notice.value.ts"

/**
 * One tab's notices as this browser keeps them; none is no entry
 *
 * @category models
 */
export const NoticesKept = Notice.pipe(
  S.Array,
  S.OptionFromNullOr,
  $I.annotate("NoticesKept", {
    description: "One tab's notices as this browser keeps them; none is no entry"
  })
)
export type NoticesKept = typeof NoticesKept.Type
export declare namespace NoticesKept {
  /**
   * The encoded form accepted by the `NoticesKept` schema.
   *
   * @category models
   */
  export type Encoded = ReadonlyArray<Notice.Encoded> | null
}

const asText = S.fromJsonString(NoticesKept)
const readArray = S.decodeUnknownOption(S.fromJsonString(S.Array(S.Unknown)))
const readNotices = S.decodeUnknownOption(S.Array(Notice))
const encodeText = S.encodeOption(asText)

/**
 * The notices as the text this browser keeps.
 *
 * @category formatting
 */
export const noticesText = (stored: NoticesKept): O.Option<string> => encodeText(stored)

/**
 * The notices from that text: none where there is none or it cannot be read.
 *
 * @category converting
 */
export const noticesFromText = (text: O.Option<string>): NoticesKept =>
  O.flatMap(text, (value) =>
    O.flatMap(readArray(value), (entries) => {
      const kept = A.filter(entries, hasNoticeTime)
      return A.isReadonlyArrayEmpty(kept) && A.isReadonlyArrayNonEmpty(entries) ? O.none() : readNotices(kept)
    })
  )
