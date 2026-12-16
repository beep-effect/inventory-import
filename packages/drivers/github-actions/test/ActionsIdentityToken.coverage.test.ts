import { assert, it } from "@effect/vitest"

import { ActionsIdentityToken } from "@beep/github-actions/ActionsIdentityToken"

it("the adapter namespace constructor has no runtime side effects", () => {
  assert.strictEqual(Object.getPrototypeOf(Reflect.construct(ActionsIdentityToken, [])), ActionsIdentityToken.prototype)
})
