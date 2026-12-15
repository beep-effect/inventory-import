/**
 * `Walker` holds static traversal operations only: constructing it yields an empty instance.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"

import { Walker } from "@beep/walker/Walker"

it("the runtime constructor creates an empty Walker instance with static traversal operations", () => {
  const instance: unknown = Reflect.construct(Walker, [])
  assertTrue(instance instanceof Walker)
  assert.deepStrictEqual(instance instanceof Walker ? Reflect.ownKeys(instance) : ["not a Walker"], [])
  assert.strictEqual(typeof Walker.ascend, "function")
  assert.strictEqual(typeof Walker.findRoot, "function")
})
