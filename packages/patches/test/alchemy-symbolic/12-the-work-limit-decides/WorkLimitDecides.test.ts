/**
 * The test of `alchemy-symbolic/12-the-work-limit-decides.patch`. Without the patch the solver is stopped after 60
 * seconds, at about half of the work it may do: a heavy question is then decided on a quick machine and left undecided
 * on a slow one. A question that shows it costs over a minute of solving, so this reads the two limits the prover
 * gives the solver, and not such a question's answer.
 *
 * @packageDocumentation
 */

import { createRequire } from "node:module"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"

import * as Prove from "@alchemy.run/domain/Prove"
import { vi } from "vitest"

import { Tally } from "./Tally.aggregate.ts"

/** What this test uses of a started `z3-solver`: the call that gives it one of its settings. */
interface StartedZ3 {
  readonly Z3: { readonly set_param_value: (...setting: ReadonlyArray<unknown>) => void }
}

layer(NodeServices.layer)("the solver's limits on one question", (it) => {
  it.effect(
    "leave a heavy question time to use its whole work limit",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Prove.ProveError, FileSystem.FileSystem | Path.Path> {
      const here = createRequire(import.meta.url)
      // The solver the library loads, found from the library's own folder: it is no dependency of this package.
      const z3 = createRequire(here.resolve("@alchemy.run/symbolic/package.json"))("z3-solver")
      const started = yield* Effect.promise<StartedZ3>(() => z3.init())
      const set = vi.spyOn(started.Z3, "set_param_value")
      vi.spyOn(z3, "init").mockResolvedValue(started)

      const report = yield* Prove.report(Tally, { source: new URL("./Tally.aggregate.ts", import.meta.url) })

      expect(Prove.render(report)).toContain("✓ ATallyIsNeverNegative")
      expect(set.mock.calls).toEqual([
        [expect.anything(), "rlimit", "40000000"],
        [expect.anything(), "timeout", "900000"]
      ])
    }),
    120_000
  )
})
