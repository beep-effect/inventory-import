/**
 * The data grid's callbacks (an upload, a delete, a new row, a copy, a paste) start inside the event that asked for
 * them. The rule that would hurt if wrong: a clipboard call made a turn later is outside the person's gesture, and a
 * browser that asks for one refuses the copy. Running `settle` starts the callback immediately and handles its failure.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Result from "effect/Result"

import { vi } from "vitest"

import { throwInTest } from "@beep/test-throw"

import { settle } from "@inventory/ui/components/data-grid/data-grid-utils"

it.effect(
  "calls the callback at once, before the code after it runs",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const callback = vi.fn(() => Effect.succeed(1))
    const settled = yield* Effect.forkChild(Effect.result(settle(callback, "refused")), { startImmediately: true })
    expect(callback).toHaveBeenCalledTimes(1)
    const outcome = yield* Fiber.join(settled)
    expect(outcome).toEqual(Result.succeed(1))
  })
)

it.effect(
  "says a callback that throws at once with the grid's sentence, and one whose Effect fails with its own words",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const thrown = yield* Effect.result(settle((): number => throwInTest(new TypeError("no clipboard")), "refused"))
    const failed = yield* Effect.result(settle(() => Effect.fail("no clipboard"), "refused"))
    expect(thrown).toEqual(Result.fail("refused"))
    expect(failed).toEqual(Result.fail("no clipboard"))
  })
)
