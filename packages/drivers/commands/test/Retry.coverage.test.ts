import { assert, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as P from "effect/Predicate"
import * as R from "effect/Record"

import { Retry } from "@beep/commands/Retry"
import { CommandFailedError, CommandFailureKind } from "@beep/commands/Run"
import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"

it("extra retry patterns inspect platform causes and absent streams without retrying timeouts", () => {
  const policy = Retry.transient({ times: 4, also: ["ENOENT"] })
  assert.strictEqual(policy.times, 4)
  const missing = CommandFailedError.make({
    kind: CommandFailureKind.Enum.Spawn,
    command: "missing",
    args: [],
    cause: ScriptedSpawner.notFound("missing")
  })
  assertTrue(policy.while(missing))
  assertFalse(Retry.transient().while(missing))
  assertFalse(
    policy.while(CommandFailedError.make({ kind: CommandFailureKind.Enum.NonZero, command: "tool", args: [] }))
  )
  assertFalse(
    policy.while(
      CommandFailedError.make({ kind: CommandFailureKind.Enum.Timeout, command: "tool", args: [], stderr: "ENOENT" })
    )
  )
  assertTrue(
    policy.while(
      CommandFailedError.make({
        kind: CommandFailureKind.Enum.NonZero,
        command: "tool",
        args: [],
        stdout: "ECONNRESET"
      })
    )
  )
})

it("Retry runtime namespace constructor creates an empty instance", () => {
  const instance: unknown = Reflect.construct(Retry, [])
  assert.strictEqual(Object.getPrototypeOf(instance), Retry.prototype)
  if (P.isObject(instance)) assert.deepStrictEqual(R.keys(instance), [])
  else assert.fail("expected an object instance")
})
