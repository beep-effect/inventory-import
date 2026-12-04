/**
 * The import reader's messages for the vendor line and box being edited.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import type { WordsShape } from "@beep/locale/Words"

import { rowReasons } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { Read, readVendors } from "@inventory/catalog-domain/Review/CellReading.rules"

import { vendorsCell } from "./CellDrafts.rules.ts"
import { VendorDraft } from "./values/VendorDraft.value.ts"

/** A line that reads: what stands before a line and beside a box, so the reader's sentence is about that box. */
const readingLine: VendorDraft.Encoded = VendorDraft.make({ name: "Reading", cost: "1" })

/** One line of the popover and its place among the lines, from 0. */
interface Placed {
  readonly at: number
  readonly line: VendorDraft.Encoded
}

/**
 * Explain validation failures for each vendor field in the reader’s language.
 *
 * @category formatting
 */
export const vendorSentences = (words: WordsShape) => {
  /** The reader's sentence for the cell these lines write, or none when it reads. */
  const sentenceOf = (lines: ReadonlyArray<VendorDraft.Encoded>): O.Option<string> =>
    Read.$match({ Ok: () => O.none<string>(), Bad: ({ reason }) => O.some(words.say(reason, rowReasons)) })(
      readVendors(vendorsCell(lines))
    )

  /** The reader's sentence for one line, set in its place after lines that read. */
  const placedSentence = ({ at, line }: Placed): O.Option<string> =>
    sentenceOf(A.makeBy(at + 1, (index) => (index === at ? line : readingLine)))

  /** What the reader says of a line's name: "Vendor 2 has no name.", or nothing. */
  const nameSentence = ({ at, line }: Placed): O.Option<string> =>
    placedSentence({ at, line: { ...readingLine, name: line.name } })

  /**
   * What the reader says of a line's cost or lead time, read with the line's own name. A line with no name is said
   * once, on its name: a sentence the box would share with the name is the name's.
   */
  const boxSentence =
    (key: "cost" | "lead") =>
    ({ at, line }: Placed): O.Option<string> =>
      O.filter(
        placedSentence({ at, line: { ...readingLine, name: line.name, [key]: line[key] } }),
        (sentence) => !O.contains(nameSentence({ at, line }), sentence)
      )

  const countSentence = (lines: ReadonlyArray<VendorDraft.Encoded>) => sentenceOf(A.map(lines, () => readingLine))

  return { nameSentence, boxSentence, countSentence }
}
