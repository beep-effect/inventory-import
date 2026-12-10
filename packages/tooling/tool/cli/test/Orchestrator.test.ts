/**
 * The orchestrator role's rules: a claim wins only on an empty, released or lapsed
 * record; the holder renews and releases, nobody else does; a lease lapses twice the sweep's interval after its last
 * renewal.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { StaleTip } from "../src/commands/Orchestrator/Role.errors.ts"
import {
  claim,
  handover,
  isLapsed,
  lapsesAt,
  mergeLeave,
  ownsPull,
  release,
  renew,
  successor,
  whoHolds
} from "../src/commands/Orchestrator/Role.rules.ts"
import { RoleFinding, RoleHolder, RoleRecord, RoleTip } from "../src/commands/Orchestrator/Role.schema.ts"
import { RoleStore } from "../src/commands/Orchestrator/RoleStore.service.ts"
import { Footer, Session, SessionFacts } from "../src/commands/Pr/Provenance.schema.ts"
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
