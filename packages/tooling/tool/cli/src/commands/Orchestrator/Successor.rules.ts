/**
 * The rules of filling a lapsed lease, pure over the record and the instant: whether a successor is already on its
 * way, the register row that records a start, the row once the thread is known, the message and title the successor
 * thread is started with, and the line the sweep prints.
 *
 * **Details**
 *
 * Must not break: a successor row is written only while the record's lease has lapsed, and only when no successor
 * row for the next generation was written less than one sweep's interval ago. Any session may write that row, since
 * a lapsed record has no holder to write it; it changes nothing else of the record, neither the generation nor the
 * holder, so the successor's claim is the ordinary claim of a lapsed lease.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import type { SessionKey } from "../Pr/Provenance.schema.ts"
import { listUnits } from "./Register.rules.ts"
import { isLapsed, lapsesAt, roleSentence } from "./Role.rules.ts"
import type { Generation, MachineName, RegisterText, RegisterUnitId } from "./Role.schema.ts"
import { RegisterUnit, RoleFinding, RoleRecord } from "./Role.schema.ts"
import type { SuccessorAccount } from "./Successor.schema.ts"
import { SuccessorOutcome, ThreadOpening } from "./Successor.schema.ts"

/**
 * Where a successor row says its thread is reached before the T3 CLI has named the thread.
 *
 * @category constants
 */
export const pendingAddress = "pending"

/**
 * The generation a successor claims: the one after the lapsed record's.
 *
 * @category getters
 */
export const successorGeneration = (record: RoleRecord): Generation => record.generation + 1

/**
 * The register row's name of the successor that is to claim a generation.
 *
 * @category constructors
 */
export const successorUnit = (generation: Generation): RegisterUnitId => `orchestrator-successor-${generation}`

/**
 * What a successor row owns, which marks it as the successor that is to claim a generation.
 *
 * @category formatting
 */
export const successorOwns = (generation: Generation): RegisterText =>
  `orchestrator successor for generation ${generation}`

/** Whether a record is lapsed at `now`: held, not released, and past its lease. */
const lapsedNow = (at: { readonly record: RoleRecord; readonly now: DateTime.Utc }): boolean =>
  !at.record.released && isLapsed(at)

/** The register's row of the successor for a generation, by what it owns. */
const successorRowOf = (at: { readonly record: RoleRecord; readonly generation: Generation }): O.Option<RegisterUnit> =>
  A.findFirst(at.record.register, (unit) => Str.Equivalence(unit.owns, successorOwns(at.generation)))

/** The record with the successor's row in place of any row of the same name or the same successor. */
const withSuccessorRow = (at: { readonly record: RoleRecord; readonly row: RegisterUnit }): RoleRecord =>
  RoleRecord.make(
    Struct.assign(at.record, {
      register: A.append(
        A.filter(
          at.record.register,
          (unit) => !Str.Equivalence(unit.id, at.row.id) && !Str.Equivalence(unit.owns, at.row.owns)
        ),
        at.row
      )
    })
  )

/**
 * The record with a successor's start written in its register, or why no start is written: a successor row younger
 * than one sweep's interval is `Waiting`, and a record that is empty, released or held is `NoLongerLapsed`.
 *
 * **Details**
 *
 * The row is a `thread` unit on the machine that starts it, its address `pending` until the thread is known, waiting
 * on the T3 CLI, its last contact now. An older successor row for the same generation is replaced, so a start that
 * never claimed is tried again once a sweep has passed.
 *
 * @category combinators
 */
export const successorRow = (ask: {
  readonly current: O.Option<RoleRecord>
  readonly now: DateTime.Utc
  readonly machine: MachineName
}): Result.Result<RoleRecord, SuccessorOutcome> =>
  ask.current.pipe(
    O.filter((record) => lapsedNow({ record, now: ask.now })),
    O.match({
      onNone: (): Result.Result<RoleRecord, SuccessorOutcome> =>
        Result.fail(SuccessorOutcome.cases.NoLongerLapsed.make({})),
      onSome: (record): Result.Result<RoleRecord, SuccessorOutcome> => {
        const generation = successorGeneration(record)
        const fresh = successorRowOf({ record, generation }).pipe(
          O.filter((unit) =>
            DateTime.isLessThan(ask.now, DateTime.add(unit.lastContact, { minutes: record.sweepMinutes }))
          )
        )
        if (O.isSome(fresh)) {
          return Result.fail(
            SuccessorOutcome.cases.Waiting.make({
              generation,
              unit: fresh.value.id,
              address: fresh.value.address,
              startedAt: fresh.value.lastContact
            })
          )
        }
        return Result.succeed(
          withSuccessorRow({
            record,
            row: RegisterUnit.make({
              id: successorUnit(generation),
              kind: "thread",
              address: pendingAddress,
              machine: ask.machine,
              owns: successorOwns(generation),
              state: "waiting",
              waitsOn: O.some("t3 thread start to name the thread"),
              lastContact: ask.now,
              orphanPlan: `If it never claims, the timer starts another after one sweep; the thread that claims generation ${generation} retires this row`
            })
          })
        )
      }
    })
  )

/**
 * The record with the successor's row naming the thread it was started as, while the lease is still lapsed and the
 * row is still there; none once the successor claimed, or the record moved otherwise.
 *
 * @category combinators
 */
export const successorStarted = (ask: {
  readonly current: O.Option<RoleRecord>
  readonly now: DateTime.Utc
  readonly threadId: SessionKey
}): O.Option<RoleRecord> =>
  ask.current.pipe(
    O.filter((record) => lapsedNow({ record, now: ask.now })),
    O.flatMap((record) =>
      successorRowOf({ record, generation: successorGeneration(record) }).pipe(
        O.map((row) =>
          withSuccessorRow({
            record,
            row: RegisterUnit.make({
              id: row.id,
              kind: row.kind,
              address: ask.threadId,
              machine: row.machine,
              owns: row.owns,
              state: "running",
              waitsOn: O.none(),
              lastContact: ask.now,
              orphanPlan: row.orphanPlan
            })
          })
        )
      )
    )
  )

/**
 * The title of the thread started to claim a generation.
 *
 * @category formatting
 */
export const successorTitle = (generation: Generation): string => `Orchestrator successor (generation ${generation})`

/**
 * The thread a successor is started as: its title, its first message, and its account. The message is `/orchestrate`,
 * then the lapsed record as text (the lapse and its holder, the record's facts, and every row of the register, the
 * successor's own included), then what to do: take over by the skill's take-over procedure, then retire its row.
 *
 * @category constructors
 */
export const successorOpening = (ask: {
  readonly record: RoleRecord
  readonly machine: MachineName
  readonly account: SuccessorAccount
}): ThreadOpening => {
  const record = ask.record
  const generation = successorGeneration(record)
  const lapse = roleSentence(
    RoleFinding.cases.Lapsed.make({ generation: record.generation, holder: record.holder, lapsedAt: lapsesAt(record) })
  )
  const rows = O.some(record).pipe(
    listUnits,
    A.map((finding) => `- ${roleSentence(finding).text}`)
  )
  const message = A.join(
    A.flatten([
      [
        "/orchestrate",
        "",
        `The orchestrator role's lease lapsed, and \`bun run beep orchestrator sweep --deliver\` on ${ask.machine} started this thread to take the role over as generation ${generation}.`,
        "",
        "The lapsed record:",
        `- ${lapse.text}`,
        `- Generation ${record.generation} was taken (${record.taken}) at ${DateTime.formatIso(record.takenAt)} and last renewed at ${DateTime.formatIso(record.renewedAt)}; the sweep runs every ${record.sweepMinutes} minutes.`,
        "",
        "The register:"
      ],
      rows,
      [
        "",
        `Take the role over by the orchestrate skill's take-over procedure: \`bun run beep orchestrator who\`, the send check, \`bun run beep orchestrator claim\`, then the broadcast. Once you hold generation ${generation}, retire your row: \`bun run beep orchestrator register retire --id ${successorUnit(generation)}\`.`
      ]
    ]),
    "\n"
  )
  return ThreadOpening.make({
    title: successorTitle(generation),
    message,
    provider: ask.account.provider,
    option: ask.account.option,
    model: ask.account.model
  })
}

/**
 * The line filling a lapsed lease prints; a start that could not be recorded or made goes to standard error.
 *
 * @category formatting
 */
export const successorLine = (outcome: SuccessorOutcome): Line =>
  SuccessorOutcome.match(outcome, {
    Started: (started) =>
      out(
        `Started thread ${started.threadId} on ${started.machine} to claim generation ${started.generation}; the register's row ${started.unit} names it.`
      ),
    StartedUnrecorded: (started) =>
      out(
        `Started thread ${started.threadId} to claim generation ${started.generation}, but the register's row ${started.unit} still says ${pendingAddress}: ${started.said}`
      ),
    Waiting: (waiting) =>
      out(
        `Started no successor: one was started at ${DateTime.formatIso(waiting.startedAt)} to claim generation ${waiting.generation} (row ${waiting.unit}, thread ${waiting.address}); waiting.`
      ),
    NoLongerLapsed: () =>
      out("Started no successor: the record was claimed or released before the successor's row was written."),
    Raced: (raced) =>
      out(
        `Started no successor for generation ${raced.generation}: another session wrote the record first; the next sweep looks again.`
      ),
    RecordFailed: (failed) =>
      err(`Started no successor: the role's record could not be read or written: ${failed.said}`),
    StartFailed: (failed) =>
      err(
        `The T3 CLI could not start a successor for generation ${failed.generation}; the register's row ${failed.unit} stays ${pendingAddress}, and the timer tries again after one sweep: ${failed.said}`
      )
  })
