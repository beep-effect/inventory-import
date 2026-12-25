/**
 * Readings of one growing file that begin at the same place. A capture that stopped before it wrote its ledger leaves
 * its range stored, and the next one reads the same lines again, with those added since. The one thing not to break:
 * no reading is left out because another one covers the same lines. When the redactor changed between the two, they
 * hold different text, and each may show what the other hides.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Bytes from "effect/Bytes"
import * as Num from "effect/Number"
import * as Order from "effect/Order"

/** One reading: the offset it ends at in the file, the text kept of it, and whoever holds it. */
interface Reading<Owner> {
  readonly owner: Owner
  readonly to: number
  readonly bytes: Uint8Array
}

/** A stretch of a story's text, with every reading that holds it. */
interface Piece<Owner> {
  readonly owners: ReadonlyArray<Owner>
  readonly bytes: Uint8Array
}

/** One text of a place in a file, from its start to the offset `to`. */
interface Story<Owner> {
  readonly to: number
  readonly pieces: ReadonlyArray<Piece<Owner>>
}

/** Whether the longer reading begins with everything that the shorter one holds. */
const startsWith = (input: { readonly longer: Uint8Array; readonly shorter: Uint8Array }): boolean =>
  input.longer.length >= input.shorter.length &&
  Bytes.Equivalence(input.longer.subarray(0, input.shorter.length), input.shorter)

/**
 * Whether one reading makes another needless: it begins with all its text and reaches further, or both are the same.
 * With one end and more text it does not, because the next range goes on from the end of each.
 */
const covers = <Owner>({ wide, narrow }: { readonly wide: Reading<Owner>; readonly narrow: Reading<Owner> }): boolean =>
  startsWith({ longer: wide.bytes, shorter: narrow.bytes }) &&
  (wide.to > narrow.to || (wide.to === narrow.to && wide.bytes.length === narrow.bytes.length))

/** Cut readings that each begin with the shorter ones where a shorter one ends. */
const piecesOf = <Owner>(nested: ReadonlyArray<Reading<Owner>>): ReadonlyArray<Piece<Owner>> => {
  const ordered = A.sort(
    nested,
    Order.mapInput(Num.Order, ({ bytes }: Reading<Owner>) => bytes.length)
  )
  const pieces = A.map(ordered, ({ bytes }, at) => {
    const start = ordered[at - 1]?.bytes.length ?? 0
    return {
      owners: A.map(A.drop(ordered, at), ({ owner }) => owner),
      bytes: bytes.subarray(start),
      adds: bytes.length > start
    }
  })
  return A.filter(pieces, ({ adds }) => adds)
}

/**
 * Tell readings that begin at the same place as the texts they hold, each cut into pieces that are read once.
 *
 * **Details**
 *
 * Readings that agree make one story, whatever order they came in. A reading that no other one covers makes a story of
 * its own, so two that disagree make two. The text they share at their start is then in both, each time with every
 * reading that holds it.
 *
 * @category getters
 */
export const storiesOf = <Owner>(readings: ReadonlyArray<Reading<Owner>>): ReadonlyArray<Story<Owner>> => {
  const longest = A.filter(
    readings,
    (narrow, at) =>
      !A.some(
        readings,
        // Of two that hold the same, the first one stays.
        (wide, index) =>
          index !== at && covers({ wide, narrow }) && (index < at || !covers({ wide: narrow, narrow: wide }))
      )
  )
  return A.map(longest, ({ to, bytes }) => ({
    to,
    pieces: piecesOf(A.filter(readings, (reading) => startsWith({ longer: bytes, shorter: reading.bytes })))
  }))
}
