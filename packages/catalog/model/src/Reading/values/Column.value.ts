/**
 * A column of a read file, named by its header row.
 *
 * @packageDocumentation
 */
import * as S from "effect/Schema"

/** A column of the table, named by the header row. Columns are positions; two may share a name. */
export const Column = S.Struct({
  index: S.Int.annotateKey({ description: "Zero-based position among the table's columns." }),
  letter: S.String.annotateKey({
    description: "The spreadsheet's own column letter (C), so a message can say where."
  }),
  header: S.String.annotateKey({ description: "The header cell's text exactly as found, spaces kept; '' if empty." }),
  label: S.String.annotateKey({
    description:
      "A name to show: the header trimmed, 'Column D' when it is empty, and 'Quantity (column E)' for the second of " +
      "two columns with the same name. Unique within the table."
  })
}).annotate({ description: "A column of the table: where it is in the file, its header as found, and a unique label." })
/** A decoded `Column`. Match columns by `label` or position, never by `header`, which may repeat or be empty. */
export type Column = typeof Column.Type
