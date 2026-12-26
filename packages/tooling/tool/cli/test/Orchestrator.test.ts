/**
 * The orchestrator role's rules: a claim wins only on an empty, released or lapsed
 * record; the holder renews and releases, nobody else does; a lease lapses twice the sweep's interval after its last
 * renewal; only the holder writes the register, whose first row of a unit carries its orphan plan; a pull request's
 * owner is read from its footer, else from the register, and the source is always said.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { orchestratorClaim } from "../src/commands/Orchestrator/Orchestrator.task.ts"
import type { UnitDraft } from "../src/commands/Orchestrator/Register.rules.ts"
import { addUnit, convertUnit, listUnits, retireUnit } from "../src/commands/Orchestrator/Register.rules.ts"
import { StaleTip } from "../src/commands/Orchestrator/Role.errors.ts"
import {
  afterStale,
  claim,
  handover,
  isLapsed,
  lapsesAt,
  mergeLeave,
  ownsPull,
  release,
  renew,
  roleSentence,
  successor,
  whoHolds
} from "../src/commands/Orchestrator/Role.rules.ts"
import { RegisterText, RoleFinding, RoleHolder, RoleRecord, RoleTip } from "../src/commands/Orchestrator/Role.schema.ts"
import { RoleStore } from "../src/commands/Orchestrator/RoleStore.service.ts"
import { routeOf, routeSentence } from "../src/commands/Orchestrator/Route.rules.ts"
import { RouteFinding } from "../src/commands/Orchestrator/Route.schema.ts"
import { settledRoute } from "../src/commands/Orchestrator/Route.task.ts"
import type { ThreadSendShape } from "../src/commands/Orchestrator/ThreadSend.service.ts"
import { ThreadSend } from "../src/commands/Orchestrator/ThreadSend.service.ts"
import { ThreadSendFailed } from "../src/commands/Orchestrator/Wake.errors.ts"
import { findFooter, renderFooter } from "../src/commands/Pr/Provenance.rules.ts"
import { Footer, Session, SessionFacts, SessionHelper } from "../src/commands/Pr/Provenance.schema.ts"
import { SessionSources } from "../src/commands/Pr/SessionSources.service.ts"
import { archivedOnly } from "./support/threads.ts"
import { inTree } from "./support/tree.ts"

const at = (iso: string): DateTime.Utc => DateTime.makeUnsafe(iso)

const start = at("2026-12-10T06:00:00Z")

const holder = ({ threadId, machine }: { readonly threadId: string; readonly machine: string }): RoleHolder =>
  RoleHolder.make({
    session: SessionFacts.make({
      threadId: O.some(threadId),
      sessionId: O.none(),
      threadTitle: O.some(`Thread ${threadId}`),
      sessionName: O.none(),
      harness: "ClaudeCode",
      entrypoint: O.some("t3-code"),
      model: O.some("claude-opus-5-5")
    }),
    machine
  })

const first = holder({ threadId: "thread-a", machine: "DankStation" })
const second = holder({ threadId: "thread-b", machine: "tbk-worker" })

/** The first session as a delegated child of it stamps a footer: the root's thread, and the child's as the helper. */
const withHelper = RoleHolder.make({
  session: SessionFacts.make(
    Struct.assign(first.session, {
      helper: O.some(SessionHelper.make({ threadId: "thread-child", title: O.some("The lane") }))
    })
  ),
  machine: first.machine
})

const nobody = RoleHolder.make({
  session: SessionFacts.make({
    threadId: O.none(),
    sessionId: O.none(),
    threadTitle: O.none(),
    sessionName: O.none(),
    harness: "Unknown",
    entrypoint: O.none(),
    model: O.none()
  }),
  machine: "DankStation"
})

/** A claim that must win, its record. */
const won = (outcome: Result.Result<RoleRecord, RoleFinding>): RoleRecord => Result.getOrThrow(outcome)

/** A write that must be refused, its finding. */
const refusal = (outcome: Result.Result<RoleRecord, RoleFinding>): RoleFinding =>
  outcome.pipe(Result.flip, Result.getOrThrow)

describe("orchestrator role", () => {
  const child = "thread:delegated-task:command%3Amcp%3Achild"

  it("refuses a delegated handover before the holder gives up its lease", () => {
    const record = won(claim({ current: O.none(), me: first, now: start }))
    const to = successor({ thread: child, machine: first.machine })
    expect(RoleFinding.guards.DelegatedThread(refusal(claim({ current: O.none(), me: to, now: start })))).toBe(true)
    expect(
      RoleFinding.guards.DelegatedThread(refusal(handover({ current: O.some(record), me: first, now: start, to })))
    ).toBe(true)
  })

  it.effect("refuses a delegated claim before provenance can substitute its parent or fall back to the child", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const built = yield* Layer.build(
          Layer.mergeAll(
            ConfigProvider.layer(ConfigProvider.fromUnknown({ T3CODE_THREAD_ID: child })),
            Layer.mock(RoleStore)({}),
            Layer.mock(SessionSources)({})
          )
        )
        const findings = yield* orchestratorClaim.pipe(Effect.provideContext(built))
        expect(A.map(findings, RoleFinding.guards.DelegatedThread)).toStrictEqual([true])
      })
    )
  )

  it("a first claim takes generation 1 and its lease lapses after two sweeps", () => {
    const record = won(claim({ current: O.none(), me: first, now: start }))
    expect(record.generation).toBe(1)
    expect(record.taken).toBe("Claimed")
    expect(DateTime.formatIso(lapsesAt(record))).toBe("2026-12-10T07:00:00.000Z")
    expect(RoleFinding.guards.Held(whoHolds(O.some(record), start))).toBe(true)
  })

  it("a second session is refused while the lease runs, naming the holder", () => {
    const record = won(claim({ current: O.none(), me: first, now: start }))
    const outcome = claim({ current: O.some(record), me: second, now: at("2026-12-10T06:59:59Z") })
    expect(RoleFinding.guards.HeldByAnother(refusal(outcome))).toBe(true)
  })

  it("a lapsed lease is claimed as the next generation, and the old holder is fenced", () => {
    const record = won(claim({ current: O.none(), me: first, now: start }))
    const later = at("2026-12-10T07:00:00Z")
    expect(isLapsed({ record, now: later })).toBe(true)
    expect(RoleFinding.guards.Lapsed(whoHolds(O.some(record), later))).toBe(true)
    const taken = won(claim({ current: O.some(record), me: second, now: later }))
    expect(taken.generation).toBe(2)
    expect(taken.taken).toBe("LeaseLapsed")
    expect(O.map(taken.predecessor, (was) => was.machine)).toStrictEqual(O.some("DankStation"))
    expect(RoleFinding.guards.NotHolder(refusal(renew({ current: O.some(taken), me: first, now: later })))).toBe(true)
    expect(RoleFinding.guards.NotHolder(refusal(release({ current: O.some(taken), me: first, now: later })))).toBe(true)
  })

  it("the holder renews its generation, and a renewal moves the lapse", () => {
    const record = won(claim({ current: O.none(), me: first, now: start }))
    const renewed = won(renew({ current: O.some(record), me: first, now: at("2026-12-10T06:30:00Z") }))
    expect(renewed.generation).toBe(1)
    expect(DateTime.formatIso(lapsesAt(renewed))).toBe("2026-12-10T07:30:00.000Z")
  })

  it("a release frees the role at once for the next generation", () => {
    const record = won(claim({ current: O.none(), me: first, now: start }))
    const released = won(release({ current: O.some(record), me: first, now: start }))
    expect(RoleFinding.guards.Released(whoHolds(O.some(released), start))).toBe(true)
    const next = won(claim({ current: O.some(released), me: second, now: start }))
    expect(next.generation).toBe(2)
    expect(next.taken).toBe("Claimed")
  })

  it("a session without an id cannot claim", () => {
    expect(RoleFinding.guards.Unidentified(refusal(claim({ current: O.none(), me: nobody, now: start })))).toBe(true)
  })

  it("renewing an empty record is refused", () => {
    expect(RoleFinding.guards.Empty(refusal(renew({ current: O.none(), me: first, now: start })))).toBe(true)
  })

  it.effect(
    "on the clock, the lease holds for 59 minutes without a renewal and lapses at 60",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* start.pipe(DateTime.toEpochMillis, TestClock.setTime)
      const claimedAt = yield* DateTime.now
      const record = won(claim({ current: O.none(), me: first, now: claimedAt }))
      yield* TestClock.adjust("59 minutes")
      const before = yield* DateTime.now
      expect(
        RoleFinding.guards.HeldByAnother(refusal(claim({ current: O.some(record), me: second, now: before })))
      ).toBe(true)
      yield* TestClock.adjust("1 minute")
      const after = yield* DateTime.now
      expect(RoleFinding.guards.Lapsed(whoHolds(O.some(record), after))).toBe(true)
      expect(won(claim({ current: O.some(record), me: second, now: after })).generation).toBe(2)
    })
  )

  it("a handover writes the successor as the next generation, and fences the one who handed over", () => {
    const record = won(claim({ current: O.none(), me: first, now: start }))
    const named = successor({ thread: "thread-b", machine: "tbk-worker" })
    const later = at("2026-12-10T06:20:00Z")
    const handed = won(handover({ current: O.some(record), me: first, now: later, to: named }))
    expect(handed.generation).toBe(2)
    expect(handed.taken).toBe("HandedOver")
    expect(handed.sweepMinutes).toBe(record.sweepMinutes)
    expect(O.map(handed.predecessor, (was) => was.machine)).toStrictEqual(O.some("DankStation"))
    expect(DateTime.formatIso(lapsesAt(handed))).toBe("2026-12-10T07:20:00.000Z")
    expect(RoleFinding.guards.NotHolder(refusal(renew({ current: O.some(handed), me: first, now: later })))).toBe(true)
    const taken = won(claim({ current: O.some(handed), me: second, now: at("2026-12-10T06:25:00Z") }))
    expect(taken.generation).toBe(2)
    expect(taken.holder.session.threadTitle).toStrictEqual(O.some("Thread thread-b"))
    expect(DateTime.formatIso(lapsesAt(taken))).toBe("2026-12-10T07:25:00.000Z")
  })

  it("a session that does not hold the role cannot hand it over", () => {
    const record = won(claim({ current: O.none(), me: first, now: start }))
    const named = successor({ thread: "thread-c", machine: "dankserver" })
    expect(
      RoleFinding.guards.NotHolder(refusal(handover({ current: O.some(record), me: second, now: start, to: named })))
    ).toBe(true)
  })

  it.effect(
    "the record round-trips through its JSON",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const record = won(claim({ current: O.none(), me: first, now: start }))
      const text = yield* RoleRecord.FromJson.encodeEffect(record)
      const back = yield* RoleRecord.FromJson.decodeEffect(text)
      expect(back.generation).toBe(1)
      expect(back.holder.machine).toBe("DankStation")
      expect(DateTime.formatIso(back.renewedAt)).toBe("2026-12-10T06:00:00.000Z")
    })
  )
})

const git = Effect.fn("OrchestratorTest.git")(function* (
  ...args: ReadonlyArray<string>
): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", args)
  expect(answer.code, answer.stderr).toBe(0)
  return Str.trim(answer.stdout)
})

describe("orchestrator role store", () => {
  it.effect("of two claims written on the same tip, one wins and the other is refused as stale", () =>
    inTree(
      {},
      Effect.gen(function* () {
        yield* git("init", "-qb", "main")
        yield* git("config", "user.name", "Test")
        yield* git("config", "user.email", "test@example.test")
        yield* git("init", "-q", "--bare", ".git/origin.git")
        yield* git("remote", "add", "origin", ".git/origin.git")
        const built = yield* Layer.build(RoleStore.layer)
        const store = Context.get(built, RoleStore)
        const empty = yield* store.read
        assertNone(empty.record)
        const mine = won(claim({ current: empty.record, me: first, now: start }))
        const theirs = won(claim({ current: empty.record, me: second, now: start }))
        yield* store.write({ expected: empty, record: mine, message: "orchestrator claim: generation 1" })
        const beaten = yield* Effect.flip(
          store.write({ expected: empty, record: theirs, message: "orchestrator claim: generation 1" })
        )
        expect(StaleTip.is(beaten)).toBe(true)
        const read: RoleTip = yield* store.read
        expect(O.map(read.record, (record) => record.holder.machine)).toStrictEqual(O.some("DankStation"))
        const loser = afterStale({ decide: claim, current: read.record, me: second, now: start })
        expect(RoleFinding.guards.HeldByAnother(loser)).toBe(true)
        expect(Str.includes("thread thread-a")(roleSentence(loser).text)).toBe(true)
        const renewed = won(renew({ current: read.record, me: first, now: at("2026-12-10T06:30:00Z") }))
        yield* store.write({ expected: read, record: renewed, message: "orchestrator renew: generation 1" })
        const again = yield* store.read
        expect(O.map(again.record, (record) => DateTime.formatIso(record.renewedAt))).toStrictEqual(
          O.some("2026-12-10T06:30:00.000Z")
        )
      })
    )
  )
})

/** A pull request's footer that names one session, as the one that opened it. */
const footerNaming = (owner: RoleHolder): Footer =>
  Footer.make({
    pr: O.some(12),
    branch: O.some("orchestrate/step-9-fence"),
    workspace: O.some("inventory-import"),
    packets: [],
    sessions: [
      Session.make({
        threadId: owner.session.threadId,
        sessionId: owner.session.sessionId,
        threadTitle: owner.session.threadTitle,
        helper: owner.session.helper,
        sessionName: owner.session.sessionName,
        harness: owner.session.harness,
        entrypoint: owner.session.entrypoint,
        model: owner.session.model,
        role: "Opened",
        stampedAt: start
      })
    ]
  })

describe("the merge fence", () => {
  it("the session a pull request's footer names owns it, and no other does", () => {
    const footer = O.some(footerNaming(first))
    expect(ownsPull({ footer, me: first.session })).toBe(true)
    expect(ownsPull({ footer, me: second.session })).toBe(false)
    expect(ownsPull({ footer: O.none(), me: first.session })).toBe(false)
  })

  it("a helper named in the footer gains no right to merge, and its root loses none", () => {
    const footer = O.some(footerNaming(withHelper))
    const helper = holder({ threadId: "thread-child", machine: "DankStation" })
    const record = won(claim({ current: O.none(), me: second, now: start }))
    const mayMerge = ({ session: me }: RoleHolder) =>
      ownsPull({ footer, me }) ||
      Result.isSuccess(mergeLeave({ number: 12, footer, me, current: O.some(record), now: start }))
    expect(A.map([first, withHelper, second, helper], mayMerge)).toStrictEqual([true, true, true, false])
  })

  it("the holder of the current generation may merge another session's pull request", () => {
    const record = won(claim({ current: O.none(), me: second, now: start }))
    const leave = mergeLeave({
      number: 12,
      footer: O.some(footerNaming(first)),
      me: second.session,
      current: O.some(record),
      now: start
    })
    expect(Result.getOrThrow(leave)).toBe(1)
  })

  it("any other session is refused, naming the owner and the holder", () => {
    const record = won(claim({ current: O.none(), me: first, now: start }))
    const leave = mergeLeave({
      number: 12,
      footer: O.some(footerNaming(first)),
      me: second.session,
      current: O.some(record),
      now: start
    })
    const said = leave.pipe(Result.flip, Result.getOrThrow)
    expect(Str.includes("neither owns #12")(said)).toBe(true)
    expect(Str.includes('its footer names "Thread thread-a" thread thread-a')(said)).toBe(true)
    expect(Str.includes("generation 1 of the orchestrator role is held by")(said)).toBe(true)
  })

  it("a refusal names the stamp that makes a session the owner", () => {
    const leave = mergeLeave({ number: 12, footer: O.none(), me: second.session, current: O.none(), now: start })
    const said = leave.pipe(Result.flip, Result.getOrThrow)
    expect(Str.includes("it has no provenance footer")(said)).toBe(true)
    expect(Str.includes("`bun run beep pr open` on its branch")(said)).toBe(true)
    const nameless = Struct.assign(second.session, { threadId: O.none(), sessionId: O.none() })
    const bare = mergeLeave({ number: 12, footer: O.none(), me: nameless, current: O.none(), now: start })
    expect(Str.includes("`systemd-run -E`")(bare.pipe(Result.flip, Result.getOrThrow))).toBe(true)
  })

  it("an empty record and a lapsed holder give no leave", () => {
    const empty = mergeLeave({ number: 12, footer: O.none(), me: second.session, current: O.none(), now: start })
    expect(Str.includes("no session holds the orchestrator role")(empty.pipe(Result.flip, Result.getOrThrow))).toBe(
      true
    )
    const record = won(claim({ current: O.none(), me: second, now: start }))
    const lapsed = mergeLeave({
      number: 12,
      footer: O.none(),
      me: second.session,
      current: O.some(record),
      now: at("2026-12-10T07:00:00Z")
    })
    expect(Str.includes("lease lapsed")(lapsed.pipe(Result.flip, Result.getOrThrow))).toBe(true)
  })
})

/** A unit as `register add` names it, with or without its orphan plan. */
const draft = (named: { readonly id: string; readonly orphanPlan: O.Option<string> }): UnitDraft => ({
  id: named.id,
  kind: "child-task",
  address: "task-7f3a",
  machine: "tbk-worker",
  owns: "the register's tests",
  state: "running",
  waitsOn: O.none(),
  orphanPlan: named.orphanPlan
})

const plan = O.some("start the task again from its branch")

/** A record held by the first session whose register holds one unit, `lane`. */
const withLane = (): RoleRecord => {
  const record = won(claim({ current: O.none(), me: first, now: start }))
  return won(addUnit({ current: O.some(record), me: first, now: start, unit: draft({ id: "lane", orphanPlan: plan }) }))
}

describe("the register", () => {
  it("the holder adds a unit, heard from at the instant of the write", () => {
    const record = withLane()
    expect(A.length(record.register)).toBe(1)
    expect(O.map(A.head(record.register), (unit) => unit.id)).toStrictEqual(O.some("lane"))
    expect(O.map(A.head(record.register), (unit) => DateTime.formatIso(unit.lastContact))).toStrictEqual(
      O.some("2026-12-10T06:00:00.000Z")
    )
    expect(O.map(A.head(record.register), (unit) => unit.orphanPlan)).toStrictEqual(plan)
  })

  it("a unit's first row without an orphan plan is refused", () => {
    const record = won(claim({ current: O.none(), me: first, now: start }))
    const outcome = addUnit({
      current: O.some(record),
      me: first,
      now: start,
      unit: draft({ id: "lane", orphanPlan: O.none() })
    })
    expect(RoleFinding.guards.NoOrphanPlan(refusal(outcome))).toBe(true)
  })

  it("a second unit of the same name is refused", () => {
    const outcome = addUnit({
      current: O.some(withLane()),
      me: first,
      now: start,
      unit: draft({ id: "lane", orphanPlan: plan })
    })
    expect(RoleFinding.guards.UnitExists(refusal(outcome))).toBe(true)
  })

  it("a session that does not hold the role cannot add, retire or convert, and is told who does", () => {
    const record = O.some(withLane())
    const added = addUnit({ current: record, me: second, now: start, unit: draft({ id: "other", orphanPlan: plan }) })
    expect(RoleFinding.guards.NotHolder(refusal(added))).toBe(true)
    expect(
      RoleFinding.guards.NotHolder(refusal(retireUnit({ current: record, me: second, now: start, id: "lane" })))
    ).toBe(true)
    const converted = convertUnit({
      current: record,
      me: second,
      now: start,
      change: {
        id: "lane",
        kind: O.some("thread"),
        address: O.none(),
        machine: O.none(),
        state: O.none(),
        waitsOn: O.none(),
        orphanPlan: O.none()
      }
    })
    expect(RoleFinding.guards.NotHolder(refusal(converted))).toBe(true)
  })

  it("a holder fenced by a lapsed claim can no longer write the register", () => {
    const later = at("2026-12-10T07:00:00Z")
    const taken = won(claim({ current: O.some(withLane()), me: second, now: later }))
    const outcome = retireUnit({ current: O.some(taken), me: first, now: later, id: "lane" })
    expect(RoleFinding.guards.NotHolder(refusal(outcome))).toBe(true)
  })

  it("retiring takes the unit out, and a unit the register does not hold is refused", () => {
    const record = withLane()
    const retired = won(retireUnit({ current: O.some(record), me: first, now: start, id: "lane" }))
    expect(A.isReadonlyArrayEmpty(retired.register)).toBe(true)
    const outcome = retireUnit({ current: O.some(retired), me: first, now: start, id: "lane" })
    expect(RoleFinding.guards.NoSuchUnit(refusal(outcome))).toBe(true)
  })

  it("converting moves a unit to a thread, keeps what was not given, and marks the contact", () => {
    const later = at("2026-12-10T06:40:00Z")
    const converted = won(
      convertUnit({
        current: O.some(withLane()),
        me: first,
        now: later,
        change: {
          id: "lane",
          kind: O.some("thread"),
          address: O.some("thread-c"),
          machine: O.none(),
          state: O.none(),
          waitsOn: O.none(),
          orphanPlan: O.none()
        }
      })
    )
    const unit = A.head(converted.register)
    expect(O.map(unit, (row) => row.kind)).toStrictEqual(O.some("thread"))
    expect(O.map(unit, (row) => row.address)).toStrictEqual(O.some("thread-c"))
    expect(O.map(unit, (row) => row.machine)).toStrictEqual(O.some("tbk-worker"))
    expect(O.map(unit, (row) => row.orphanPlan)).toStrictEqual(plan)
    expect(O.map(unit, (row) => DateTime.formatIso(row.lastContact))).toStrictEqual(O.some("2026-12-10T06:40:00.000Z"))
  })

  it("a handover and a lapsed claim carry the register forward whole", () => {
    const record = withLane()
    const named = successor({ thread: "thread-b", machine: "tbk-worker" })
    const handed = won(handover({ current: O.some(record), me: first, now: start, to: named }))
    expect(A.map(handed.register, (unit) => unit.id)).toStrictEqual(["lane"])
    const taken = won(claim({ current: O.some(record), me: second, now: at("2026-12-10T07:00:00Z") }))
    expect(A.map(taken.register, (unit) => unit.id)).toStrictEqual(["lane"])
  })

  it("listing says the record is empty, the register is empty, or each unit", () => {
    expect(A.map(listUnits(O.none()), (finding) => RoleFinding.guards.Empty(finding))).toStrictEqual([true])
    const record = won(claim({ current: O.none(), me: first, now: start }))
    expect(A.map(listUnits(O.some(record)), (finding) => RoleFinding.guards.RegisterEmpty(finding))).toStrictEqual([
      true
    ])
    expect(A.map(listUnits(O.some(withLane())), (finding) => RoleFinding.guards.UnitListed(finding))).toStrictEqual([
      true
    ])
  })

  it("the register's free text refuses a web address, a host address and a token", () => {
    expect(RegisterText.is("the import screen's tests")).toBe(true)
    expect(RegisterText.is("see https://example.test/run")).toBe(false)
    expect(RegisterText.is("the job on 10.0.0.5")).toBe(false)
    expect(RegisterText.is("token ghp_abcdefgh12345678")).toBe(false)
    expect(RegisterText.is(" untrimmed")).toBe(false)
  })

  it.effect(
    "a record written before the register existed reads with an empty register, and a unit round-trips",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const record = won(claim({ current: O.none(), me: first, now: start }))
      const text = yield* RoleRecord.FromJson.encodeEffect(record)
      const before = Str.replace(',"register":[]', "")(text)
      expect(Str.includes("register")(before)).toBe(false)
      const old = yield* RoleRecord.FromJson.decodeEffect(before)
      expect(A.isReadonlyArrayEmpty(old.register)).toBe(true)
      const withUnit = yield* RoleRecord.FromJson.encodeEffect(withLane())
      const back = yield* RoleRecord.FromJson.decodeEffect(withUnit)
      expect(A.map(back.register, (unit) => unit.id)).toStrictEqual(["lane"])
      expect(O.map(A.head(back.register), (unit) => unit.waitsOn)).toStrictEqual(O.some(O.none()))
    })
  )
})

/** A pull request's body: a line of text, then the footer naming `owner` as `pr open` renders it. */
const bodyNaming = Effect.fnUntraced(function* (owner: RoleHolder): Effect.fn.Return<string, S.SchemaError> {
  const footer = yield* renderFooter(footerNaming(owner))
  return `What changed.\n\n${footer}`
})

/** The text of each line a route prints. */
const routeTexts = (findings: ReadonlyArray<RouteFinding>): ReadonlyArray<string> =>
  A.map(findings, (finding) => routeSentence(finding).text)

/** Whether the finding at `index` is of the case `guard` tests. */
const foundAt = (found: {
  readonly findings: ReadonlyArray<RouteFinding>
  readonly index: number
  readonly guard: (finding: RouteFinding) => boolean
}): boolean => O.exists(A.get(found.findings, found.index), found.guard)

/** A record held by the first session whose register holds a thread lane that owns `owns`. */
const withThreadLane = (owns: string): RoleRecord => {
  const record = won(claim({ current: O.none(), me: first, now: start }))
  return won(
    addUnit({
      current: O.some(record),
      me: first,
      now: start,
      unit: { ...draft({ id: "lane", orphanPlan: plan }), kind: "thread", address: "thread-c", owns }
    })
  )
}

/** The route of a pull request whose footer names `owner`, settled by a T3 CLI that answers `find`. */
const settledTexts = Effect.fnUntraced(function* (ask: {
  readonly owner: RoleHolder
  readonly find: ThreadSendShape["find"]
}): Effect.fn.Return<ReadonlyArray<string>, S.SchemaError, Scope.Scope> {
  const body = yield* bodyNaming(ask.owner)
  const built = yield* Layer.build(Layer.mock(ThreadSend)({ find: ask.find }))
  const settled = yield* settledRoute(
    routeOf({ number: 12, place: findFooter(body), record: Result.succeed(O.none()) })
  ).pipe(Effect.provideContext(built))
  return routeTexts(settled)
})

describe("route", () => {
  it.effect(
    "the owner is read from the footer: its thread, its machine from the record, and the call that reaches it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const body = yield* bodyNaming(first)
      const record = won(claim({ current: O.none(), me: first, now: start }))
      const findings = routeOf({ number: 12, place: findFooter(body), record: Result.succeed(O.some(record)) })
      expect(A.length(findings)).toBe(3)
      expect(foundAt({ findings, index: 0, guard: RouteFinding.guards.FromFooter })).toBe(true)
      expect(foundAt({ findings, index: 1, guard: RouteFinding.guards.Owner })).toBe(true)
      expect(foundAt({ findings, index: 2, guard: RouteFinding.guards.Reach })).toBe(true)
      const texts = routeTexts(findings)
      expect(A.get(texts, 0)).toStrictEqual(O.some("#12: the owner is read from its provenance footer."))
      expect(O.exists(A.get(texts, 1), Str.includes("T3 thread thread-a"))).toBe(true)
      expect(O.exists(A.get(texts, 1), Str.includes("on DankStation"))).toBe(true)
      expect(O.exists(A.get(texts, 2), Str.includes('t3_thread_send({ threadId: "thread-a", message: "..." })'))).toBe(
        true
      )
      expect(O.exists(A.get(texts, 2), Str.includes('t3 thread send thread-a "..."'))).toBe(true)
    })
  )

  it.effect(
    "a footer that names a helper reaches the helper's thread while it can be found",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
      const texts = yield* settledTexts({ owner: withHelper, find: () => Effect.void })
      expect(A.length(texts)).toBe(3)
      expect(
        O.exists(A.get(texts, 1), Str.includes('T3 thread thread-a, its helper "The lane", thread thread-child'))
      ).toBe(true)
      expect(O.exists(A.get(texts, 2), Str.includes('threadId: "thread-child"'))).toBe(true)
    }, Effect.scoped)
  )

  it.effect(
    "a helper that cannot be found gives way to the root thread, and the route says so",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
      const all = yield* settledTexts({ owner: withHelper, find: archivedOnly(["thread-child"]) })
      const texts = A.drop(all, 2)
      expect(A.get(texts, 0)).toStrictEqual(
        O.some(
          "The helper's thread thread-child did this work and could not be found (the thread is archived), so the root thread thread-a answers for it."
        )
      )
      expect(O.exists(A.get(texts, 1), Str.includes('threadId: "thread-a"'))).toBe(true)
      expect(A.length(texts)).toBe(2)
    }, Effect.scoped)
  )

  it.effect(
    "a helper and a root that are both gone leave no thread to reach, and the route says so of each",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
      const all = yield* settledTexts({ owner: withHelper, find: archivedOnly(["thread-child", "thread-a"]) })
      expect(A.drop(all, 2)).toStrictEqual([
        "The thread thread-child could not be found (the thread is archived), so no message goes to it.",
        "The thread thread-a could not be found (the thread is archived), so no message goes to it."
      ])
    }, Effect.scoped)
  )

  it.effect(
    "a helper that could not be read stays one to reach when its root is gone, and gives way to a root that is there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
      const findWith =
        (gone: ReadonlyArray<string>): ThreadSendShape["find"] =>
        (threadId) =>
          threadId === "thread-child"
            ? Effect.fail(ThreadSendFailed.make({ said: "no answer" }))
            : archivedOnly(gone)(threadId)
      const alone = yield* settledTexts({ owner: withHelper, find: findWith(["thread-a"]) }).pipe(Effect.map(A.drop(2)))
      expect(O.exists(A.get(alone, 0), Str.includes('threadId: "thread-child"'))).toBe(true)
      expect(A.get(alone, 1)).toStrictEqual(
        O.some("The thread thread-a could not be found (the thread is archived), so no message goes to it.")
      )
      const rooted = yield* settledTexts({ owner: withHelper, find: findWith([]) }).pipe(Effect.map(A.drop(2)))
      expect(O.exists(A.get(rooted, 0), Str.includes("could not be found (no answer), so the root thread"))).toBe(true)
      expect(O.exists(A.get(rooted, 1), Str.includes('threadId: "thread-a"'))).toBe(true)
    }, Effect.scoped)
  )

  it.effect(
    "a footer's own thread that is archived is said to be gone, and one that could not be read stays to reach",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
      const gone = yield* settledTexts({ owner: first, find: archivedOnly(["thread-a"]) })
      expect(A.drop(gone, 2)).toStrictEqual([
        "The thread thread-a could not be found (the thread is archived), so no message goes to it."
      ])
      const unread = yield* settledTexts({
        owner: first,
        find: () => Effect.fail(ThreadSendFailed.make({ said: "no answer" }))
      })
      expect(O.exists(A.get(unread, 2), Str.includes('threadId: "thread-a"'))).toBe(true)
    }, Effect.scoped)
  )

  it.effect(
    "an older footer that names a helper's thread as if it were the root still routes, and says its root is not known",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
      const child = "thread:delegated-task:invented"
      const texts = yield* settledTexts({
        owner: holder({ threadId: child, machine: "DankStation" }),
        find: () => Effect.void
      })
      expect(A.length(texts)).toBe(4)
      expect(O.exists(A.get(texts, 1), Str.includes(`${child}, a helper whose root thread is not known`))).toBe(true)
      expect(O.exists(A.get(texts, 2), Str.includes("its root thread was not known when the footer was written"))).toBe(
        true
      )
      expect(O.exists(A.get(texts, 3), Str.includes(`threadId: "${child}"`))).toBe(true)
    }, Effect.scoped)
  )

  it.effect(
    "a footer read without the record says the machine is not recorded, and the record's failure does not stop it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const body = yield* bodyNaming(second)
      const findings = routeOf({ number: 12, place: findFooter(body), record: Result.fail("origin unreachable") })
      expect(foundAt({ findings, index: 0, guard: RouteFinding.guards.FromFooter })).toBe(true)
      expect(O.exists(A.get(routeTexts(findings), 1), Str.includes("machine not recorded"))).toBe(true)
    })
  )

  it.effect(
    "a footer session with no T3 thread is said to have none, and no thread call is printed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const codex = RoleHolder.make({
        session: SessionFacts.make({
          threadId: O.none(),
          sessionId: O.some("codex-session-9"),
          threadTitle: O.none(),
          sessionName: O.some("A Codex lane"),
          harness: "Codex",
          entrypoint: O.some("codex-exec"),
          model: O.some("gpt-6.2-sol")
        }),
        machine: "tbk-worker"
      })
      const body = yield* bodyNaming(codex)
      const findings = routeOf({ number: 12, place: findFooter(body), record: Result.succeed(O.none()) })
      expect(A.length(findings)).toBe(2)
      expect(A.some(findings, RouteFinding.guards.Reach)).toBe(false)
      const owner = A.get(routeTexts(findings), 1)
      expect(O.exists(owner, Str.includes("the footer names no T3 thread"))).toBe(true)
      expect(O.exists(owner, Str.includes("Codex thread codex-session-9"))).toBe(true)
    })
  )

  it("a pull request without a footer falls back to the register, says so, and reaches a thread unit", () => {
    const findings = routeOf({
      number: 12,
      place: findFooter("A body written by hand."),
      record: Result.succeed(O.some(withThreadLane("the lane behind #12")))
    })
    expect(A.length(findings)).toBe(3)
    expect(foundAt({ findings, index: 0, guard: RouteFinding.guards.FromRegister })).toBe(true)
    expect(foundAt({ findings, index: 1, guard: RouteFinding.guards.Unit })).toBe(true)
    const texts = routeTexts(findings)
    expect(
      O.exists(A.get(texts, 0), Str.includes("it has no provenance footer, so the owner is read from the register"))
    ).toBe(true)
    expect(O.exists(A.get(texts, 2), Str.includes('t3_thread_send({ threadId: "thread-c"'))).toBe(true)
  })

  it("a register unit that owns another number is not the owner, and no owner is said on standard error", () => {
    const findings = routeOf({
      number: 12,
      place: findFooter("A body written by hand."),
      record: Result.succeed(O.some(withThreadLane("the lane behind #123")))
    })
    expect(A.length(findings)).toBe(1)
    expect(foundAt({ findings, index: 0, guard: RouteFinding.guards.NoOwner })).toBe(true)
    const said = A.head(A.map(findings, routeSentence))
    expect(O.exists(said, (printed) => Str.includes("no owner found")(printed.text))).toBe(true)
    expect(O.map(said, (printed) => printed.to)).toStrictEqual(O.some("Err"))
  })

  it("an empty record and an unreadable one are each said, with the footer's lack", () => {
    const empty = routeOf({ number: 12, place: O.none(), record: Result.succeed(O.none()) })
    expect(foundAt({ findings: empty, index: 0, guard: RouteFinding.guards.NoOwner })).toBe(true)
    const unreadable = routeOf({ number: 12, place: O.none(), record: Result.fail("origin unreachable") })
    expect(foundAt({ findings: unreadable, index: 0, guard: RouteFinding.guards.RegisterUnreadable })).toBe(true)
    expect(O.exists(A.head(routeTexts(unreadable)), Str.includes("origin unreachable"))).toBe(true)
  })
})
