/**
 * The guard's schemas generate only valid values (schema-first SF-7), a process's identity encodes and decodes back to
 * itself, and for every order the words the owner writes carry each of its fields after its own flag, the launcher's
 * two only when it names one. That the command reads those flags back into the same order is `RunGuard.test.ts`'s
 * "the guard command".
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestSchema from "effect/testing/TestSchema"

import { ProcessIdentity, ProcessSignal, ProcessState, StopSignal } from "../src/commands/Check/ProcessTable.schema.ts"
import { GuardEnd, GuardOrder, guardWordsOf } from "../src/commands/Guard/RunGuard.schema.ts"
import { SupervisorOrder, WorkStatus, workExitStatus } from "../src/commands/Guard/Supervisor.schema.ts"

/** A pid, as the kernel hands them out. */
const Pid = S.Int.check(S.isBetween({ minimum: 1, maximum: 4194304 }))

/** A start, in clock ticks after boot. */
const Start = S.Int.check(S.isBetween({ minimum: 0, maximum: 2147483647 }))

/** A grace, in whole milliseconds. */
const GraceMs = S.Int.check(S.isBetween({ minimum: 0, maximum: 600000 }))

/** The word after `flag` in `words`, as the command's flag reads it. */
const valueOf = (input: { readonly words: ReadonlyArray<string>; readonly flag: string }): O.Option<string> =>
  O.flatMap(
    A.findFirstIndex(input.words, (word) => word === input.flag),
    (at) => A.get(input.words, at + 1)
  )

describe("the guard's schemas", () => {
  it("generate only valid values", () => {
    new TestSchema.Asserts(ProcessIdentity).arbitrary().verifyGeneration()
    new TestSchema.Asserts(ProcessState).arbitrary().verifyGeneration()
    new TestSchema.Asserts(ProcessSignal).arbitrary().verifyGeneration()
    new TestSchema.Asserts(StopSignal).arbitrary().verifyGeneration()
    new TestSchema.Asserts(GuardEnd).arbitrary().verifyGeneration()
    new TestSchema.Asserts(GuardOrder).arbitrary().verifyGeneration()
  })

  it.effect("a process's identity encodes and decodes back to itself", () =>
    new TestSchema.Asserts(ProcessIdentity).verifyRoundTripEffect()
  )

  it("admits only grace periods that round trip through JSON milliseconds", () => {
    const valid = S.is(SupervisorOrder.fields.grace)
    assertFalse(valid(Duration.infinity))
    Duration.nanos(1n).pipe(valid, assertFalse)
    assertTrue(valid(Duration.zero))
    Duration.seconds(20).pipe(valid, assertTrue)
  })

  it.effect("the private supervisor launch request encodes and decodes back to itself", () =>
    new TestSchema.Asserts(S.fromJsonString(SupervisorOrder)).verifyRoundTripEffect()
  )

  it.effect(
    "reads the actual work's exit code or signal from the private pipe",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const code = yield* S.decodeEffect(WorkStatus)("23")
      const signal = yield* S.decodeEffect(WorkStatus)('"SIGINT"')
      const { Exited, Signaled } = Data.taggedEnum<ChildProcessSpawner.ExitStatus>()
      deepStrictEqual(workExitStatus(code), Exited({ code: ChildProcessSpawner.ExitCode(23) }))
      deepStrictEqual(workExitStatus(signal), Signaled({ signal: "SIGINT" }))
    })
  )
})

describe("the words of an order", () => {
  it.prop(
    "carry every field of the order, after the group's name",
    [
      Arbitrary.schema(Pid),
      Arbitrary.schema(Start),
      S.Tuple([Pid, Start]).pipe(S.Option, Arbitrary.schema),
      Arbitrary.schema(Pid),
      Arbitrary.schema(Start),
      Arbitrary.schema(StopSignal),
      Arbitrary.schema(GraceMs)
    ],
    ([ownerPid, ownerStart, launched, targetPid, targetStart, signal, graceMs]) => {
      const launcher = O.map(launched, ([pid, startTicks]) => ProcessIdentity.make({ pid, startTicks }))
      const order = GuardOrder.make({
        owner: ProcessIdentity.make({ pid: ownerPid, startTicks: ownerStart }),
        launcher,
        target: ProcessIdentity.make({ pid: targetPid, startTicks: targetStart }),
        signal,
        grace: Duration.millis(graceMs)
      })
      const words = guardWordsOf(order)
      strictEqual(words[0], "guard")
      const read = (flag: string) => valueOf({ words, flag })
      deepStrictEqual(
        [
          read("--owner-pid"),
          read("--owner-start"),
          read("--launcher-pid"),
          read("--launcher-start"),
          read("--target-pid"),
          read("--target-start"),
          read("--signal"),
          read("--grace-ms")
        ],
        [
          O.some(`${ownerPid}`),
          O.some(`${ownerStart}`),
          O.map(launched, ([pid]) => `${pid}`),
          O.map(launched, ([, start]) => `${start}`),
          O.some(`${targetPid}`),
          O.some(`${targetStart}`),
          O.some<string>(signal),
          O.some(`${graceMs}`)
        ]
      )
    }
  )
})
