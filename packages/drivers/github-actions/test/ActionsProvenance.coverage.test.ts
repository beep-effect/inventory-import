import { assert, it } from "@effect/vitest"

import { ActionsProvenance } from "@beep/github-actions/ActionsProvenance"

it("the adapter namespace constructor has no runtime side effects", () => {
  assert.strictEqual(Object.getPrototypeOf(Reflect.construct(ActionsProvenance, [])), ActionsProvenance.prototype)
})
