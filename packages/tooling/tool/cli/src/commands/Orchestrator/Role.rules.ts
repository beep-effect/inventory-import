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

import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Struct from "effect/Struct"

import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { Harness, SessionFacts } from "../Pr/Provenance.schema.ts"
import { RoleFinding, RoleHolder, RoleRecord, defaultSweepMinutes } from "./Role.schema.ts"

/**
 * When a record's lease lapses: twice the sweep's interval after its last renewal.
 *
 * @category combinators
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

/** What names a session: its T3 thread when it runs under T3, else the harness's own session id. */
const keyOf = (holder: RoleHolder): O.Option<string> =>
  O.orElse(holder.session.threadId, () => holder.session.sessionId)

/**
 * Whether two holders are the same session; a holder with no id is the same as nobody.
 *
 * @category predicates
 */
export const sameSession = (pair: { readonly one: RoleHolder; readonly other: RoleHolder }): boolean =>
  O.match(keyOf(pair.one), { onNone: () => false, onSome: (key) => O.contains(keyOf(pair.other), key) })

/**
 * Whether a session can hold the role at all: it has a thread id or a session id.
 *
 * @category predicates
 */
export const isIdentified = (holder: RoleHolder): boolean => O.isSome(keyOf(holder))

/**
 * What `who` says of the record at `now`.
 *
 * @category combinators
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

/** The input of a write: the record as the ref's tip holds it, the session asking, and now. */
type Ask = {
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
    predecessor: O.map(ask.current, (record) => record.holder)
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
 * What a claim writes, or why it is refused. The holder's own claim renews its generation and refreshes what the
 * record says of it, which is how a successor named by a handover fills in its title, harness, model and machine.
 *
 * @category combinators
 */
export const claim = (ask: Ask): Result.Result<RoleRecord, RoleFinding> => {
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

/** The record when `me` holds its current generation, or why `me` may not write it. */
const heldByMe = (ask: Ask): Result.Result<RoleRecord, RoleFinding> =>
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
 * successor holds the next generation from now, with the sweep's interval unchanged.
 *
 * @category combinators
 */
export const handover = (ask: {
  readonly current: O.Option<RoleRecord>
  readonly me: RoleHolder
  readonly now: DateTime.Utc
  readonly to: RoleHolder
}): Result.Result<RoleRecord, RoleFinding> =>
  Result.map(heldByMe(ask), (record) =>
    RoleRecord.make({
      version: 1,
      generation: record.generation + 1,
      holder: ask.to,
      taken: "HandedOver",
      takenAt: ask.now,
      renewedAt: ask.now,
      released: false,
      sweepMinutes: record.sweepMinutes,
      predecessor: O.some(record.holder)
    })
  )

/** A holder in one line: its title, its ids, its harness and model, and its machine. */
const holderWords = (holder: RoleHolder): string => {
  const session = holder.session
  const title = session.threadTitle.pipe(
    O.orElse(() => session.sessionName),
    O.getOrElse(() => "untitled")
  )
  const thread = O.match(session.threadId, { onNone: () => "", onSome: (id) => ` thread ${id}` })
  const own = O.match(session.sessionId, {
    onNone: () => "",
    onSome: (id) => ` ${Harness.harnessOwnName(session.harness)} ${id}`
  })
  const model = O.getOrElse(session.model, () => "model unknown")
  return `"${title}"${thread}${own} (${model}) on ${holder.machine}`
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
    Unidentified: () =>
      err("Refused: this session has neither a T3 thread id nor a harness session id, so it cannot hold the role."),
    StaleTip: () =>
      err("Refused: another session wrote the record first. Run the command again to read the new record."),
    StoreFailed: (failed) => err(`The record could not be read or written: ${failed.said}`)
  })
