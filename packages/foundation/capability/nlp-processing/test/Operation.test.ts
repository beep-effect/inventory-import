/**
 * The operation laws: composition is a lawful Kleisli category under the declared observation, every combinator
 * suspends its components, and only a pure arrow commutes with every other.
 *
 * @packageDocumentation
 */

import { describe, expectTypeOf, it } from "@effect/vitest"
import { assertFalse, assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"

import type { Operation, Pure } from "@beep/nlp-processing/Operation"
import { commute, compose, map, product, pure, traverse } from "@beep/nlp-processing/Operation"
import { throwInTest } from "@beep/test-throw"

import {
  DistinctPair,
  failWith,
  interpret,
  lawTerm,
  OperationDescriptor,
  OperationFailure,
  SmallInput,
  succeedWith
} from "./support/OperationDescriptor.ts"
import { appendEvent, ExitShape, observe, Trace } from "./support/OperationObservation.ts"
import { fcRuns } from "./support/fcRuns.ts"

type LawOperation = Operation<number, number, OperationFailure, Trace>

const descriptors = Arbitrary.schema(OperationDescriptor)

const inputs = Arbitrary.schema(SmallInput)

const id = pure({ name: lawTerm, f: identity<number> })

const succeeding = (step: { readonly event: number; readonly scale: number }): LawOperation =>
  interpret(OperationDescriptor.make({ event: step.event, outcome: succeedWith({ scale: step.scale, shift: 0 }) }))

const failing = (event: number): LawOperation =>
  interpret(OperationDescriptor.make({ event, outcome: failWith(event) }))

const throwing: LawOperation = {
  name: lawTerm,
  run: () => throwInTest(new Error("run threw when called"))
}

const swap = <L, R>([left, right]: readonly [L, R]): readonly [R, L] => [right, left]

const reorderedCompose = ([self, that]: readonly [LawOperation, LawOperation]): LawOperation => ({
  name: lawTerm,
  run: (input) => Effect.flatMap(that.run(input), () => self.run(input))
})

const effectDroppingCompose = ([self, that]: readonly [LawOperation, LawOperation]): LawOperation => ({
  name: lawTerm,
  run: (input) =>
    Effect.flatMap(Ref.make<ReadonlyArray<number>>([]), (discarded) =>
      Effect.flatMap(Effect.provideService(self.run(input), Trace, Trace.of({ events: discarded })), that.run)
    )
})

describe("Operation", () => {
  it.effect.prop(
    "L5-1 Kleisli identity and associativity under the declared observation",
    [descriptors, descriptors, descriptors, inputs],
    ([f, g, h, x]) =>
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const opF = interpret(f)
        const opG = interpret(g)
        const opH = interpret(h)
        const plain = yield* observe({ operation: opF, input: x })
        const leftUnit = yield* observe({ operation: compose(id, opF, lawTerm), input: x })
        const rightUnit = yield* observe({ operation: compose(opF, id, lawTerm), input: x })
        const leftNested = yield* observe({ operation: compose(compose(opF, opG, lawTerm), opH, lawTerm), input: x })
        const rightNested = yield* observe({ operation: compose(opF, compose(opG, opH, lawTerm), lawTerm), input: x })
        assertTrue(Eq.equals(leftUnit, plain))
        assertTrue(Eq.equals(rightUnit, plain))
        assertTrue(Eq.equals(leftNested, rightNested))
      })(),
    { arbitrary: fcRuns(100) }
  )

  it.effect.prop(
    "L5-1 the observation sees a reordering and a dropped effect",
    [Arbitrary.schema(DistinctPair), inputs],
    ([[left, right], x]) =>
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const opF = succeeding({ event: left.event, scale: 2 })
        const opG = succeeding({ event: right.event, scale: 3 })
        const lawful = yield* observe({ operation: compose(opF, opG, lawTerm), input: x })
        const reordered = yield* observe({ operation: reorderedCompose([opF, opG]), input: x })
        const dropped = yield* observe({ operation: effectDroppingCompose([opF, opG]), input: x })
        deepStrictEqual(lawful.trace, [left.event, right.event])
        assertFalse(Eq.equals(lawful, reordered))
        assertFalse(Eq.equals(lawful, dropped))
      })(),
    { arbitrary: fcRuns(50) }
  )

  it.effect(
    "L5-1 combinators suspend a component whose run throws when called",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const composite = compose(throwing, succeeding({ event: 1, scale: 1 }), lawTerm)
      const observed = yield* observe({ operation: composite, input: 4 })
      deepStrictEqual(observed, { exit: ExitShape.Died(), trace: [] })
    })
  )

  it.effect.prop(
    "L5-2 Pure commutes with every operation and a throwing sync is not central",
    [inputs, inputs, descriptors, inputs],
    ([a, b, q, x]) =>
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const p = pure({ name: lawTerm, f: (value: number) => a * value + b })
        const opQ = interpret(q)
        const ordered = yield* observe({ operation: product(p, opQ, lawTerm), input: x })
        const commuted = yield* observe({ operation: commute(p, opQ, lawTerm), input: x })
        const swapped = yield* observe({ operation: map(product(opQ, p, lawTerm), swap), input: x })
        assertTrue(Eq.equals(ordered, commuted))
        assertTrue(Eq.equals(ordered, swapped))
      })(),
    { arbitrary: fcRuns(100) }
  )

  it.effect(
    "L5-2 a throwing sync observes differently in the two orders",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const s: LawOperation = {
        name: lawTerm,
        run: () => Effect.sync(() => throwInTest(new Error("sync threw")))
      }
      const q = succeeding({ event: 7, scale: 1 })
      const sFirst = yield* observe({ operation: product(s, q, lawTerm), input: 1 })
      const qFirst = yield* observe({ operation: map(product(q, s, lawTerm), swap), input: 1 })
      const qFails = yield* observe({ operation: map(product(failing(7), s, lawTerm), swap), input: 1 })
      deepStrictEqual(sFirst, { exit: ExitShape.Died(), trace: [] })
      deepStrictEqual(qFirst, { exit: ExitShape.Died(), trace: [7] })
      deepStrictEqual(qFails, {
        exit: ExitShape.Failed({ error: O.some(OperationFailure.make({ code: 7 })) }),
        trace: [7]
      })
      expectTypeOf(s).not.toExtend<Pure<number, number>>()
      expectTypeOf(id).toExtend<Pure<number, number>>()
    })
  )

  it.effect(
    "L5-2 a trace-writing sync that returns normally is not central",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const writer: LawOperation = { name: lawTerm, run: (input) => Effect.as(appendEvent(9), input) }
      const q = succeeding({ event: 7, scale: 1 })
      const writerFirst = yield* observe({ operation: product(writer, q, lawTerm), input: 1 })
      const qFirst = yield* observe({ operation: map(product(q, writer, lawTerm), swap), input: 1 })
      deepStrictEqual(writerFirst.trace, [9, 7])
      deepStrictEqual(qFirst.trace, [7, 9])
      assertFalse(Eq.equals(writerFirst, qFirst))
    })
  )

  it.effect(
    "L5-2 pure over a throwing function is observed as a defect",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const p = pure({ name: lawTerm, f: (): number => throwInTest(new Error("f threw")) })
      const observed = yield* observe({ operation: p, input: 1 })
      deepStrictEqual(observed, { exit: ExitShape.Died(), trace: [] })
    })
  )

  it.effect(
    "traverse runs the operation left to right and stops at the first failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const tracing: Operation<number, number, OperationFailure, Trace> = {
        name: lawTerm,
        run: (input) => Effect.as(appendEvent(input), input * 10)
      }
      const succeeded = yield* observe({ operation: traverse(tracing, lawTerm), input: [1, 2, 3] })
      const failed = yield* observe({
        operation: traverse(compose(tracing, failing(5), lawTerm), lawTerm),
        input: [1, 2]
      })
      deepStrictEqual(succeeded, { exit: ExitShape.Succeeded({ value: [10, 20, 30] }), trace: [1, 2, 3] })
      deepStrictEqual(failed, {
        exit: ExitShape.Failed({ error: O.some(OperationFailure.make({ code: 5 })) }),
        trace: [1, 5]
      })
    })
  )
})
