/**
 * Delimiter detection, papaparse's rule as the app met it: for each candidate in order, read the sample's first ten
 * records with it and measure how consistent their widths are (the sum of width changes between consecutive records)
 * and how wide they are on average. The most consistent candidate whose average is above 1.99 wins; ties go to the
 * wider. A sample that is the whole input and ends with a line break counts one more, empty record after it, as
 * papaparse's preview does; that is why a two-record file read alone falls back to a comma.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { CsvDelimiter, CsvReadOptions } from "../CsvOptions.schema.ts"
import { MachineConfig, MachineState, end, push } from "./machine.ts"

/**
 * Characters of text the delimiter is detected from, as the app's old reader's first piece.
 *
 * @category constants
 */
export const SNIFF_WINDOW = 256 * 1024

const PREVIEW = 10
const PIECE = 4096

const widthsWith: {
  (delimiter: CsvDelimiter, limits: CsvReadOptions["limits"]): (sample: string) => ReadonlyArray<number>
  (sample: string, delimiter: CsvDelimiter, limits: CsvReadOptions["limits"]): ReadonlyArray<number>
} = dual(3, (sample: string, delimiter: CsvDelimiter, limits: CsvReadOptions["limits"]): ReadonlyArray<number> => {
  const config = MachineConfig.make({
    delimiter,
    quotes: "Lenient",
    ragged: "Keep",
    blankLines: "Keep",
    trim: "None",
    limits
  })
  const batches = A.unfold({ state: MachineState.initial, at: 0, remaining: PREVIEW }, ({ state, at, remaining }) => {
    if (remaining <= 0 || state.stopped) return O.none()
    if (at >= sample.length) {
      const widths = A.map(end(state, config).records, (record) => record.cells.length)
      const endsAtBoundary = !state.content && !state.held && Str.isNonEmpty(sample)
      return O.some([endsAtBoundary ? A.append(widths, 1) : widths, { state, at, remaining: 0 }])
    }
    const step = push(state, Str.slice(at, at + PIECE)(sample), config)
    return O.some([
      A.map(A.take(step.records, remaining), (record) => record.cells.length),
      { state: step.state, at: at + PIECE, remaining: remaining - step.records.length }
    ])
  })
  return A.take(A.flatten(batches), PREVIEW)
})

/**
 * The detected delimiter, the candidate whose sample record widths vary least among those averaging two or more cells, or none when no candidate qualifies.
 *
 * @category getters
 */
export const sniffDelimiter = (input: {
  readonly sample: string
  readonly candidates: ReadonlyArray<CsvDelimiter>
  readonly limits: CsvReadOptions["limits"]
}): O.Option<CsvDelimiter> => {
  const { sample, candidates, limits } = input
  const best = A.reduce(
    candidates,
    O.none<{ readonly delimiter: CsvDelimiter; readonly delta: number; readonly average: number }>(),
    (best, delimiter) => {
      const widths = widthsWith(sample, delimiter, limits)
      const [first, ...rest] = widths
      if (first === undefined) return best
      const { delta } = A.reduce(rest, { previous: first, delta: 0 }, ({ previous, delta }, width) => ({
        previous: width,
        delta: delta + Math.abs(width - previous)
      }))
      const average = Num.sumAll(widths) / widths.length
      if (average <= 1.99) return best
      const better = O.match(best, {
        onNone: () => true,
        onSome: (current) => delta < current.delta || (delta === current.delta && average > current.average)
      })
      return better ? O.some({ delimiter, delta, average }) : best
    }
  )
  return O.map(best, (found) => found.delimiter)
}
