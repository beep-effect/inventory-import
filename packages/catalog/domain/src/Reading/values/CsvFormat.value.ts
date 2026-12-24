/**
 * How a CSV was read: its separator and its encoding.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { CsvDelimiter, CsvEncodingName } from "@beep/csv/CsvOptions"

import { $I } from "../../internal/identity.ts"

// literal-case: WHATWG encoding names are used by the CSV reader.
const CatalogCsvEncoding = CsvEncodingName.pick(["utf-8", "windows-1252"])

/**
 * How a CSV was read: its separator and its text encoding.
 *
 * **Details**
 *
 * `encoding` is windows-1252 only when the bytes are not valid UTF-8; a Note then asks the person to check accents.
 *
 * @see {@link CsvFormat.Encoded} for fields such as `_tag` and `delimiter`
 * @category models
 */
export class CsvFormat extends S.Opaque<CsvFormat, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Csv", {
    delimiter: CsvDelimiter.annotateKey({ description: "The separator found in the file." }),
    encoding: CatalogCsvEncoding.annotateKey({
      description: "windows-1252 only when the bytes are not valid UTF-8; a Note then asks the person to check accents."
    })
  }).pipe($I.annotate("CsvFormat", { description: "How a CSV was read: its separator and its text encoding." }))
) {}
export declare namespace CsvFormat {
  /**
   * The `CsvFormat` shape as it is encoded.
   *
   * @see {@link CsvFormat} for the schema that checks fields such as `_tag` and `delimiter`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Csv"
    readonly delimiter: CsvDelimiter.Encoded
    readonly encoding: (typeof CatalogCsvEncoding.literals)[number]
  }
}
