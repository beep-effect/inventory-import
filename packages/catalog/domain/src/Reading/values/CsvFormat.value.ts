/**
 * How a CSV was read: its separator and its encoding.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

/** How a CSV was read. */
export class CsvFormat extends S.Opaque<CsvFormat, { readonly brand: unique symbol }>()(
  S.TaggedStruct("csv", {
    delimiter: S.Literals([",", ";", "\t", "|"]).annotateKey({ description: "The separator found in the file." }),
    encoding: S.Literals(["utf-8", "windows-1252"]).annotateKey({
      description: "windows-1252 only when the bytes are not valid UTF-8; a Note then asks the person to check accents."
    })
  }).annotate({ description: "How a CSV was read: its separator and its text encoding." })
) {}
/** `CsvFormat` on the wire. */
export declare namespace CsvFormat {
  export interface Encoded {
    readonly _tag: "csv"
    readonly delimiter: "," | ";" | "\t" | "|"
    readonly encoding: "utf-8" | "windows-1252"
  }
}
