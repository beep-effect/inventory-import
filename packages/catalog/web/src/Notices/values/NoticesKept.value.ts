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
import { Notice } from "./Notice.value.ts"

const OldEntries = S.Unknown.pipe(
  S.Array,
  S.fromJsonString,
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

/**
 * One tab's notices as this browser keeps them; none is no entry
 *
 * @see {@link NoticesKept.Encoded} for the list of notices or `null` for no saved entry
 * @category models
 */
export const NoticesKept = Notice.pipe(
  S.Array,
  S.OptionFromNullOr,
  $I.annotate("NoticesKept", {
    description: "One tab's notices as this browser keeps them; none is no entry"
  }),
  withStatics((schema) => ({
    FromJson: S.fromJsonString(schema).pipe(
      withStatics((wire) => ({
        encodeOption: S.encodeOption(wire),
        /** Read stored notices, retaining readable entries from older releases. */
        readStored: (text: O.Option<string>): O.Option<ReadonlyArray<Notice>> =>
          O.flatMap(text, (value) =>
            O.flatMap(OldEntries.decodeUnknownOption(value), (entries) => {
              const kept = A.filter(entries, Notice.hasEncodedTime)
              return A.isReadonlyArrayEmpty(kept) && A.isReadonlyArrayNonEmpty(entries)
                ? O.none()
                : Notice.Collection.decodeUnknownOption(kept)
            })
          )
      }))
    )
  }))
)
export type NoticesKept = typeof NoticesKept.Type
export declare namespace NoticesKept {
  /**
   * The encoded form accepted by the `NoticesKept` schema.
   *
   * @see {@link NoticesKept} for the schema that checks the list of notices or `null` for no saved entry
   * @category models
   */
  export type Encoded = ReadonlyArray<Notice.Encoded> | null
}
