/**
 * Exercise the same paired verdicts the Chromium command prints, without needing a browser on unit runners.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import { compareControls } from "../src/commands/Journey/UiVerification.rules.ts"

const seen = (value: string) => Effect.succeed({ value, detail: "" })

for (const [fault, observed] of [
  ["clean", "unnamed button"],
  ["label", "Next item"],
  ["skip", "button#next"],
  ["marker", "success calls=0"],
  ["marker", "success calls=2"]
] as const) {
  it.effect(
    `fails a required ${fault} observation of ${observed} and still runs every later check`,
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const result = yield* compareControls((trial) =>
        seen(trial.fault === fault && (fault !== "clean" || trial.name === "Name") ? observed : trial.expected)
      )
      expect(result.required).toBe(false)
      expect(result.rows).toHaveLength(12)
      expect(result.rows[11]).toMatchObject({ name: "Geometry", fault: "restored", verdict: "PASS" })
    })
  )
}

for (const reason of ["fixture failed to mount", "missing bridge"]) {
  it.effect(
    `reports ${reason} as missing required evidence`,
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const result = yield* compareControls((trial) =>
        trial.name === "Name" ? Effect.fail(reason) : seen(trial.expected)
      )
      expect(result.required).toBe(false)
      expect(result.rows[0]).toMatchObject({ verdict: "MISSING", observed: reason })
    })
  )
}

it.effect(
  "rejects an unrelated refusal and a policy refusal that still called the callback",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    for (const value of [
      "refused: target missing calls=0",
      'refused: The person said no to "Takes back this import: removes the items it created and puts back the ones it changed". calls=1'
    ]) {
      const result = yield* compareControls((trial) =>
        seen(trial.name === "Refusal" && trial.fault === "clean" ? value : trial.expected)
      )
      expect(result.required).toBe(false)
    }
  })
)

it.effect(
  "keeps geometry misses and unavailable measurements visible and advisory",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const result = yield* compareControls((trial) =>
      trial.name !== "Geometry"
        ? seen(trial.expected)
        : trial.fault === "clip"
          ? Effect.fail("no bounds")
          : seen("center miss")
    )
    expect(result.required).toBe(true)
    expect(result.advisory).toBe(false)
    expect(A.map(A.takeRight(result.rows, 3), (row) => row.verdict)).toEqual(["FAIL", "MISSING", "FAIL"])
  })
)
