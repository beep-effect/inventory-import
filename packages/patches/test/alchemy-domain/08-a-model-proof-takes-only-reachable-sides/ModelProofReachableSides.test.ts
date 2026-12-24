/**
 * The test of `alchemy-domain/08-a-model-proof-takes-only-reachable-sides.patch`. Without the patch the model's
 * search proves its rules on an interpreter that takes both sides of every test: the tally's `evolve` then "fails" on
 * the side where `Last.make` refuses a count below 0, a side no input reaches, and `Tally.ATallyIsNeverNegative` is
 * only checked.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"

import { Story } from "@alchemy.run/domain/Story"
import * as Verify from "@alchemy.run/domain/Verify"

import { Tallies, TallyApi } from "./Tally.model.ts"

layer(NodeServices.layer)("a model whose evolve builds its state with a schema's make", (it) => {
  it.effect(
    "has its rule proved: the make's refusal is a side no input reaches",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Verify.VerifyError, FileSystem.FileSystem | Path.Path> {
      const report = yield* Verify.replayed(Tallies, {
        apis: [TallyApi],
        story: Story.make(Tallies),
        source: new URL("./Tally.model.ts", import.meta.url),
        depth: 1,
        walks: { count: 0 }
      })
      const said = Verify.render(report)
      expect(report.rules, said).toContainEqual(
        expect.objectContaining({ name: "Tally.ATallyIsNeverNegative", standing: "proved" })
      )
    }),
    120_000
  )
})
