/**
 * The draft names no more of what a row may be written over than a save may carry: the bound in `DraftHolds.data.ts`
 * is the contract's own (`over` in `@inventory/catalog-contract/Import/Decision.payload`).
 */
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { SaveRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import { overBound } from "@inventory/catalog-web/Draft/DraftHolds.data"

/** True when a save naming that many decisions a row may be written over is one the contract takes. */
const carried = (count: number): boolean =>
  O.isSome(S.decodeOption(SaveRequest)({ madeOn: {}, over: { "row-1": A.replicate(null, count) }, set: {}, clear: [] }))

describe("what a row may be written over", () => {
  it("is named up to the most a save carries, and no further", () => {
    expect([carried(overBound), carried(overBound + 1)]).toEqual([true, false])
  })
})
