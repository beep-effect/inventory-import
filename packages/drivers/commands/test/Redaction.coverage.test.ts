import { assert, it } from "@effect/vitest"
import * as P from "effect/Predicate"
import * as R from "effect/Record"

import { Redaction } from "@beep/commands/Redaction"

it("custom flags are case insensitive and preserve non-secret assignments", () => {
  assert.deepStrictEqual(
    Redaction.scrubArgs(["--Private=value", "--plain=value", "--PRIVATE", "second"], { flags: ["--PRIVATE"] }),
    ["--Private=***", "--plain=value", "--PRIVATE", "***"]
  )
  const instance: unknown = Reflect.construct(Redaction, [])
  assert.strictEqual(Object.getPrototypeOf(instance), Redaction.prototype)
  if (P.isObject(instance)) assert.deepStrictEqual(R.keys(instance), [])
  else assert.fail("expected an object instance")
})
