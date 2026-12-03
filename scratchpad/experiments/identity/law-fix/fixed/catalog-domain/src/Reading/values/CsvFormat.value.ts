/**
 * How a CSV was read: its separator and its encoding.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { CsvDelimiter, CsvEncodingName } from "@beep/csv/CsvOptions"

import { $I } from "../../internal/identity.ts"

const CatalogCsvEncoding = CsvEncodingName.pick(["utf-8", "windows-1252"])

/** How a CSV was read. */
export class CsvFormat extends S.Opaque<CsvFormat, { readonly brand: unique symbol }>()(
  S.TaggedStruct("csv", {
    delimiter: CsvDelimiter.annotateKey({ description: "The separator found in the file." }),
    encoding: CatalogCsvEncoding.annotateKey({
      description: "windows-1252 only when the bytes are not valid UTF-8; a Note then asks the person to check accents."
    })
  }).pipe($I.annotate("CsvFormat", { description: "How a CSV was read: its separator and its text encoding." }))
) {}
/** `CsvFormat` on the wire. */
export declare namespace CsvFormat {
  export interface Encoded {
    readonly _tag: "csv"
    readonly delimiter: CsvDelimiter.Encoded
    readonly encoding: (typeof CatalogCsvEncoding.literals)[number]
  }
}
