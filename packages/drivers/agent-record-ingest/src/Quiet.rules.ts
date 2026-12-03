/**
 * Each active sender and harness has one clock across token rotations.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"

import type { Arrival, QuietInput } from "./Quiet.schema.ts"
import { QuietNotice } from "./Quiet.schema.ts"

const identity = (one: Pick<Arrival, "person" | "machine" | "harness">) => `${one.person}/${one.machine}/${one.harness}`

/** Every receipt resets the clock regardless of its coverage. */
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
  const cutoff = DateTime.subtract(now, { hours: 48 })
  return A.filter(HashMap.values(clocks), (clock) => DateTime.isLessThanOrEqualTo(clock.since, cutoff))
}
