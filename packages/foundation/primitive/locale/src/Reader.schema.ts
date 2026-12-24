/**
 * Who reads: the language a person reads and the time zone their dates and times are shown in.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LocaleTag } from "./LocaleTag.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Who reads: a language and a time zone
 *
 * **Details**
 *
 * The zone is kept and sent as its IANA name, such as `America/Mexico_City`, and decoded to a named zone.
 *
 * @see {@link Reader.Encoded} for the `tag` and `zone` fields
 * @category models
 */
export class Reader extends S.Opaque<Reader, { readonly brand: unique symbol }>()(
  S.Struct({
    tag: LocaleTag.pipe(S.annotateKey({ description: "The language the person reads" })),
    zone: S.TimeZoneNamedFromString.pipe(
      S.annotateKey({ description: "The time zone the person's dates and times are shown in" })
    )
  }).pipe($I.annotate("Reader", { description: "Who reads: a language and a time zone" }))
) {}
export declare namespace Reader {
  /**
   * The reader's language tag and time-zone name.
   *
   * @see {@link Reader} for the schema that checks the `tag` and `zone` fields
   * @category models
   */
  export interface Encoded {
    readonly tag: LocaleTag.Encoded
    readonly zone: string
  }
}
