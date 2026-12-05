/**
 * A tab's notices as this browser keeps them, worked out of `Notice`, with the text they are kept as. The one thing not
 * to break: the text a tab wrote before a release is read by the next one.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { Notice, hasNoticeTime } from "./Notice.value.ts"

/** One tab's notices as this browser keeps them; none is no entry. */
export const NoticesKept = Notice.pipe(
  S.Array,
  S.OptionFromNullOr,
  $I.annotate("NoticesKept", {
    description: "One tab's notices as this browser keeps them; none is no entry"
  }),
  withStatics((schema) => ({
    FromJson: S.fromJsonString(schema).pipe(withStatics((wire) => ({ encodeOption: S.encodeOption(wire) })))
  }))
)
/** The decoded value of `NoticesKept`. */
export type NoticesKept = typeof NoticesKept.Type
export declare namespace NoticesKept {
  export type Encoded = ReadonlyArray<Notice.Encoded> | null
}

const OldEntries = S.Unknown.pipe(
  S.Array,
  S.fromJsonString,
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

/** The notices from that text: none where there is none or it cannot be read. */
export const noticesFromText = (text: O.Option<string>): NoticesKept =>
  O.flatMap(text, (value) =>
    O.flatMap(OldEntries.decodeUnknownOption(value), (entries) => {
      const kept = A.filter(entries, hasNoticeTime)
      return A.isReadonlyArrayEmpty(kept) && A.isReadonlyArrayNonEmpty(entries)
        ? O.none()
        : Notice.Collection.decodeUnknownOption(kept)
    })
  )
