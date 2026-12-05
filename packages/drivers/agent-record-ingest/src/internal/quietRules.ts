/**
 * Each active sender and harness has one clock across token rotations.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"

import type { Arrival, QuietInput } from "./quietSchema.ts"
import { QuietNotice } from "./quietSchema.ts"

const silence = Duration.hours(48)

const identity = (one: Pick<Arrival, "person" | "machine" | "harness">) => `${one.person}/${one.machine}/${one.harness}`

/**
 * A receipt resets the clock only if a grant covers its person, machine, and harness and the receipt was received
 * at or after the clock's current start time.
 *
 * @category getters
 */
export const quietOnes = ({ grants, receipts, now }: QuietInput): Array<QuietNotice> => {
  let clocks = HashMap.empty<string, QuietNotice>()
  for (const {
    enrollment: { person, machine },
    issuedAt,
    harnesses
  } of grants) {
    for (const harness of harnesses) {
      const key = identity({ person, machine, harness })
      const previous = HashMap.get(clocks, key)
      if (O.isNone(previous) || DateTime.isLessThan(issuedAt, previous.value.since)) {
        clocks = HashMap.set(
          clocks,
          key,
          QuietNotice.make({ person, machine, harness, since: issuedAt, hasReceipt: false })
        )
      }
    }
  }
  for (const receipt of receipts) {
    const key = identity(receipt)
    const previous = HashMap.get(clocks, key)
    if (O.isSome(previous) && DateTime.isGreaterThanOrEqualTo(receipt.receivedAt, previous.value.since)) {
      clocks = HashMap.set(
        clocks,
        key,
        QuietNotice.make({ ...previous.value, since: receipt.receivedAt, hasReceipt: true })
      )
    }
  }
  const cutoff = DateTime.subtractDuration(now, silence)
  return A.filter(HashMap.values(clocks), (clock) => DateTime.isLessThanOrEqualTo(clock.since, cutoff))
}
