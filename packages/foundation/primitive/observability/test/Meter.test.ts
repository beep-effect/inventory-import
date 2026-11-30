/**
 * What the meter helpers write and read: a value under labels from the allowed subset, each set of labels its own
 * series.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Metric from "effect/Metric"

import * as Meter from "@beep/observability/Meter"

const rows = Metric.counter("test_meter_rows", { description: "Rows, for this test alone", incremental: true })
const sizes = Metric.histogram("test_meter_sizes", { description: "Sizes, for this test alone", boundaries: [10, 100] })

describe("Meter.put and Meter.read", () => {
  it.effect(
    "a counter adds under its labels, and other labels are another series",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* Meter.put(rows, { "import.row.outcome": "ready" }, 155)
      yield* rows.pipe(Meter.put({ "import.row.outcome": "ready" }, 5))
      yield* Meter.put(rows, { "import.row.outcome": "left_out" }, 2)
      const ready = yield* Meter.read(rows, { "import.row.outcome": "ready" })
      const out = yield* rows.pipe(Meter.read({ "import.row.outcome": "left_out" }))
      const none = yield* Meter.read(rows, { "import.row.outcome": "already_there" })
      expect([ready.count, out.count, none.count]).toEqual([160, 2, 0])
    })
  )

  it.effect(
    "a histogram records each value, with no label at all",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* Meter.put(sizes, {}, 5)
      yield* Meter.put(sizes, {}, 50)
      const state = yield* Meter.read(sizes, {})
      expect([state.count, state.sum]).toEqual([2, 55])
    })
  )

  it("refuses, by type, a label outside the allowed subset", () => {
    // @ts-expect-error an id is no metric label
    const labelled = Meter.put(rows, { "organization.id": "org_1" }, 1)
    expect(Effect.isEffect(labelled)).toBe(true)
  })
})
