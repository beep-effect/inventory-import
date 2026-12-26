/**
 * The rules of the orchestrator role, pure over the record and the instant: who
 * holds it, when its lease lapses, and what a claim, a renewal or a release writes or refuses.
 *
 * **Details**
 *
 * Must not break: the role is never held twice. A claim wins only on an empty record, a released one or a lapsed
 * lease, and is refused with the holder's name otherwise. A renewal or a release by a session that does not hold the
 * current generation is refused, naming who does. A session with neither a thread id nor a session id cannot claim. A
 * handover is the holder's own write of its successor as the next generation, so the successor has a whole lease to
 * claim it in.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { headline } from "../Pr/Provenance.rules.ts"
import type { Footer } from "../Pr/Provenance.schema.ts"
import { Harness, SessionFacts } from "../Pr/Provenance.schema.ts"
import type { RegisterUnit } from "./Role.schema.ts"
import { RoleFinding, RoleHolder, RoleRecord, defaultSweepMinutes } from "./Role.schema.ts"

/**
 * When a record's lease lapses: twice the sweep's interval after its last renewal.
 *
 * @category getters
 */
export const lapsesAt = (record: RoleRecord): DateTime.Utc =>
  DateTime.add(record.renewedAt, { minutes: 2 * record.sweepMinutes })

/**
 * Whether a record's lease has lapsed at `now`.
 *
 * @category predicates
 */
export const isLapsed = (at: { readonly record: RoleRecord; readonly now: DateTime.Utc }): boolean =>
  DateTime.isGreaterThanOrEqualTo(at.now, lapsesAt(at.record))

/** The two ids a session can be named by, as the footer and the record both keep them. */
type SessionIds = {
  readonly threadId: O.Option<string>
  readonly sessionId: O.Option<string>
}

/** What names a session: its T3 thread when it runs under T3, else the harness's own session id. */
const idOf = (ids: SessionIds): O.Option<string> => O.orElse(ids.threadId, () => ids.sessionId)

/** Whether two sessions' ids name the same session; one with no id is the same as nobody. */
const sameIds = (pair: { readonly one: SessionIds; readonly other: SessionIds }): boolean =>
  O.exists(idOf(pair.one), (key) => O.contains(idOf(pair.other), key))

/** What names a holder's session. */
const keyOf = (holder: RoleHolder): O.Option<string> => idOf(holder.session)

/**
 * Whether two holders are the same session; a holder with no id is the same as nobody.
 *
 * @category predicates
 */
export const sameSession = (pair: { readonly one: RoleHolder; readonly other: RoleHolder }): boolean =>
  O.exists(keyOf(pair.one), (key) => O.contains(keyOf(pair.other), key))

/**
 * Whether a session can hold the role at all: it has a thread id or a session id.
 *
 * @category predicates
 */
export const isIdentified = (holder: RoleHolder): boolean => O.isSome(keyOf(holder))

/**
 * What `who` says of the record at `now`.
 *
 * @category getters
 */
export const whoHolds: {
  /**
   * Data-last: supply the instant before the record.
   *
   * **Example** (Reading an empty record)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   * import { whoHolds } from "./Role.rules.ts"
   * import { RoleFinding } from "./Role.schema.ts"
   *
   * RoleFinding.guards.Empty(whoHolds(DateTime.nowUnsafe())(O.none()))
   * // => true
   * ```
   */
  (now: DateTime.Utc): (current: O.Option<RoleRecord>) => RoleFinding
  /**
   * Data-first: supply the record, if any, and the instant together.
   *
   * **Example** (Reading before the first claim)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   * import { whoHolds } from "./Role.rules.ts"
   * import { RoleFinding } from "./Role.schema.ts"
   *
   * RoleFinding.guards.Empty(whoHolds(O.none(), DateTime.nowUnsafe()))
   * // => true
   * ```
   */
  (current: O.Option<RoleRecord>, now: DateTime.Utc): RoleFinding
} = dual(2, (current: O.Option<RoleRecord>, now: DateTime.Utc): RoleFinding =>
  O.match(current, {
    onNone: () => RoleFinding.cases.Empty.make({}),
    onSome: (record) =>
      record.released
        ? RoleFinding.cases.Released.make({ generation: record.generation, holder: record.holder })
        : isLapsed({ record, now })
          ? RoleFinding.cases.Lapsed.make({
              generation: record.generation,
              holder: record.holder,
              lapsedAt: lapsesAt(record)
            })
          : RoleFinding.cases.Held.make({
              generation: record.generation,
              holder: record.holder,
              lapsesAt: lapsesAt(record)
            })
  })
)

/**
 * The input of a write: the record as the ref's tip holds it, the session asking, and now.
 *
 * @category models
 */
export type Ask = {
  readonly current: O.Option<RoleRecord>
  readonly me: RoleHolder
  readonly now: DateTime.Utc
}

/** A new generation held by `me`, counted on from what the record held. */
const nextGeneration: {
  (taken: RoleRecord["taken"]): (ask: Ask) => RoleRecord
  (ask: Ask, taken: RoleRecord["taken"]): RoleRecord
} = dual(2, (ask: Ask, taken: RoleRecord["taken"]): RoleRecord =>
  RoleRecord.make({
    version: 1,
    generation: O.match(ask.current, { onNone: () => 1, onSome: (record) => record.generation + 1 }),
    holder: ask.me,
    taken,
    takenAt: ask.now,
    renewedAt: ask.now,
    released: false,
    sweepMinutes: O.match(ask.current, {
      onNone: () => defaultSweepMinutes,
      onSome: (record) => record.sweepMinutes
    }),
    predecessor: O.map(ask.current, (record) => record.holder),
    register: O.match(ask.current, { onNone: () => [], onSome: (record) => record.register })
  })
)

/** The same generation, renewed by its holder at the instant given, released or not. */
const renewed: {
  (change: { readonly now: DateTime.Utc; readonly released: boolean }): (record: RoleRecord) => RoleRecord
  (record: RoleRecord, change: { readonly now: DateTime.Utc; readonly released: boolean }): RoleRecord
} = dual(2, (record: RoleRecord, change: { readonly now: DateTime.Utc; readonly released: boolean }): RoleRecord =>
  RoleRecord.make(Struct.assign(record, { renewedAt: change.now, released: change.released }))
)

/**
 * T3 assigns this prefix before the parent lookup that provenance uses.
 *
 * @category predicates
 */
export const isDelegatedThread = Str.startsWith("thread:delegated-task:")

/**
 * What a claim writes, or why it is refused. The holder's own claim renews its generation and refreshes what the
 * record says of it, which is how a successor named by a handover fills in its title, harness, model and machine.
 *
 * @category constructors
 */
export const claim = (ask: Ask): Result.Result<RoleRecord, RoleFinding> => {
  if (O.exists(ask.me.session.threadId, isDelegatedThread))
    return Result.fail(RoleFinding.cases.DelegatedThread.make({}))
  if (!isIdentified(ask.me)) return Result.fail(RoleFinding.cases.Unidentified.make({}))
  return O.match(ask.current, {
    onNone: () => Result.succeed(nextGeneration(ask, "Claimed")),
    onSome: (record) =>
      record.released
        ? Result.succeed(nextGeneration(ask, "Claimed"))
        : sameSession({ one: record.holder, other: ask.me })
          ? Result.succeed(
              RoleRecord.make(Struct.assign(record, { holder: ask.me, renewedAt: ask.now, released: false }))
            )
          : isLapsed({ record, now: ask.now })
            ? Result.succeed(nextGeneration(ask, "LeaseLapsed"))
            : Result.fail(
                RoleFinding.cases.HeldByAnother.make({
                  generation: record.generation,
                  holder: record.holder,
                  lapsesAt: lapsesAt(record)
                })
              )
  })
}

/**
 * The record when `me` holds its current generation, or why `me` may not write it: every write but a claim goes
 * through it, so a fenced holder is refused naming who holds the role now.
 *
 * @category combinators
 */
export const heldByMe = (ask: Ask): Result.Result<RoleRecord, RoleFinding> =>
  O.match(ask.current, {
    onNone: () => Result.fail(RoleFinding.cases.Empty.make({})),
    onSome: (record) =>
      !record.released && sameSession({ one: record.holder, other: ask.me })
        ? Result.succeed(record)
        : Result.fail(RoleFinding.cases.NotHolder.make({ generation: record.generation, holder: record.holder }))
  })

/**
 * What a renewal writes, or why it is refused: only the current generation's holder renews.
 *
 * @category combinators
 */
export const renew = (ask: Ask): Result.Result<RoleRecord, RoleFinding> =>
  Result.map(heldByMe(ask), (record) => renewed(record, { now: ask.now, released: false }))

/**
 * What a release writes, or why it is refused: only the current generation's holder lets the role go.
 *
 * @category combinators
 */
export const release = (ask: Ask): Result.Result<RoleRecord, RoleFinding> =>
  Result.map(heldByMe(ask), (record) => renewed(record, { now: ask.now, released: true }))

/**
 * What a write that another session beat says: the rules decide again on the record that landed first, and nothing is
 * written. A claim that lost a race is refused naming the session that won it; a write the rules would still allow
 * says only that the record moved, so the command is run again.
 *
 * @category combinators
 */
export const afterStale = (
  ask: Ask & { readonly decide: (ask: Ask) => Result.Result<RoleRecord, RoleFinding> }
): RoleFinding =>
  Result.match(ask.decide({ current: ask.current, me: ask.me, now: ask.now }), {
    onFailure: (refused) => refused,
    onSuccess: () => RoleFinding.cases.StaleTip.make({})
  })

/**
 * The successor a handover names: its T3 thread and its machine, and nothing else known of it until it claims.
 *
 * @category constructors
 */
export const successor = (named: { readonly thread: string; readonly machine: string }): RoleHolder =>
  RoleHolder.make({
    session: SessionFacts.make({
      threadId: O.some(named.thread),
      sessionId: O.none(),
      threadTitle: O.none(),
      sessionName: O.none(),
      harness: "Unknown",
      entrypoint: O.none(),
      model: O.none()
    }),
    machine: named.machine
  })

/**
 * What a handover writes, or why it is refused: only the current generation's holder hands the role over, and the
 * successor holds the next generation from now, with the sweep's interval and the register unchanged.
 *
 * @category constructors
 */
export const handover = (ask: {
  readonly current: O.Option<RoleRecord>
  readonly me: RoleHolder
  readonly now: DateTime.Utc
  readonly to: RoleHolder
}): Result.Result<RoleRecord, RoleFinding> =>
  O.exists(ask.to.session.threadId, isDelegatedThread)
    ? Result.fail(RoleFinding.cases.DelegatedThread.make({}))
    : Result.map(heldByMe(ask), (record) =>
        RoleRecord.make({
          version: 1,
          generation: record.generation + 1,
          holder: ask.to,
          taken: "HandedOver",
          takenAt: ask.now,
          renewedAt: ask.now,
          released: false,
          sweepMinutes: record.sweepMinutes,
          predecessor: O.some(record.holder),
          register: record.register
        })
      )

/** A holder in one line: its title, its ids, its harness and model, and its machine. */
const holderWords = (holder: RoleHolder): string => `${sessionWords(holder.session)} on ${holder.machine}`

/** What the footer and the record both say of a session: its ids, its titles, its harness and its model. */
type SessionNamed = Pick<SessionFacts, "threadId" | "sessionId" | "threadTitle" | "sessionName" | "harness" | "model">

/**
 * A session's title: its thread's title, else its own name, else "untitled", as a footer line's headline reads it.
 *
 * @category getters
 */
export const titleOf = headline

/** A session in one line: its title, its ids, and its harness and model. */
const sessionWords = (session: SessionNamed): string => {
  const title = titleOf(session)
  const thread = O.match(session.threadId, { onNone: () => "", onSome: (id) => ` thread ${id}` })
  const own = O.match(session.sessionId, {
    onNone: () => "",
    onSome: (id) => ` ${Harness.harnessOwnName(session.harness)} ${id}`
  })
  const model = O.getOrElse(session.model, () => "model unknown")
  return `"${title}"${thread}${own} (${model})`
}

/**
 * Whether the session asking owns a pull request: its footer names it among the sessions that opened or pushed it.
 *
 * @category predicates
 */
export const ownsPull = (ask: { readonly footer: O.Option<Footer>; readonly me: SessionNamed }): boolean =>
  O.exists(ask.footer, (footer) => A.some(footer.sessions, (session) => sameIds({ one: ask.me, other: session })))

/**
 * How a session that opened or pushed a pull request without stamping it becomes its owner: a pull request opened with
 * `gh` carries no footer, and a footer names only the sessions that stamped it.
 */
const stampWords = (me: SessionNamed): string =>
  O.match(idOf(me), {
    onNone: () =>
      "This session has neither a T3 thread nor a harness session id, so no footer can name it: a gate run in a systemd unit needs the session's `T3CODE_THREAD_ID` and `CLAUDE_CODE_SESSION_ID` (or `CODEX_THREAD_ID`) passed with `systemd-run -E`; otherwise the holder merges it.",
    onSome: () =>
      "A session that opened or pushed it without a stamp runs `bun run beep pr open` on its branch, which adds that session to the footer, then merges again."
  })

/**
 * The record under which the session asking holds the orchestrator role now: its own, neither released nor lapsed.
 *
 * @category getters
 */
export const holdsRole = (ask: {
  readonly me: SessionNamed
  readonly current: O.Option<RoleRecord>
  readonly now: DateTime.Utc
}): O.Option<RoleRecord> =>
  O.filter(
    ask.current,
    (record) =>
      !record.released && !isLapsed({ record, now: ask.now }) && sameIds({ one: record.holder.session, other: ask.me })
  )

/**
 * Whether the session asking may merge a pull request it does not own: only while it holds the current generation of
 * the orchestrator role. The leave is that generation; a refusal names the pull request's owners and the role's holder.
 *
 * @category getters
 */
export const mergeLeave = (ask: {
  readonly number: number
  readonly footer: O.Option<Footer>
  readonly me: SessionNamed
  readonly current: O.Option<RoleRecord>
  readonly now: DateTime.Utc
}): Result.Result<number, string> => {
  const holding = holdsRole(ask)
  if (O.isSome(holding)) return Result.succeed(holding.value.generation)
  const owners = O.match(ask.footer, {
    onNone: () => "it has no provenance footer, so it names no owner",
    onSome: (footer) =>
      A.isReadonlyArrayEmpty(footer.sessions)
        ? "its footer names no session"
        : `its footer names ${A.join(A.map(footer.sessions, sessionWords), ", ")}`
  })
  const holder = O.match(ask.current, {
    onNone: () => "no session holds the orchestrator role",
    onSome: (record) =>
      record.released
        ? "the orchestrator role is released"
        : isLapsed({ record, now: ask.now })
          ? `the orchestrator role's lease lapsed (generation ${record.generation}, ${holderWords(record.holder)})`
          : `generation ${record.generation} of the orchestrator role is held by ${holderWords(record.holder)}`
  })
  return Result.fail(
    `Refused: this session, ${sessionWords(ask.me)}, neither owns #${ask.number} nor holds the orchestrator role: ${owners}, and ${holder}. The owner or the holder merges it; a session that should hold the role runs \`bun run beep orchestrator claim\` first. ${stampWords(ask.me)}`
  )
}

/** A register row in one line: its name, kind, address and machine, where it stands, and its orphan plan. */
const unitWords = (unit: RegisterUnit): string => {
  const waits = O.getOrElse(unit.waitsOn, () => "nothing")
  return `${unit.id}: ${unit.kind} ${unit.address} on ${unit.machine}, ${unit.state}; owns ${unit.owns}; waits on ${waits}; last heard from ${DateTime.formatIso(unit.lastContact)}; if nobody can reach it: ${unit.orphanPlan}`
}

/**
 * The line each finding prints; a refusal goes to standard error.
 *
 * @category formatting
 */
export const roleSentence = (finding: RoleFinding): Line =>
  RoleFinding.match(finding, {
    Empty: () =>
      out("No session holds the orchestrator role: the record is empty. Claim it with `orchestrator claim`."),
    Held: (held) =>
      out(
        `Generation ${held.generation} is held by ${holderWords(held.holder)}; its lease lapses at ${DateTime.formatIso(held.lapsesAt)}. Report to that thread.`
      ),
    Lapsed: (lapsed) =>
      out(
        `Generation ${lapsed.generation}'s lease lapsed at ${DateTime.formatIso(lapsed.lapsedAt)}; it was held by ${holderWords(lapsed.holder)}. Any session may claim the next generation.`
      ),
    Released: (released) =>
      out(
        `Generation ${released.generation} was released by ${holderWords(released.holder)}. Any session may claim the next generation.`
      ),
    Claimed: (claimed) =>
      out(
        `Generation ${claimed.generation} is now held by ${holderWords(claimed.holder)}; renew before ${DateTime.formatIso(claimed.lapsesAt)}.`
      ),
    Renewed: (done) =>
      out(`Generation ${done.generation} renewed; its lease lapses at ${DateTime.formatIso(done.lapsesAt)}.`),
    LetGo: (done) => out(`Generation ${done.generation} released; any session may claim the next.`),
    HandedOver: (done) =>
      out(
        `Generation ${done.generation} is handed over to ${holderWords(done.holder)}; it claims to take it, before ${DateTime.formatIso(done.lapsesAt)}.`
      ),
    HeldByAnother: (held) =>
      err(
        `Refused: generation ${held.generation} is held by ${holderWords(held.holder)} until ${DateTime.formatIso(held.lapsesAt)}. Report to that thread, or ask it to hand over.`
      ),
    NotHolder: (held) =>
      err(
        `Refused: this session does not hold the role. Generation ${held.generation} is held by ${holderWords(held.holder)}.`
      ),
    DelegatedThread: () =>
      err("Refused: a delegated T3 thread cannot hold or change the role. Use a top-level thread."),
    Unidentified: () =>
      err("Refused: this session has neither a T3 thread id nor a harness session id, so it cannot hold the role."),
    StaleTip: () =>
      err("Refused: another session wrote the record first. Run the command again to read the new record."),
    StoreFailed: (failed) => err(`The record could not be read or written: ${failed.said}`),
    UnitAdded: (done) => out(`Unit ${done.id} is in the register of generation ${done.generation}.`),
    UnitRetired: (done) => out(`Unit ${done.id} is retired from the register of generation ${done.generation}.`),
    UnitConverted: (done) =>
      out(`Unit ${done.id} is converted; the register of generation ${done.generation} holds where it is reached now.`),
    UnitListed: (listed) => out(unitWords(listed.unit)),
    RegisterEmpty: (empty) =>
      out(`The register of generation ${empty.generation} is empty: no unit outside a pull request is coordinated.`),
    NoOrphanPlan: (refused) =>
      err(
        `Refused: unit ${refused.id} has no orphan plan. A unit's first row says what to do when nobody can reach it: add --orphan-plan "<plan>".`
      ),
    UnitExists: (refused) =>
      err(`Refused: the register already has a unit ${refused.id}. Convert it, or retire it first.`),
    NoSuchUnit: (refused) =>
      err(`Refused: the register has no unit ${refused.id}; \`orchestrator register list\` lists them.`)
  })
