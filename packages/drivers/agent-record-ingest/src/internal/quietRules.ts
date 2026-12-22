/**
 * Each active sender and harness has one clock across token rotations.
 *
 * @see {@link quietOnes} for the calculation across token rotations
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import type { Arrival, QuietInput } from "./quietSchema.ts"
import { QuietNotice } from "./quietSchema.ts"

const silence = Duration.hours(48)

const identity = (one: Pick<Arrival, "person" | "machine" | "harness">) => `${one.person}/${one.machine}/${one.harness}`

/**
 * A receipt resets the clock only if a grant covers its person, machine, and harness and the receipt was received
 * at or after the clock's current start time.
 *
 * @see {@link QuietInput} for the grants, arrivals and time of the check
 * @see {@link QuietNotice} for the result for one silent harness
 * @category getters
 */
export const quietOnes = ({ grants, receipts, now }: QuietInput): Array<QuietNotice> => {
  const enrolled = A.reduce(grants, HashMap.empty<string, QuietNotice>(), (clocks, grant) => {
    const {
      enrollment: { person, machine },
      issuedAt,
      harnesses
    } = grant
    return A.reduce(harnesses, clocks, (clocks, harness) => {
      const key = identity({ person, machine, harness })
      const previous = HashMap.get(clocks, key)
      return O.isNone(previous) || DateTime.isLessThan(issuedAt, previous.value.since)
        ? HashMap.set(clocks, key, QuietNotice.make({ person, machine, harness, since: issuedAt, hasReceipt: false }))
        : clocks
    })
  })
  const clocks = A.reduce(receipts, enrolled, (clocks, receipt) => {
    const key = identity(receipt)
    const previous = HashMap.get(clocks, key)
    return O.isSome(previous) && DateTime.isGreaterThanOrEqualTo(receipt.receivedAt, previous.value.since)
      ? HashMap.set(
          clocks,
          key,
          QuietNotice.make(Struct.assign(previous.value, { since: receipt.receivedAt, hasReceipt: true }))
        )
      : clocks
  })
  const cutoff = DateTime.subtractDuration(now, silence)
  return clocks.pipe(
    HashMap.values,
    A.filter((clock) => DateTime.isLessThanOrEqualTo(clock.since, cutoff))
  )
}
