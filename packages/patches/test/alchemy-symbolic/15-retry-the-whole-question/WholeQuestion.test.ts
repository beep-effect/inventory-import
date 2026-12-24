/**
 * The split search can leave an opaque function undecided. Without the patch that ends the search.
 * Stand in for that first answer only. The second search must ask Z3 about both inputs together
 * and check that a candidate for the function agrees with its real implementation.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Match from "effect/Match"
import type * as Scope from "effect/Scope"

import * as Smt from "@alchemy.run/symbolic/Smt"
import * as Solve from "@alchemy.run/symbolic/Solve"
import * as Value from "@alchemy.run/symbolic/Value"

const { Unknown, Unsat } = Data.taggedEnum<Smt.Answer>()

it.effect(
  "tries the whole question after an undecided search and checks the real function again",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Smt.SolverError, Scope.Scope> {
    const meter = Smt.meter()
    const solver = yield* Smt.solver.pipe(Effect.provideService(Smt.Metered, meter))
    const unknown = Unknown({ reason: "the first search ran out of work" })
    const stopped: Smt.Solver = { ...solver, check: () => Effect.succeed(unknown) }
    const run = new Value.Run([])
    const matching = run.constant("matching", "Int")
    run.assume(`(= ${matching.text} 7)`)
    // A second, independent part. Ordinary questions keep their first answer.
    const covered = run.constant("covered", "Bool")
    run.assume(covered.text)
    const ordinary = yield* Solve.solve(stopped, run, false)
    expect(ordinary).toEqual(unknown)
    expect(meter.solved).toBe(0)

    const written = run.apply("String of Int", matching, "String", String, undefined, true)
    const found = yield* Solve.solve(stopped, run, `(not (= ${written.text} "7"))`)
    const inputs = Match.valueTags(found, {
      Sat: ({ model }) => [model.get(matching.text), model.get(written.text), model.get(covered.text)],
      Unknown: ({ reason }) => reason,
      Unsat: () => "no inputs"
    })
    expect(inputs).toEqual([7, "7", true])
    expect(meter.solved).toBe(1)

    // A free function could write "8" for 7. The real function rules that candidate out.
    const refused = yield* Solve.solve(stopped, run, `(not (= ${written.text} "8"))`)
    expect(refused).toEqual(Unsat())
  }),
  120_000
)
