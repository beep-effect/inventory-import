/**
 * The widths' schemas generate only valid values (schema-first SF-7), and the width pipeline's arithmetic holds for
 * every host, every count of runs and lanes and every ceiling: a ceiling only lowers a width; the sharing comes before
 * the ceiling, so a run gets the lower of its ceiling and its part; a width the caller named passes both untouched;
 * `check laws` alone in two lanes is as wide as it was when it counted itself twice; and lanes split a run's part.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFalse } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import {
  CeilingText,
  Ceilings,
  CheckWidths,
  HostBudgetFile,
  HostReadings,
  HostRun,
  Width,
  WidthText,
  ceilingWidths,
  checkWidths,
  runWidths,
  sharedWidths
} from "../src/commands/Check/HostBudget.schema.ts"
import { testHost } from "./support/tree.ts"

/** A small count: a width, a count of runs or lanes, or a ceiling. */
const Small = S.Int.check(S.isBetween({ minimum: 1, maximum: 24 }))

/** A host whose budget file gives `turbo` by `vitest`, with the ceilings given. */
const hostWith = (input: {
  readonly turbo: number
  readonly vitest: number
  readonly turboCeiling: O.Option<number>
  readonly vitestCeiling: O.Option<number>
}) =>
  HostReadings.make(
    Struct.assign(testHost, {
      cpus: 48,
      file: O.some(
        HostBudgetFile.make({
          schema: "fleet-host-budget/v1",
          budget: { turbo_concurrency: input.turbo, vitest_max_workers: input.vitest }
        })
      ),
      turboCeiling: O.map(input.turboCeiling, (count) => `${count}`),
      vitestCeiling: O.map(input.vitestCeiling, (count) => `${count}`)
    })
  )

/** A width's count: every width here is one. */
const count = (width: Width) => Number(Width.widthText(width))

const runOf = (runs: number) => HostRun.make({ runs, file: O.none() })

describe("the widths' schemas", () => {
  it("generate only valid values", () => {
    new TestSchema.Asserts(CeilingText).arbitrary().verifyGeneration()
    new TestSchema.Asserts(Ceilings).arbitrary().verifyGeneration()
    new TestSchema.Asserts(HostRun).arbitrary().verifyGeneration()
    new TestSchema.Asserts(WidthText).arbitrary().verifyGeneration()
    new TestSchema.Asserts(Width).arbitrary().verifyGeneration()
    new TestSchema.Asserts(HostReadings).arbitrary().verifyGeneration()
    new TestSchema.Asserts(CheckWidths).arbitrary().verifyGeneration()
  })

  it.effect("Ceilings encodes and decodes back to itself", () =>
    new TestSchema.Asserts(Ceilings).verifyRoundTripEffect()
  )
  it.effect("HostRun encodes and decodes back to itself", () => new TestSchema.Asserts(HostRun).verifyRoundTripEffect())
  it.effect("Width encodes and decodes back to itself", () => new TestSchema.Asserts(Width).verifyRoundTripEffect())

  it("preserves percentage spellings in environment widths and rejects nonpositive or nonfinite shares", () => {
    const encode = S.encodeOption(Width)
    const decode = S.decodeOption(Width)
    for (const text of ["50.5%", "0.5%", ".75%", "5e1%", "100.00%"]) {
      const width = Width.cases.Environment.make({ variable: "TURBO_CONCURRENCY", text })
      expect(O.flatMap(encode(width), decode)).toEqual(O.some(width))
    }
    for (const text of ["0%", "0.0%", "-1%", "NaN%", "Infinity%", "1e999%", "1e-999%"]) {
      assertFalse(S.is(WidthText)(text), text)
    }
  })

  it.effect("a shared width written before lanes came reads as one lane", () =>
    new TestSchema.Asserts(S.fromJsonString(Width))
      .decoding()
      .succeedEffect('{"_tag":"Shared","count":2,"runs":4}', Width.cases.Shared.make({ count: 2, runs: 4, lanes: 1 }))
  )
})

describe("the width pipeline", () => {
  it.prop(
    "a ceiling only lowers: each width is at most its ceiling and at most what it was without one",
    [
      Arbitrary.schema(Small),
      Arbitrary.schema(Small),
      Arbitrary.schema(Small),
      Arbitrary.schema(Small),
      Arbitrary.schema(Small),
      Arbitrary.schema(Small)
    ],
    ([turbo, vitest, turboCeiling, vitestCeiling, runs, lanes]) => {
      const capped = hostWith({
        turbo,
        vitest,
        turboCeiling: O.some(turboCeiling),
        vitestCeiling: O.some(vitestCeiling)
      })
      const free = hostWith({ turbo, vitest, turboCeiling: O.none(), vitestCeiling: O.none() })
      const args = ["run", "check"]
      const withCeiling = runWidths({ args, host: capped, run: runOf(runs), lanes })
      const without = runWidths({ args, host: free, run: runOf(runs), lanes })
      expect(count(withCeiling.turbo)).toBe(Math.min(turboCeiling, count(without.turbo)))
      expect(count(withCeiling.vitest)).toBe(Math.min(vitestCeiling, count(without.vitest)))
      // A ceiling higher than the width changes nothing at all, not even where the width came from.
      const high = hostWith({ turbo, vitest, turboCeiling: O.some(99), vitestCeiling: O.some(99) })
      expect(runWidths({ args, host: high, run: runOf(runs), lanes })).toEqual(without)
    }
  )

  it.prop(
    "the sharing comes before the ceiling: a run gets the lower of its ceiling and its part",
    [Arbitrary.schema(Small), Arbitrary.schema(Small), Arbitrary.schema(Small), Arbitrary.schema(Small)],
    ([turbo, vitest, turboCeiling, runs]) => {
      const host = hostWith({ turbo, vitest, turboCeiling: O.some(turboCeiling), vitestCeiling: O.none() })
      const alone = checkWidths({ args: ["run", "check"], host })
      const part = sharedWidths({ widths: alone, runs })
      const piped = runWidths({ args: ["run", "check"], host, run: runOf(runs), lanes: 1 })
      expect(piped).toEqual(ceilingWidths({ widths: part, host }))
      expect(count(piped.turbo)).toBe(Math.min(turboCeiling, count(part.turbo)))
    }
  )

  it.prop(
    "a width the caller named passes the sharing and both ceilings untouched",
    [Arbitrary.schema(Small), Arbitrary.schema(Small), Arbitrary.schema(Small), Arbitrary.schema(Small)],
    ([given, ceiling, runs, lanes]) => {
      const host = HostReadings.make(
        Struct.assign(
          hostWith({ turbo: 4, vitest: 4, turboCeiling: O.some(ceiling), vitestCeiling: O.some(ceiling) }),
          {
            vitestVariable: O.some("1")
          }
        )
      )
      const args = ["run", "check", `--concurrency=${given}`]
      expect(runWidths({ args, host, run: runOf(runs), lanes })).toEqual(checkWidths({ args, host }))
    }
  )

  it.prop(
    "check laws alone in two lanes is as wide as it was when each lane counted itself as a run",
    [Arbitrary.schema(Small), Arbitrary.schema(Small)],
    ([turbo, vitest]) => {
      const widths = checkWidths({
        args: ["run", "check"],
        host: hostWith({ turbo, vitest, turboCeiling: O.none(), vitestCeiling: O.none() })
      })
      const lanes = sharedWidths({ widths, runs: 1, lanes: 2 })
      const before = sharedWidths({ widths, runs: 2 })
      expect([count(lanes.turbo), count(lanes.vitest)]).toEqual([count(before.turbo), count(before.vitest)])
    }
  )

  it.prop(
    "lanes split a run's part: runs and lanes multiply, and a run alone in one lane is as it was",
    [Arbitrary.schema(Small), Arbitrary.schema(Small), Arbitrary.schema(Small), Arbitrary.schema(Small)],
    ([turbo, vitest, runs, lanes]) => {
      const widths = checkWidths({
        args: ["run", "check"],
        host: hostWith({ turbo, vitest, turboCeiling: O.none(), vitestCeiling: O.none() })
      })
      const split = sharedWidths({ widths, runs, lanes })
      const product = sharedWidths({ widths, runs: runs * lanes })
      expect([count(split.turbo), count(split.vitest)]).toEqual([count(product.turbo), count(product.vitest)])
      expect(count(split.turbo) * count(split.vitest)).toBeLessThanOrEqual(Math.max(2, turbo * vitest))
      expect(sharedWidths({ widths, runs: 1, lanes: 1 })).toEqual(widths)
    }
  )
})
