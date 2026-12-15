import { assert, it } from "@effect/vitest"
import { assertFalse, assertInstanceOf, assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"

import { CommandFailedError, CommandFailureKind, CommandOutputError, CommandOutputKind, Run } from "@beep/commands/Run"
import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"
import { providedBy } from "@beep/layer-tests/ProvidedBy"

it("failure rendering handles missing causes, empty streams, stdout fallback and truncation", () => {
  const error = CommandFailedError.make({ kind: CommandFailureKind.Enum.Spawn, command: "tool", args: [] })
  assertFalse(error.notFound)
  assert.strictEqual(error.message, 'Command "tool" failed')
  assert.strictEqual(
    CommandFailedError.timedOut(ChildProcess.make("tool")).message,
    'Command "tool" failed (timed out)'
  )
  const nonZeroFields = {
    kind: CommandFailureKind.Enum.NonZero,
    command: "tool",
    args: ["arg"],
    exitCode: 2
  }
  const nonZero = CommandFailedError.make({ ...nonZeroFields, stderr: "  ", stdout: " detail " })
  assert.strictEqual(nonZero.message, 'Command "tool arg" failed (exit 2) :\ndetail')
  assert.strictEqual(
    CommandFailedError.make({ ...nonZeroFields, stderr: "  ", stdout: "  " }).message,
    'Command "tool arg" failed (exit 2)'
  )
  const long = CommandFailedError.make({ ...nonZeroFields, stderr: Str.repeat(2001)("x"), stdout: " detail " })
  assert.strictEqual(
    long.message,
    `Command "tool arg" failed (exit 2) :\n...[1 chars truncated from head]...\n${Str.repeat(2000)("x")}`
  )
  assert.strictEqual(
    CommandOutputError.make({ kind: CommandOutputKind.Enum.Schema, command: "tool", exitCode: 3, stderr: " " }).message,
    'Command "tool" produced JSON that did not match the expected schema (exit 3)'
  )
  assert.strictEqual(
    CommandOutputError.make({ kind: CommandOutputKind.Enum.NotJson, command: "tool", stderr: " detail " }).message,
    'Command "tool" did not produce JSON :\ndetail'
  )
  assert.strictEqual(
    CommandOutputError.make({ kind: CommandOutputKind.Enum.TooLarge, command: "tool" }).message,
    'Command "tool" produced more output than the configured limit'
  )
})

it.effect(
  "jsonLine reports repeated JSON and schema failures with exit and stream context",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, boolean> {
    const command = ChildProcess.make("protocol")
    for (const [stdout, kind] of [
      ["bad\nother bad", CommandOutputKind.Enum.NotJson],
      ["1\n2", CommandOutputKind.Enum.Schema],
      ["1\nbad\n2\nother bad", CommandOutputKind.Enum.Schema]
    ] as const) {
      const spawner = ScriptedSpawner.make(() => ({ stdout, stderr: "diagnostic", exit: 9 }))
      const error = yield* Run.jsonLine(command, S.Boolean).pipe(providedBy(spawner.layer), Effect.flip)
      assertInstanceOf(error, CommandOutputError)
      assert.strictEqual(error.kind, kind)
      assert.strictEqual(error.exitCode, 9)
      assert.strictEqual(error.stderr, "diagnostic")
      assert.strictEqual(error.stdout, stdout)
    }
  })
)

it("Run runtime namespace constructor creates an empty instance", () => {
  const instance: unknown = Reflect.construct(Run, [])
  assert.strictEqual(Object.getPrototypeOf(instance), Run.prototype)
  if (P.isObject(instance)) assert.deepStrictEqual(R.keys(instance), [])
  else assert.fail("expected an object instance")
})

it.effect(
  "stream maps platform spawn failures to the command failure contract",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, ReadonlyArray<string>> {
    const command = ChildProcess.make("missing")
    const cause = ScriptedSpawner.notFound("missing")
    const error = yield* Run.stream(command).pipe(
      Stream.runCollect,
      providedBy(ScriptedSpawner.make(() => cause).layer),
      Effect.flip
    )
    assert.strictEqual(error.kind, CommandFailureKind.Enum.Spawn)
    assert.strictEqual(error.command, "missing")
    assert.strictEqual(error.cause, cause)
    assertTrue(error.notFound)
  })
)
