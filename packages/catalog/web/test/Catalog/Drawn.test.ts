/**
 * What a screen draws from one read (`Catalog/Drawn.rules.ts`): the answer, the failure while nothing is asked again,
 * and, for a read its address names, the answer from before kept drawn behind a failed read but never after the server
 * said the thing is gone.
 */
import { describe, expect, it } from "@effect/vitest"
import * as Cause from "effect/Cause"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { openedOf, resultOf } from "@inventory/catalog-web/Catalog/Drawn.rules"

/** The server's word that what the address names is gone, and any other failure. */
const isGone = (error: unknown): boolean => error === "gone"

describe("one read as a screen draws it", () => {
  it("draws the answer, the failure only while nothing is asked again, and whether it is asked again", () => {
    expect([
      resultOf(AsyncResult.initial(true)),
      resultOf(AsyncResult.success(3, { waiting: true })),
      resultOf(AsyncResult.fail("down")),
      resultOf(AsyncResult.fail("down", { previousSuccess: O.some(AsyncResult.success(3)), waiting: true })),
      Cause.interrupt().pipe(AsyncResult.failure, resultOf)
    ]).toEqual([
      { data: O.none(), error: O.none(), updating: true },
      { data: O.some(3), error: O.none(), updating: true },
      { data: O.none(), error: O.some("down"), updating: false },
      { data: O.some(3), error: O.none(), updating: true },
      { data: O.none(), error: O.none(), updating: false }
    ])
  })
})

describe("one read as the screen its address opens draws it", () => {
  it("keeps the answer from before behind a failed read, and draws nothing once the thing is gone", () => {
    const before = O.some(AsyncResult.success(3))
    expect([
      openedOf({ read: AsyncResult.success(3), isGone }),
      openedOf({ read: AsyncResult.fail("down"), isGone }),
      openedOf({ read: AsyncResult.fail("down", { waiting: true }), isGone }),
      openedOf({ read: AsyncResult.fail("down", { previousSuccess: before }), isGone }),
      openedOf({ read: AsyncResult.fail("gone", { previousSuccess: before, waiting: true }), isGone })
    ]).toEqual([
      { data: O.some(3), refused: O.none(), gone: false, behind: O.none() },
      { data: O.none(), refused: O.some("down"), gone: false, behind: O.none() },
      { data: O.none(), refused: O.none(), gone: false, behind: O.none() },
      { data: O.some(3), refused: O.none(), gone: false, behind: O.some("down") },
      { data: O.none(), refused: O.some("gone"), gone: true, behind: O.none() }
    ])
  })
})
