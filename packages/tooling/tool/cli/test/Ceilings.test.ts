import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { RepoError } from "../src/Cli.errors.ts"
import { render } from "../src/Report.schema.ts"
import { ceilings, CeilingsFinding } from "../src/commands/Quality/Ceilings.check.ts"
import { inTree, json, printed } from "./support/tree.ts"

const ceilingFile = (ceiling: number) =>
  json({ project: "tsconfig.json", own: ["src/"], vendored: [], rules: ["preferEffectArray"], ceiling })

describe("quality ceilings", () => {
  it.effect(
    "adds up every package's ceiling and passes at the cap",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "apps/shop/strict-ceiling.json": ceilingFile(0),
          "packages/foundation/ui-system/ui/strict-ceiling.json": ceilingFile(0)
        },
        Effect.map(ceilings(), render(CeilingsFinding.ceilingsSentence))
      )
      expect(report.failed).toBe(false)
      expect(printed(report)).toEqual([
        "out:   apps/shop: 0",
        "out:   packages/foundation/ui-system/ui: 0",
        "out: ceilings:check  sum 0, cap 0"
      ])
    })
  )

  it.effect(
    "fails one above the cap, and says the sum",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "apps/shop/strict-ceiling.json": ceilingFile(0),
          "packages/foundation/ui-system/ui/strict-ceiling.json": ceilingFile(1)
        },
        Effect.map(ceilings(), render(CeilingsFinding.ceilingsSentence))
      )
      expect(report.failed).toBe(true)
      expect(A.last(printed(report))).toEqual(
        O.some("err: ceilings:check FAIL  the stage C ceilings add up to 1, above 0")
      )
    })
  )
})
