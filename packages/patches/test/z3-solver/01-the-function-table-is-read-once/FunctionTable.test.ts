/**
 * Counts how often the solver's JavaScript reads the WebAssembly function table while it takes in a question.
 * Unpatched, an assertion reads the table again at every call that goes through it, tens of thousands of times for
 * this one, although the function is already at hand.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"

import { vi } from "vitest"
import { init } from "z3-solver"

/** The part of a WebAssembly function table the solver's JavaScript reads. This project loads no typings for it. */
interface FunctionTable {
  readonly get: (index: number) => unknown
}

/** What every function table inherits, where its `get` is found. */
const functionTable: FunctionTable = Reflect.get(
  Reflect.get(Reflect.get(globalThis, "WebAssembly"), "Table"),
  "prototype"
)

const question = `
(declare-const code String)
(assert (str.in_re code (re.+ (re.range "a" "z"))))
(assert (> (str.len code) 3))
`

it.effect(
  "reads each function out of the solver's table once, however often it is called",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const read = yield* Effect.acquireRelease(
      Effect.sync(() => vi.spyOn(functionTable, "get")),
      (spy) => Effect.sync(() => spy.mockRestore())
    )
    const { Z3 } = yield* Effect.promise(() => init())
    const context = Z3.mk_context(Z3.mk_config())
    const solver = Z3.mk_solver(context)
    Z3.solver_inc_ref(context, solver)
    Z3.solver_from_string(context, solver, question)
    expect(Z3.solver_to_string(context, solver)).toContain("str.in_re")

    const entries = A.map(read.mock.calls, ([index]) => index)
    expect(entries.length).toBeGreaterThan(0)
    expect(entries).toHaveLength(A.dedupe(entries).length)
  }),
  60_000
)
