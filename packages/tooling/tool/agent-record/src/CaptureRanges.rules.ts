/**
 * Readings of one growing file that begin at the same place. A capture that stopped before it wrote its ledger leaves
 * its range stored, and the next one reads the same lines again, with those added since. The one thing not to break:
 * the text is compared, never the offsets, because a redaction changes how long the kept text is.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Bytes from "effect/Bytes"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"

/**
 * Whether the longer reading begins with everything that the shorter one holds.
 *
 * @see {@link nestedPieces} for several readings at once
 * @category predicates
 */
export const startsWith = (input: { readonly longer: Uint8Array; readonly shorter: Uint8Array }): boolean =>
  input.longer.length >= input.shorter.length &&
  Bytes.Equivalence(input.longer.subarray(0, input.shorter.length), input.shorter)

/** One reading, with whoever holds it. */
interface Reading<Owner> {
  readonly owner: Owner
  readonly bytes: Uint8Array
}

/**
 * Cut readings that begin at the same place into pieces, each once and with every reading that holds it.
 *
 * **Details**
 *
 * The pieces are in the order of the text and hold bytes. When a reading does not begin with a shorter one, the two
 * tell different stories of one place and there are no pieces to give.
 *
 * @see {@link startsWith} for what two readings must satisfy
 * @category getters
 */
export const nestedPieces = <Owner>(
  readings: ReadonlyArray<Reading<Owner>>
): O.Option<ReadonlyArray<{ readonly owners: ReadonlyArray<Owner>; readonly bytes: Uint8Array }>> => {
  const ordered = A.sort(
    readings,
    Order.mapInput(Num.Order, ({ bytes }: Reading<Owner>) => bytes.length)
  )
  const nested = A.every(A.zip(ordered, A.drop(ordered, 1)), ([shorter, longer]) =>
    startsWith({ longer: longer.bytes, shorter: shorter.bytes })
  )
  if (!nested) return O.none()
  const pieces = A.map(ordered, ({ bytes }, at) => {
    const start = ordered[at - 1]?.bytes.length ?? 0
    return {
      owners: A.map(A.drop(ordered, at), ({ owner }) => owner),
      bytes: bytes.subarray(start),
      adds: bytes.length > start
    }
  })
  return O.some(A.filter(pieces, ({ adds }) => adds))
}
