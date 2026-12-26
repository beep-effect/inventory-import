/**
 * The orchestrator's wake: a sweep is sent to the T3 thread of the generation held now, with a first line naming it,
 * and to nobody when the record is empty, released or lapsed or names no thread; a send the CLI refuses is said on
 * standard error; a lapsed lease starts one successor thread, recorded in the register before it is started, and none
 * while a successor younger than one sweep is on its way or when another session wrote the record first; a sweep that
 * says what the last one sent said is not sent while the lease outlasts the next sweep; a sweep that was sent stands
 * when it cannot be recorded, and leaves no older record behind; the timer's unit files run the sweep in the clone
 * every half hour, and a file on disk is compared with them.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Tuple from "effect/Tuple"
import * as TestClock from "effect/testing/TestClock"

import { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { Stream } from "../src/Report.schema.ts"
import { localLaunch } from "../src/commands/Orchestrator/AgentRouting.task.ts"
import { StaleTip } from "../src/commands/Orchestrator/Role.errors.ts"
import { RegisterUnit, RoleHolder, RoleRecord, RoleTip } from "../src/commands/Orchestrator/Role.schema.ts"
import type { RoleStoreShape } from "../src/commands/Orchestrator/RoleStore.service.ts"
import { RoleStore } from "../src/commands/Orchestrator/RoleStore.service.ts"
import { SuccessorAccount, SuccessorOutcome, ThreadOpening } from "../src/commands/Orchestrator/Successor.schema.ts"
import { SweepGitHub } from "../src/commands/Orchestrator/SweepGitHub.service.ts"
import type { SweptRecordShape } from "../src/commands/Orchestrator/SweptRecord.service.ts"
import { SweptRecord } from "../src/commands/Orchestrator/SweptRecord.service.ts"
import type { ThreadSendShape } from "../src/commands/Orchestrator/ThreadSend.service.ts"
import { ThreadSend } from "../src/commands/Orchestrator/ThreadSend.service.ts"
import type { ThreadStartShape } from "../src/commands/Orchestrator/ThreadStart.service.ts"
import { ThreadStart, startArguments } from "../src/commands/Orchestrator/ThreadStart.service.ts"
import { ThreadSendFailed, ThreadStartFailed } from "../src/commands/Orchestrator/Wake.errors.ts"
import {
  deliveryLines,
  deliveryOf,
  fileStateOf,
  installCommands,
  leftLines,
  timerFiles,
  timerStateLine,
  timersOf
} from "../src/commands/Orchestrator/Wake.rules.ts"
import type { TimerFileState } from "../src/commands/Orchestrator/Wake.schema.ts"
import {
  OrchestratorDelivery,
  SweepDelivery,
  SweepTarget,
  SweptEntry,
  ThreadPost,
  TimerName,
  TimerSetting,
  TimerUnitFile
} from "../src/commands/Orchestrator/Wake.schema.ts"
import { orchestratorDeliver } from "../src/commands/Orchestrator/Wake.task.ts"
import { MergeGitHub } from "../src/commands/Pr/MergeGitHub.service.ts"
import { MainRun } from "../src/commands/Pr/PrMerge.schema.ts"
import { SessionFacts } from "../src/commands/Pr/Provenance.schema.ts"
import { inTree, json } from "./support/tree.ts"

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

/** What a delivery runs against: the role's store, the send, and the start of a successor thread. */
type Fakes = {
  readonly offline?: boolean | undefined
  readonly read: RoleStoreShape["read"]
  readonly write: RoleStoreShape["write"]
  readonly send: ThreadSendShape["send"]
  readonly start: ThreadStartShape["start"]
  readonly swept?: Ref.Ref<O.Option<SweptEntry>> | undefined
  readonly unwritable?: boolean | undefined
}

/** `sweep --deliver` at `at`, on the account the timer uses, over a GitHub with no open pull request. */
const deliverAt = Effect.fnUntraced(function* (ask: {
  readonly at: string
  readonly fakes: Fakes
}): Effect.fn.Return<OrchestratorDelivery, never, Scope.Scope> {
  yield* DateTime.makeUnsafe(ask.at).pipe(DateTime.toEpochMillis, TestClock.setTime)
  const offline = Effect.fail(RepoError.make({ path: "gh", message: "HTTP 502" }))
  const noRun = ask.fakes.offline === true ? offline : Effect.succeed(MainRun.cases.None.make({}))
  const empty = ask.fakes.offline === true ? offline : Effect.succeed([])
  const swept = ask.fakes.swept ?? (yield* Ref.make(O.none<SweptEntry>()))
  const built = yield* Layer.build(
    Layer.mergeAll(
      Layer.sync(SweptRecord, () => {
        const read: SweptRecordShape["read"] = Ref.get(swept)
        const forget: SweptRecordShape["forget"] = Ref.set(swept, O.none())
        const write: SweptRecordShape["write"] = (entry) =>
          ask.fakes.unwritable === true
            ? Effect.fail(RepoError.make({ path: "swept.json", message: "swept.json: no space left on device" }))
            : Ref.set(swept, O.some(entry))
        return SweptRecord.of({ read, forget, write })
      }),
      Layer.mock(SweepGitHub)({ openPulls: empty, pullThreads: empty }),
      Layer.mock(MergeGitHub)({ mainRun: noRun, nightRun: noRun }),
      Layer.sync(RoleStore, () => {
        const read: RoleStoreShape["read"] = ask.fakes.read
        const write: RoleStoreShape["write"] = ask.fakes.write
        return RoleStore.of({ read, write })
      }),
      Layer.sync(ThreadSend, () => {
        const send: ThreadSendShape["send"] = ask.fakes.send
        const steer: ThreadSendShape["steer"] = ask.fakes.send
        const checkReady: ThreadSendShape["checkReady"] = () => Effect.void
        const find: ThreadSendShape["find"] = () => Effect.void
        return ThreadSend.of({ send, find, checkReady, steer })
      }),
      Layer.sync(ThreadStart, () => {
        const start: ThreadStartShape["start"] = ask.fakes.start
        const machine: ThreadStartShape["machine"] = Effect.succeed("dankstation")
        return ThreadStart.of({ start, machine })
      })
    )
  )
  const account = SuccessorAccount.make({
    provider: "codex_gmail",
    model: "gpt-6.3-astra",
    option: "reasoningEffort=medium"
  })
  return yield* orchestratorDeliver({ account: Effect.succeed(account) }).pipe(
    Effect.provideContext(built),
    Effect.orDie
  )
})

/** `sweep --deliver` at `at` over a record that is never written, and the posts the T3 CLI took. */
const deliveredAt = Effect.fnUntraced(function* (ask: {
  readonly record: O.Option<RoleRecord>
  readonly at: string
  readonly offline?: boolean
  readonly refuse: boolean
  readonly swept?: Ref.Ref<O.Option<SweptEntry>>
  readonly unwritable?: boolean
}): Effect.fn.Return<readonly [OrchestratorDelivery, ReadonlyArray<ThreadPost>], never, Scope.Scope> {
  const posts = yield* Ref.make(A.empty<ThreadPost>())
  const send: ThreadSendShape["send"] = (post) =>
    ask.refuse ? Effect.fail(refusal) : Ref.update(posts, A.append(post))
  const done = yield* deliverAt({
    at: ask.at,
    fakes: {
      offline: ask.offline,
      swept: ask.swept,
      unwritable: ask.unwritable,
      read: Effect.succeed(RoleTip.make({ commit: O.none(), record: ask.record })),
      write: () => Effect.void,
      send,
      start: () => Effect.succeed("thread-successor")
    }
  })
  const sent = yield* Ref.get(posts)
  return Tuple.make(done, sent)
})

/** Where the last line of a delivery goes: standard output, or standard error when it failed. */
const lastStream = (done: OrchestratorDelivery): O.Option<Stream> =>
  A.last(deliveryLines(done)).pipe(O.map((line) => line.to))

describe("orchestrator sweep --deliver", () => {
  it.effect(
    "delivers a partial report during a GitHub outage without claiming zero open pulls",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const [done, sent] = yield* deliveredAt({
        record: O.some(reachable),
        at: "2026-12-10T08:30:00Z",
        refuse: false,
        offline: true
      })
      expect(done.report.unavailable).toStrictEqual(["Pulls", "Threads", "Push", "Night"])
      expect(A.map(sent, (post) => post.threadId)).toStrictEqual(["thread-holder"])
      const message = A.join(
        A.map(sent, (post) => post.message),
        ""
      )
      expect(message).toContain("open pull requests unavailable")
      expect(message).not.toContain("0 open pull requests")
      expect(message).not.toContain("HTTP 502")
    })
  )

  it.effect(
    "sends the sweep to the holder's thread, its first line naming it, and writes nothing to the record",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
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
      )
      expect(A.map(posted, (post) => post.threadId)).toStrictEqual(["thread-holder"])
      const written: OrchestratorDelivery.Encoded = yield* OrchestratorDelivery.encodeEffect(done)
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
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const expected = SweepTarget.make({ generation: 4, threadId: "thread-holder", machine: "beep-worker" })
      assertSuccess(
        deliveryOf({ current: O.some(reachable), now: DateTime.makeUnsafe("2026-12-10T08:59:59Z") }),
        expected
      )
      const written: SweepTarget.Encoded = yield* SweepTarget.encodeEffect(expected)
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

/** The holder's record, renewed at the instant given. */
const renewedOn = (at: string): O.Option<RoleRecord> =>
  O.some(RoleRecord.make(Struct.assign(reachable, { renewedAt: DateTime.makeUnsafe(at) })))

describe("orchestrator sweep --deliver when nothing changed", () => {
  it.effect(
    "sends the first sweep, stays silent on the same one while the lease outlasts the next, then sends before it lapses",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const swept = yield* Ref.make(O.none<SweptEntry>())
      const [first, sentFirst] = yield* deliveredAt({
        record: renewedOn("2026-12-10T08:29:00Z"),
        at: "2026-12-10T08:30:00Z",
        refuse: false,
        swept
      })
      expect(SweepDelivery.guards.Sent(first.delivery)).toBe(true)
      expect(A.length(sentFirst)).toBe(1)

      const [silent, sentSilent] = yield* deliveredAt({
        record: renewedOn("2026-12-10T08:40:00Z"),
        at: "2026-12-10T09:00:00Z",
        refuse: false,
        swept
      })
      expect(silent.delivery).toStrictEqual(
        SweepDelivery.cases.Unchanged.make({
          generation: 4,
          threadId: "thread-holder",
          machine: "beep-worker",
          sentAt: DateTime.makeUnsafe("2026-12-10T08:30:00Z")
        })
      )
      expect(A.isReadonlyArrayEmpty(sentSilent)).toBe(true)
      assertSome(lastStream(silent), "Out")

      const [woken, sentWoken] = yield* deliveredAt({
        record: renewedOn("2026-12-10T08:40:00Z"),
        at: "2026-12-10T09:30:00Z",
        refuse: false,
        swept
      })
      expect(SweepDelivery.guards.Sent(woken.delivery)).toBe(true)
      expect(A.length(sentWoken)).toBe(1)
    }, Effect.scoped)
  )

  it.effect(
    "wakes the holder while its lease outlasts the next sweep by five minutes or less",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const silentAt = Effect.fnUntraced(function* (at: string): Effect.fn.Return<boolean, never, Scope.Scope> {
        const swept = yield* Ref.make(O.none<SweptEntry>())
        yield* deliveredAt({ record: O.some(reachable), at: "2026-12-10T08:01:00Z", refuse: false, swept })
        const [done] = yield* deliveredAt({ record: O.some(reachable), at, refuse: false, swept })
        return SweepDelivery.guards.Unchanged(done.delivery)
      })
      const silent = yield* Effect.forEach(["2026-12-10T08:24:59Z", "2026-12-10T08:25:00Z"], silentAt, {
        concurrency: 1
      })
      expect(silent).toStrictEqual([true, false])
    }, Effect.scoped)
  )

  it.effect(
    "wakes the holder of a record with a shorter interval when its lease lapses before the timer fires again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const record = O.some(RoleRecord.make(Struct.assign(reachable, { sweepMinutes: 20 })))
      const swept = yield* Ref.make(O.none<SweptEntry>())
      yield* deliveredAt({ record, at: "2026-12-10T08:00:00Z", refuse: false, swept })
      const [done] = yield* deliveredAt({ record, at: "2026-12-10T08:12:00Z", refuse: false, swept })
      expect(SweepDelivery.guards.Sent(done.delivery)).toBe(true)
    }, Effect.scoped)
  )

  it.effect(
    "sends when what the sweep says changed, and when another thread or generation holds the role",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const again = Effect.fnUntraced(function* (ask: {
        readonly record: RoleRecord
        readonly offline: boolean
      }): Effect.fn.Return<boolean, never, Scope.Scope> {
        const swept = yield* Ref.make(O.none<SweptEntry>())
        yield* deliveredAt({ record: O.some(reachable), at: "2026-12-10T08:01:00Z", refuse: false, swept })
        const [done] = yield* deliveredAt({
          record: O.some(ask.record),
          at: "2026-12-10T08:02:00Z",
          refuse: false,
          offline: ask.offline,
          swept
        })
        return SweepDelivery.guards.Unchanged(done.delivery)
      })
      const silent = yield* Effect.forEach(
        [
          { record: reachable, offline: false },
          { record: reachable, offline: true },
          { record: heldBy({ holder: holderOn(O.some("thread-next")), released: false }), offline: false },
          { record: RoleRecord.make(Struct.assign(reachable, { generation: 5 })), offline: false }
        ],
        again,
        { concurrency: 1 }
      )
      expect(silent).toStrictEqual([true, false, false, false])
    }, Effect.scoped)
  )

  it.effect(
    "sends again after a send the T3 CLI refused",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const swept = yield* Ref.make(O.none<SweptEntry>())
      yield* deliveredAt({ record: O.some(reachable), at: "2026-12-10T08:01:00Z", refuse: true, swept })
      const kept = yield* Ref.get(swept)
      assertNone(kept)
      const [done] = yield* deliveredAt({
        record: O.some(reachable),
        at: "2026-12-10T08:02:00Z",
        refuse: false,
        swept
      })
      expect(SweepDelivery.guards.Sent(done.delivery)).toBe(true)
    }, Effect.scoped)
  )
})

describe("orchestrator sweep --deliver when the record cannot be written", () => {
  it.effect(
    "stands as sent and says on standard error why it was not recorded",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
      const [done, sent] = yield* deliveredAt({
        record: O.some(reachable),
        at: "2026-12-10T08:01:00Z",
        refuse: false,
        unwritable: true
      })
      expect(SweepDelivery.guards.Sent(done.delivery)).toBe(true)
      expect(A.length(sent)).toBe(1)
      const written: OrchestratorDelivery.Encoded = yield* OrchestratorDelivery.encodeEffect(done)
      expect(written.unrecorded).toBe("swept.json: no space left on device")
      assertSome(lastStream(done), "Err")
    }, Effect.scoped)
  )

  it.effect(
    "sends a sweep that returns to what an earlier one said, since another was sent between them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const swept = yield* Ref.make(O.none<SweptEntry>())
      const record = O.some(reachable)
      yield* deliveredAt({ record, at: "2026-12-10T08:01:00Z", refuse: false, swept })
      yield* deliveredAt({
        record,
        at: "2026-12-10T08:02:00Z",
        refuse: false,
        offline: true,
        swept,
        unwritable: true
      })
      const [done] = yield* deliveredAt({ record, at: "2026-12-10T08:03:00Z", refuse: false, swept })
      expect(SweepDelivery.guards.Sent(done.delivery)).toBe(true)
      assertNone(done.unrecorded)
    }, Effect.scoped)
  )
})

describe("the record of the last sweep sent", () => {
  it.effect("keeps one delivery in the git common dir until it is forgotten, and reads a broken file as none", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.run("git", ["init", "-q"], { cwd: repo.root })
        const context = yield* Layer.build(SweptRecord.layer)
        const { read, forget, write } = yield* SweptRecord.pipe(Effect.provideContext(context))
        yield* forget
        const before = yield* read
        assertNone(before)
        const entry = SweptEntry.make({
          generation: 4,
          threadId: "thread-holder",
          sentAt: renewedAt,
          said: "0 open pull requests"
        })
        yield* write(entry)
        const kept = yield* read
        assertSome(kept, entry)
        yield* forget
        const forgotten = yield* read
        assertNone(forgotten)
        yield* repo.write(repo.join(repo.root, ".git", "beep", "swept.json"), "{")
        const broken = yield* read
        assertNone(broken)
      }).pipe(Effect.scoped)
    )
  )

  it.effect("is written when nothing can be staged in the checkout, and leaves no other file beside it", () =>
    inTree(
      { ".turbo": "A file where the checkout's staging folder would be." },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.run("git", ["init", "-q"], { cwd: repo.root })
        const context = yield* Layer.build(SweptRecord.layer)
        const { write } = yield* SweptRecord.pipe(Effect.provideContext(context))
        yield* write(SweptEntry.make({ generation: 4, threadId: "thread-holder", sentAt: renewedAt, said: "" }))
        const kept = yield* repo.entries(repo.join(repo.root, ".git", "beep"))
        expect(A.map(kept, (entry) => entry.name)).toStrictEqual(["swept.json"])
      }).pipe(Effect.scoped)
    )
  )
})

/** A successor row for generation 5, last written at `at`, reached at `address`. */
const successorRowAt = (row: { readonly at: string; readonly address: string }): RegisterUnit =>
  RegisterUnit.make({
    id: "orchestrator-successor-5",
    kind: "thread",
    address: row.address,
    machine: "dankstation",
    owns: "orchestrator successor for generation 5",
    state: "running",
    waitsOn: O.none(),
    lastContact: DateTime.makeUnsafe(row.at),
    orphanPlan: "Start another after one sweep"
  })

/** The reachable record, lapsed at nine, with these rows in its register. */
const lapsedWith = (register: ReadonlyArray<RegisterUnit>): RoleRecord =>
  RoleRecord.make(Struct.assign(reachable, { register }))

/**
 * `sweep --deliver` at `at` over a record the store keeps: each write lands unless `beatenBy` names the record another
 * session wrote first, which the write is refused for; and the threads the T3 CLI started, unless it refuses.
 */
const successorAt = Effect.fnUntraced(function* (ask: {
  readonly record: RoleRecord
  readonly at: string
  readonly beatenBy: O.Option<RoleRecord>
  readonly startRefused: boolean
}): Effect.fn.Return<
  readonly [OrchestratorDelivery, ReadonlyArray<RoleRecord>, ReadonlyArray<ThreadOpening>],
  never,
  Scope.Scope
> {
  const tip = yield* Ref.make(RoleTip.make({ commit: O.none(), record: O.some(ask.record) }))
  const writes = yield* Ref.make(A.empty<RoleRecord>())
  const starts = yield* Ref.make(A.empty<ThreadOpening>())
  const write: RoleStoreShape["write"] = (input) =>
    ask.beatenBy.pipe(
      O.match({
        onNone: () =>
          Ref.update(writes, A.append(input.record)).pipe(
            Effect.andThen(Ref.set(tip, RoleTip.make({ commit: O.none(), record: O.some(input.record) })))
          ),
        onSome: (other) =>
          Ref.set(tip, RoleTip.make({ commit: O.none(), record: O.some(other) })).pipe(
            Effect.andThen(Effect.fail(StaleTip.make({ said: "! [rejected] (fetch first)" })))
          )
      })
    )
  const start: ThreadStartShape["start"] = (opening) =>
    ask.startRefused
      ? Effect.fail(ThreadStartFailed.make({ said: "t3 thread start exited 1: no such provider instance" }))
      : Ref.update(starts, A.append(opening)).pipe(Effect.as("thread-successor"))
  const done = yield* deliverAt({
    at: ask.at,
    fakes: { read: Ref.get(tip), write, send: () => Effect.void, start }
  })
  const written = yield* Ref.get(writes)
  const started = yield* Ref.get(starts)
  return Tuple.make(done, written, started)
})

/** Where each written record's register says its units are reached. */
const addresses = (written: ReadonlyArray<RoleRecord>): ReadonlyArray<ReadonlyArray<string>> =>
  A.map(written, (record) => A.map(record.register, (unit) => unit.address))

describe("orchestrator sweep --deliver on a lapsed lease", () => {
  it.effect(
    "writes the successor's row, starts one thread with /orchestrate and the lapsed record, and names it in the row",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const [done, written, started] = yield* successorAt({
        record: lapsedWith([]),
        at: "2026-12-10T09:10:00Z",
        beatenBy: O.none(),
        startRefused: false
      })
      expect(SweepDelivery.guards.Lapsed(done.delivery)).toBe(true)
      expect(O.exists(done.successor, SuccessorOutcome.guards.Started)).toBe(true)
      expect(addresses(written)).toStrictEqual([["pending"], ["thread-successor"]])
      expect(A.map(written, (record) => record.generation)).toStrictEqual([4, 4])
      expect(A.map(written, (record) => record.holder.machine)).toStrictEqual(["beep-worker", "beep-worker"])
      expect(A.map(started, (opening) => opening.title)).toStrictEqual(["Orchestrator successor (generation 5)"])
      expect(A.map(started, (opening) => [opening.provider, opening.model, opening.option])).toStrictEqual([
        ["codex_gmail", "gpt-6.3-astra", "reasoningEffort=medium"]
      ])
      expect(A.map(started, (opening) => Str.startsWith("/orchestrate\n")(opening.message))).toStrictEqual([true])
      expect(
        A.map(started, (opening) => Str.includes("lease lapsed at 2026-12-10T09:00:00.000Z")(opening.message))
      ).toStrictEqual([true])
      expect(
        A.map(started, (opening) => Str.includes("register retire --id orchestrator-successor-5")(opening.message))
      ).toStrictEqual([true])
      assertSome(lastStream(done), "Out")
    }, Effect.scoped)
  )

  it.effect(
    "starts nothing while a successor started less than one sweep ago is on its way",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const [done, written, started] = yield* successorAt({
        record: lapsedWith([successorRowAt({ at: "2026-12-10T09:05:00Z", address: "thread-earlier" })]),
        at: "2026-12-10T09:20:00Z",
        beatenBy: O.none(),
        startRefused: false
      })
      expect(O.exists(done.successor, SuccessorOutcome.guards.Waiting)).toBe(true)
      expect(A.isReadonlyArrayEmpty(written)).toBe(true)
      expect(A.isReadonlyArrayEmpty(started)).toBe(true)
      expect(A.some(deliveryLines(done), (line) => Str.includes("thread-earlier); waiting.")(line.text))).toBe(true)
    }, Effect.scoped)
  )

  it.effect(
    "starts a new successor once the earlier one is a whole sweep old, in place of its row",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const [done, written, started] = yield* successorAt({
        record: lapsedWith([successorRowAt({ at: "2026-12-10T09:05:00Z", address: "thread-earlier" })]),
        at: "2026-12-10T09:35:00Z",
        beatenBy: O.none(),
        startRefused: false
      })
      expect(O.exists(done.successor, SuccessorOutcome.guards.Started)).toBe(true)
      expect(addresses(written)).toStrictEqual([["pending"], ["thread-successor"]])
      expect(A.length(started)).toBe(1)
    }, Effect.scoped)
  )

  it.effect(
    "starts nothing when another session wrote the record first, and says the successor it started",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const [done, written, started] = yield* successorAt({
        record: lapsedWith([]),
        at: "2026-12-10T09:10:00Z",
        beatenBy: O.some(lapsedWith([successorRowAt({ at: "2026-12-10T09:09:00Z", address: "pending" })])),
        startRefused: false
      })
      expect(O.exists(done.successor, SuccessorOutcome.guards.Waiting)).toBe(true)
      expect(A.isReadonlyArrayEmpty(written)).toBe(true)
      expect(A.isReadonlyArrayEmpty(started)).toBe(true)
    }, Effect.scoped)
  )

  it.effect(
    "starts nothing when another session wrote the record first and no successor is in it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const [done, , started] = yield* successorAt({
        record: lapsedWith([]),
        at: "2026-12-10T09:10:00Z",
        beatenBy: O.some(lapsedWith([])),
        startRefused: false
      })
      expect(O.exists(done.successor, SuccessorOutcome.guards.Raced)).toBe(true)
      expect(A.isReadonlyArrayEmpty(started)).toBe(true)
    }, Effect.scoped)
  )

  it.effect(
    "says on standard error a start the T3 CLI refused, and leaves the row pending",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const [done, written] = yield* successorAt({
        record: lapsedWith([]),
        at: "2026-12-10T09:10:00Z",
        beatenBy: O.none(),
        startRefused: true
      })
      expect(O.exists(done.successor, SuccessorOutcome.guards.StartFailed)).toBe(true)
      expect(addresses(written)).toStrictEqual([["pending"]])
      assertSome(lastStream(done), "Err")
    }, Effect.scoped)
  )

  it.effect(
    "starts nothing while the lease is held, and delivers as before",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const [done, written, started] = yield* successorAt({
        record: lapsedWith([]),
        at: "2026-12-10T08:30:00Z",
        beatenBy: O.none(),
        startRefused: false
      })
      expect(SweepDelivery.guards.Sent(done.delivery)).toBe(true)
      assertNone(done.successor)
      expect(A.isReadonlyArrayEmpty(written)).toBe(true)
      expect(A.isReadonlyArrayEmpty(started)).toBe(true)
    }, Effect.scoped)
  )
})

describe("orchestrator timer", () => {
  it("writes a service that runs the delivering sweep in the clone, and a timer every half hour", () => {
    const files = timerFiles({
      setting: TimerSetting.make({ root: "/srv/inventory-import", t3Cli: O.some("/opt/t3/bin/t3") }),
      names: ["sweep"]
    })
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
          "TimeoutStartSec=10min",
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
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const bare = TimerSetting.make({ root: "/srv/clone", t3Cli: O.none() })
      const setting: TimerSetting.Encoded = yield* TimerSetting.encodeEffect(bare)
      expect(setting).toStrictEqual({ root: "/srv/clone" })
      const file = TimerUnitFile.make({ name: "beep-orchestrator-sweep.timer", text: "[Timer]\n" })
      const unit: TimerUnitFile.Encoded = yield* TimerUnitFile.encodeEffect(file)
      expect(unit).toStrictEqual({ name: "beep-orchestrator-sweep.timer", text: "[Timer]\n" })
      const refused: ThreadSendFailed.Encoded = yield* ThreadSendFailed.encodeEffect(refusal)
      expect(refused.said).toBe("t3 thread send exited 1: thread not found")
    })
  )

  it("carries no T3 CLI when none was set, and doubles a percent sign systemd would read as a specifier", () => {
    const files = timerFiles({
      setting: TimerSetting.make({ root: "/srv/100%/clone", t3Cli: O.none() }),
      names: TimerName.literals
    })
    const service = A.map(A.take(files, 1), (file) => file.text)
    expect(A.map(service, (text) => Str.includes("T3CODE_CLI_PATH")(text))).toStrictEqual([false])
    expect(A.map(service, (text) => Str.includes("WorkingDirectory=/srv/100%%/clone\n")(text))).toStrictEqual([true])
  })

  it("installs the one timer it is asked for and says the other is left alone, and both when asked for neither", () => {
    const setting = TimerSetting.make({ root: "/srv/clone", t3Cli: O.none() })
    const tell = timersOf(O.some("tell"))
    expect(A.map(timerFiles({ setting, names: tell }), (file) => file.name)).toStrictEqual([
      "beep-orchestrator-tell.service",
      "beep-orchestrator-tell.timer"
    ])
    expect(installCommands(tell)).toStrictEqual([
      ["daemon-reload"],
      ["enable", "--now", "beep-orchestrator-tell.timer"]
    ])
    expect(A.map(leftLines(tell), (line) => line.text)).toStrictEqual([
      "beep-orchestrator-sweep.timer: not asked for, left as it was."
    ])
    const both = timersOf(O.none())
    expect(installCommands(both)).toStrictEqual([
      ["daemon-reload"],
      ["enable", "--now", "beep-orchestrator-sweep.timer"],
      ["enable", "--now", "beep-orchestrator-tell.timer"]
    ])
    expect(leftLines(both)).toStrictEqual([])
  })

  it("says plainly whether a timer is on, and nothing when systemd did not say", () => {
    const said = (state: string) =>
      O.map(
        timerStateLine({ name: "sweep", shown: [`beep-orchestrator-sweep.timer ActiveState=${state}`] }),
        (line) => line.text
      )
    assertSome(said("active"), "The sweep timer is on: it runs `orchestrator sweep --deliver`.")
    assertSome(said("inactive"), "The sweep timer is off: nothing runs `orchestrator sweep --deliver` by itself.")
    assertNone(timerStateLine({ name: "sweep", shown: [] }))
  })

  it("says whether a unit file on disk is missing, as install writes it, or different", () => {
    const wanted = TimerUnitFile.make({ name: "beep-orchestrator-sweep.timer", text: "[Timer]\nOnCalendar=*:00/30\n" })
    const missing: TimerFileState.Encoded = fileStateOf({ wanted, found: O.none() })
    expect(missing).toBe("Missing")
    expect(fileStateOf({ wanted, found: O.some("[Timer]\nOnCalendar=*:00/30\n") })).toBe("Matches")
    expect(fileStateOf({ wanted, found: O.some("[Timer]\nOnCalendar=hourly\n") })).toBe("Differs")
  })
})

describe("successor provider and effort", () => {
  it.effect("resolves partial pins against local capabilities and forwards exactly the selected options", () => {
    const row = {
      usage: { account: { label: "example@gmail.com" }, outcome: { plan: "promax" } },
      availability: "ready",
      weeklyRemainingPercent: 65,
      hoursUntilWeeklyReset: 12,
      dataAgeHours: 0,
      estimated: false,
      signedIn: true
    }
    return inTree(
      {
        ".t3/userdata/settings.json": json({
          providerInstances: {
            codex_gmail: { driver: "codex", enabled: true },
            antigravity: { driver: "antigravity", enabled: true },
            claude_gmail: { driver: "claudeAgent", enabled: true }
          }
        }),
        ".t3/userdata/providers/codex/codex_gmail/shadow/models_cache.json": json({
          models: [{ slug: "gpt-6.3-astra", supported_reasoning_levels: [{ effort: "medium" }] }]
        }),
        ".local/state/beep/palantiri/account-headroom.json": json({
          schemaVersion: "accounts-status/v3",
          generatedAt: "2026-12-10T06:00:00Z",
          groups: [
            { section: "claude", rows: [row] },
            { section: "codex", rows: [row] }
          ]
        })
      },
      Effect.gen(function* () {
        const repo = yield* Repo
        const launch = (pins: { readonly provider: O.Option<string>; readonly model: O.Option<string> }) =>
          localLaunch(pins).pipe(
            Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({ HOME: repo.root })),
            Effect.map((account) =>
              startArguments(
                ThreadOpening.make({
                  title: "Synthetic",
                  message: "No claim",
                  provider: account.provider,
                  model: account.model,
                  option: account.option
                })
              )
            )
          )
        const prefix = ["thread", "start", "--title", "Synthetic", "--provider"]
        const automatic = yield* launch({ provider: O.none(), model: O.none() })
        expect(automatic).toStrictEqual([
          ...prefix,
          "codex_gmail",
          "--model",
          "gpt-6.3-astra",
          "--option",
          "reasoningEffort=medium",
          ".",
          "-"
        ])
        const pinnedProvider = yield* launch({ provider: O.some("antigravity"), model: O.none() })
        expect(pinnedProvider).toStrictEqual([
          ...prefix,
          "antigravity",
          "--model",
          "gemini-pro-orchestrator-neon",
          ".",
          "-"
        ])
        const pinnedModel = yield* launch({ provider: O.none(), model: O.some("claude-opus-5-6") })
        expect(pinnedModel).toStrictEqual([
          ...prefix,
          "claude_gmail",
          "--model",
          "claude-opus-5-6",
          "--option",
          "effort=high",
          ".",
          "-"
        ])
        const conflict = yield* Effect.flip(
          launch({ provider: O.some("codex_gmail"), model: O.some("claude-opus-5-6") })
        )
        expect(conflict.message).toBe("No compatible launch route.")
      })
    )
  })

  /** The Claude plan chosen when Gmail has the most weekly quota left and Proton, the CLI's own account, has little. */
  const chosenPlan = (report: { readonly schemaVersion: string; readonly gmail: object }) => {
    const row = {
      availability: "ready",
      hoursUntilWeeklyReset: 12,
      dataAgeHours: 0,
      estimated: false
    }
    const usage = (label: string) => ({ account: { label }, outcome: { plan: "max" } })
    const gmail = { ...row, usage: usage("example@gmail.com"), weeklyRemainingPercent: 90, signedIn: false }
    const proton = { ...row, usage: usage("example@pm.me"), weeklyRemainingPercent: 10, signedIn: true }
    return inTree(
      {
        ".t3/userdata/settings.json": json({
          providerInstances: {
            claude_gmail: { driver: "claudeAgent", enabled: true },
            claude_pm: { driver: "claudeAgent", enabled: true }
          }
        }),
        ".local/state/beep/palantiri/account-headroom.json": json({
          schemaVersion: report.schemaVersion,
          generatedAt: "2026-12-10T06:00:00Z",
          groups: [{ section: "claude", rows: [{ ...gmail, ...report.gmail }, proton] }]
        })
      },
      Effect.gen(function* () {
        const repo = yield* Repo
        const account = yield* localLaunch({ provider: O.none(), model: O.none() }).pipe(
          Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({ HOME: repo.root }))
        )
        return account.provider
      })
    )
  }

  it.effect(
    "chooses the plan with the most quota left, whichever account the CLI is signed in to",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const provider = yield* chosenPlan({ schemaVersion: "accounts-status/v3", gmail: {} })
      expect(provider).toBe("claude_gmail")
    })
  )

  it.effect.each([
    { why: "its session is full", gmail: { availability: "session-capped" } },
    {
      why: "it needs a login",
      gmail: { availability: "unavailable" }
    },
    {
      why: "its figures are only an estimate",
      gmail: {
        availability: "unknown",
        estimated: true
      }
    }
  ])(
    "passes over the plan with the most quota left when $why",
    Effect.fnUntraced(function* ({ gmail }): Effect.fn.Return<void, RepoError> {
      const provider = yield* chosenPlan({ schemaVersion: "accounts-status/v3", gmail })
      expect(provider).toBe("claude_pm")
    })
  )

  it.effect.each(["accounts-status/v2", "accounts-status/v4", "accounts-status/v30"])(
    "refuses a headroom report of version %s",
    Effect.fnUntraced(function* (schemaVersion): Effect.fn.Return<void, string> {
      const refused = yield* Effect.flip(chosenPlan({ schemaVersion, gmail: {} }))
      expect(refused.message).toBe("Cannot verify local account headroom.")
    })
  )
})
