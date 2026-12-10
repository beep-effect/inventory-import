/**
 * The orchestrator's wake: a sweep is sent to the T3 thread of the generation held now, with a first line naming it,
 * and to nobody when the record is empty, released or lapsed or names no thread; a send the CLI refuses is said on
 * standard error; the timer's unit files run the sweep in the clone every half hour, and a file on disk is compared
 * with them.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSome, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"
import * as TestClock from "effect/testing/TestClock"

import type { Stream } from "../src/Report.schema.ts"
import { RoleHolder, RoleRecord, RoleTip } from "../src/commands/Orchestrator/Role.schema.ts"
import type { RoleStoreShape } from "../src/commands/Orchestrator/RoleStore.service.ts"
import { RoleStore } from "../src/commands/Orchestrator/RoleStore.service.ts"
import { SweepGitHub } from "../src/commands/Orchestrator/SweepGitHub.service.ts"
import type { ThreadSendShape } from "../src/commands/Orchestrator/ThreadSend.service.ts"
import { ThreadSend } from "../src/commands/Orchestrator/ThreadSend.service.ts"
import { ThreadSendFailed } from "../src/commands/Orchestrator/Wake.errors.ts"
import { deliveryLines, deliveryOf, fileStateOf, timerFiles } from "../src/commands/Orchestrator/Wake.rules.ts"
import type { TimerFileState } from "../src/commands/Orchestrator/Wake.schema.ts"
import {
  OrchestratorDelivery,
  SweepDelivery,
  SweepTarget,
  ThreadPost,
  TimerSetting,
  TimerUnitFile
} from "../src/commands/Orchestrator/Wake.schema.ts"
import { orchestratorDeliver } from "../src/commands/Orchestrator/Wake.task.ts"
import { MergeGitHub } from "../src/commands/Pr/MergeGitHub.service.ts"
import { MainRun } from "../src/commands/Pr/PrMerge.schema.ts"
import { SessionFacts } from "../src/commands/Pr/Provenance.schema.ts"

const renewedAt = DateTime.makeUnsafe("2026-12-10T08:00:00Z")

/** A Codex holder on another machine, reached by the thread given or by none. */
const holderOn = (threadId: O.Option<string>): RoleHolder =>
  RoleHolder.make({
    session: SessionFacts.make({
      threadId,
      sessionId: O.some("codex-session-7"),
      threadTitle: O.some("Holder of the role"),
      sessionName: O.none(),
      harness: "Codex",
      entrypoint: O.none(),
      model: O.some("gpt-6.2-sol")
    }),
    machine: "beep-worker"
  })

/** Generation 4, renewed at eight, its sweep every 30 minutes, so its lease lapses at nine. */
const heldBy = ({ holder, released }: { readonly holder: RoleHolder; readonly released: boolean }): RoleRecord =>
  RoleRecord.make({
    version: 1,
    generation: 4,
    holder,
    taken: "HandedOver",
    takenAt: renewedAt,
    renewedAt,
    released,
    sweepMinutes: 30,
    predecessor: O.none(),
    register: []
  })

/** What the T3 CLI says when it cannot deliver. */
const refusal = ThreadSendFailed.make({ said: "t3 thread send exited 1: thread not found" })

const reachable = heldBy({ holder: holderOn(O.some("thread-holder")), released: false })

/** `sweep --deliver` at `at` over a record and a GitHub with no open pull request, and the posts the T3 CLI took. */
const deliveredAt = Effect.fnUntraced(function* (ask: {
  readonly record: O.Option<RoleRecord>
  readonly at: string
  readonly refuse: boolean
}): Effect.fn.Return<readonly [OrchestratorDelivery, ReadonlyArray<ThreadPost>], never, Scope.Scope> {
  yield* DateTime.makeUnsafe(ask.at).pipe(DateTime.toEpochMillis, TestClock.setTime)
  const posts = yield* Ref.make(A.empty<ThreadPost>())
  const send: ThreadSendShape["send"] = (post) =>
    ask.refuse ? Effect.fail(refusal) : Ref.update(posts, A.append(post))
  const read: RoleStoreShape["read"] = Effect.succeed(RoleTip.make({ commit: O.none(), record: ask.record }))
  const noRun = Effect.succeed(MainRun.cases.None.make({}))
  const built = yield* Layer.build(
    Layer.mergeAll(
      Layer.mock(SweepGitHub)({ openPulls: Effect.succeed([]), pullThreads: Effect.succeed([]) }),
      Layer.mock(MergeGitHub)({ mainRun: noRun, nightRun: noRun }),
      Layer.mock(RoleStore)({ read }),
      Layer.succeed(ThreadSend, ThreadSend.of({ send }))
    )
  )
  const done = yield* orchestratorDeliver().pipe(Effect.provideContext(built), Effect.orDie)
  const sent = yield* Ref.get(posts)
  return Tuple.make(done, sent)
})

/** Where the last line of a delivery goes: standard output, or standard error when it failed. */
const lastStream = (done: OrchestratorDelivery): O.Option<Stream> =>
  A.last(deliveryLines(done)).pipe(O.map((line) => line.to))

describe("orchestrator sweep --deliver", () => {
  it.effect(
    "sends the sweep to the holder's thread, its first line naming it, and writes nothing to the record",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const [done, sent] = yield* deliveredAt({
        record: O.some(reachable),
        at: "2026-12-10T08:30:00Z",
        refuse: false
      })
      expect(SweepDelivery.guards.Sent(done.delivery)).toBe(true)
      const posted: ReadonlyArray<ThreadPost.Encoded> = yield* Effect.forEach(
        sent,
        (post) => ThreadPost.encodeEffect(post),
        { concurrency: 1 }
      ).pipe(Effect.orDie)
      expect(A.map(posted, (post) => post.threadId)).toStrictEqual(["thread-holder"])
      const written: OrchestratorDelivery.Encoded = yield* OrchestratorDelivery.encodeEffect(done).pipe(Effect.orDie)
      expect(written.report.at).toBe("2026-12-10T08:30:00.000Z")
      expect(
        A.map(sent, (post) => Str.startsWith("Orchestrator sweep 2026-12-10T08:30:00.000Z\n")(post.message))
      ).toStrictEqual([true])
      expect(A.map(sent, (post) => Str.includes("Sweep at 2026-12-10T08:30:00.000Z")(post.message))).toStrictEqual([
        true
      ])
      assertSome(lastStream(done), "Out")
    }, Effect.scoped)
  )

  it.effect(
    "aims at the holder's thread and machine while its generation is held",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const expected = SweepTarget.make({ generation: 4, threadId: "thread-holder", machine: "beep-worker" })
      assertSuccess(
        deliveryOf({ current: O.some(reachable), now: DateTime.makeUnsafe("2026-12-10T08:59:59Z") }),
        expected
      )
      const written: SweepTarget.Encoded = yield* SweepTarget.encodeEffect(expected).pipe(Effect.orDie)
      expect(written.machine).toBe("beep-worker")
    })
  )

  it.effect(
    "sends nothing when the record is empty",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const [done, sent] = yield* deliveredAt({ record: O.none(), at: "2026-12-10T08:30:00Z", refuse: false })
      expect(SweepDelivery.guards.NoHolder(done.delivery)).toBe(true)
      expect(A.isReadonlyArrayEmpty(sent)).toBe(true)
      assertSome(lastStream(done), "Out")
    }, Effect.scoped)
  )

  it.effect(
    "sends nothing when the role was released",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const [done, sent] = yield* deliveredAt({
        record: O.some(heldBy({ holder: holderOn(O.some("thread-holder")), released: true })),
        at: "2026-12-10T08:30:00Z",
        refuse: false
      })
      expect(SweepDelivery.guards.Released(done.delivery)).toBe(true)
      expect(A.isReadonlyArrayEmpty(sent)).toBe(true)
      assertSome(lastStream(done), "Out")
    }, Effect.scoped)
  )

  it.effect(
    "sends nothing once the lease has lapsed, at exactly twice the sweep's interval",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const [done, sent] = yield* deliveredAt({ record: O.some(reachable), at: "2026-12-10T09:00:00Z", refuse: false })
      expect(SweepDelivery.guards.Lapsed(done.delivery)).toBe(true)
      expect(A.isReadonlyArrayEmpty(sent)).toBe(true)
      expect(
        A.some(deliveryLines(done), (line) => Str.includes("lease lapsed at 2026-12-10T09:00:00.000Z")(line.text))
      ).toBe(true)
      assertSome(lastStream(done), "Out")
    }, Effect.scoped)
  )

  it.effect(
    "says on standard error that a holder whose record names no thread was not reached",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const [done, sent] = yield* deliveredAt({
        record: O.some(heldBy({ holder: holderOn(O.none()), released: false })),
        at: "2026-12-10T08:30:00Z",
        refuse: false
      })
      expect(SweepDelivery.guards.NoThread(done.delivery)).toBe(true)
      expect(A.isReadonlyArrayEmpty(sent)).toBe(true)
      assertSome(lastStream(done), "Err")
    }, Effect.scoped)
  )

  it.effect(
    "says on standard error what the T3 CLI said when it could not deliver",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const [done] = yield* deliveredAt({ record: O.some(reachable), at: "2026-12-10T08:30:00Z", refuse: true })
      expect(SweepDelivery.guards.SendFailed(done.delivery)).toBe(true)
      expect(A.some(deliveryLines(done), (line) => Str.includes("thread not found")(line.text))).toBe(true)
      assertSome(lastStream(done), "Err")
    }, Effect.scoped)
  )
})

describe("orchestrator timer", () => {
  it("writes a service that runs the delivering sweep in the clone, and a timer every half hour", () => {
    const files = timerFiles(TimerSetting.make({ root: "/srv/inventory-import", t3Cli: O.some("/opt/t3/bin/t3") }))
    expect(A.map(files, (file) => file.name)).toStrictEqual([
      "beep-orchestrator-sweep.service",
      "beep-orchestrator-sweep.timer"
    ])
    expect(A.map(files, (file) => file.text)).toStrictEqual([
      A.join(
        [
          "[Unit]",
          "Description=Send the orchestrator sweep to the thread that holds the role",
          "",
          "[Service]",
          "Type=oneshot",
          "WorkingDirectory=/srv/inventory-import",
          'Environment="PATH=%h/.local/share/mise/shims:%h/.local/bin:/usr/local/bin:/usr/bin:/bin"',
          'Environment="T3CODE_CLI_PATH=/opt/t3/bin/t3"',
          "ExecStart=/usr/bin/env bun run beep orchestrator sweep --deliver",
          ""
        ],
        "\n"
      ),
      A.join(
        [
          "[Unit]",
          "Description=Every half hour, send the orchestrator sweep to the role's holder",
          "",
          "[Timer]",
          "OnCalendar=*:00/30",
          "Persistent=true",
          "Unit=beep-orchestrator-sweep.service",
          "",
          "[Install]",
          "WantedBy=timers.target",
          ""
        ],
        "\n"
      )
    ])
  })

  it.effect(
    "writes a setting without a T3 CLI with no key for it, and a unit file as its name and text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const bare = TimerSetting.make({ root: "/srv/clone", t3Cli: O.none() })
      const setting: TimerSetting.Encoded = yield* TimerSetting.encodeEffect(bare).pipe(Effect.orDie)
      expect(setting).toStrictEqual({ root: "/srv/clone" })
      const file = TimerUnitFile.make({ name: "beep-orchestrator-sweep.timer", text: "[Timer]\n" })
      const unit: TimerUnitFile.Encoded = yield* TimerUnitFile.encodeEffect(file).pipe(Effect.orDie)
      expect(unit).toStrictEqual({ name: "beep-orchestrator-sweep.timer", text: "[Timer]\n" })
      const refused: ThreadSendFailed.Encoded = yield* ThreadSendFailed.encodeEffect(refusal).pipe(Effect.orDie)
      expect(refused.said).toBe("t3 thread send exited 1: thread not found")
    })
  )

  it("carries no T3 CLI when none was set, and doubles a percent sign systemd would read as a specifier", () => {
    const files = timerFiles(TimerSetting.make({ root: "/srv/100%/clone", t3Cli: O.none() }))
    const service = A.map(A.take(files, 1), (file) => file.text)
    expect(A.map(service, (text) => Str.includes("T3CODE_CLI_PATH")(text))).toStrictEqual([false])
    expect(A.map(service, (text) => Str.includes("WorkingDirectory=/srv/100%%/clone\n")(text))).toStrictEqual([true])
  })

  it("says whether a unit file on disk is missing, as install writes it, or different", () => {
    const wanted = TimerUnitFile.make({ name: "beep-orchestrator-sweep.timer", text: "[Timer]\nOnCalendar=*:00/30\n" })
    const missing: TimerFileState.Encoded = fileStateOf({ wanted, found: O.none() })
    expect(missing).toBe("Missing")
    expect(fileStateOf({ wanted, found: O.some("[Timer]\nOnCalendar=*:00/30\n") })).toBe("Matches")
    expect(fileStateOf({ wanted, found: O.some("[Timer]\nOnCalendar=hourly\n") })).toBe("Differs")
  })
})
