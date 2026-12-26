/**
 * The rules of the orchestrator's wake, pure over the record, the sweep and the clone: whom a sweep is sent to, the
 * message the holder reads, the lines a delivery prints, the unit files of the sweep's and the tell's timers, and how
 * a file on disk compares with them.
 *
 * **Details**
 *
 * Must not break: a sweep is sent only to the T3 thread of a generation that is held now, neither released nor lapsed;
 * a record that names no thread is said, never guessed. The message's first line names what it is, so the holder
 * knows a timer sent it, and it says the send renewed nothing. A sweep is kept back only while it says what the last
 * one sent said and the lease outlasts the timer's next firing: the holder renews when it is woken, so a silence that
 * ran into the lapse would start a successor beside a holder that is still there.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { isLapsed, lapsesAt, titleOf } from "./Role.rules.ts"
import type { RoleHolder, RoleRecord } from "./Role.schema.ts"
import { successorLine } from "./Successor.rules.ts"
import { sweepLines } from "./Sweep.rules.ts"
import { OrchestratorSweep } from "./Sweep.schema.ts"
import { tellService, tellUnit } from "./Tell.schema.ts"
import type { OrchestratorDelivery, TimerSetting } from "./Wake.schema.ts"
import {
  SweepDelivery,
  SweepTarget,
  SweptEntry,
  TimerFileState,
  TimerName,
  TimerUnitFile,
  timerService,
  timerUnit
} from "./Wake.schema.ts"

/**
 * Whom a sweep is sent to: the holder of the current generation, by its T3 thread; or why nobody is.
 *
 * **Details**
 *
 * An empty record is `NoHolder`, a released one `Released`, a lease past its lapse `Lapsed`, and a held generation
 * whose holder has no T3 thread `NoThread`.
 *
 * @category getters
 */
export const deliveryOf = (ask: {
  readonly current: O.Option<RoleRecord>
  readonly now: DateTime.Utc
}): Result.Result<SweepTarget, SweepDelivery> =>
  O.match(ask.current, {
    onNone: () => Result.fail(SweepDelivery.cases.NoHolder.make({})),
    onSome: (record) =>
      record.released
        ? Result.fail(SweepDelivery.cases.Released.make({ generation: record.generation, holder: record.holder }))
        : isLapsed({ record, now: ask.now })
          ? Result.fail(
              SweepDelivery.cases.Lapsed.make({
                generation: record.generation,
                holder: record.holder,
                lapsedAt: lapsesAt(record)
              })
            )
          : O.match(record.holder.session.threadId, {
              onNone: () =>
                Result.fail(
                  SweepDelivery.cases.NoThread.make({ generation: record.generation, holder: record.holder })
                ),
              onSome: (threadId) =>
                Result.succeed(
                  SweepTarget.make({ generation: record.generation, threadId, machine: record.holder.machine })
                )
            })
  })

/**
 * The text the holder's thread receives: a first line naming the sweep and its instant, a line saying who sent it and
 * that it renewed nothing, then the sweep's lines.
 *
 * @category formatting
 */
export const deliveryMessage = (ask: { readonly report: OrchestratorSweep; readonly target: SweepTarget }): string =>
  A.join(
    A.flatten([
      [
        `Orchestrator sweep ${DateTime.formatIso(ask.report.at)}`,
        `Sent by \`bun run beep orchestrator sweep --deliver\` to the holder of generation ${ask.target.generation}. It renews nothing: renew with \`bun run beep orchestrator renew\`.`,
        ""
      ],
      A.map(sweepLines(ask.report), (line) => line.text)
    ]),
    "\n"
  )

/** Minutes the lease must outlast the next sweep by, since a timer fires late and a woken holder needs time to renew. */
const wakeMarginMinutes = 5

/** Minutes between two firings of the sweep's timer: the installed unit's own, whatever interval a record names. */
const sweepTimerMinutes = 30

/** Any instant, the same for every sweep: what a sweep says is compared without when it was read. */
const noInstant = DateTime.makeUnsafe(0)

/**
 * A sweep as the record of the last one sent keeps it: whom it goes to, when, and its lines without their instant.
 *
 * @category constructors
 */
export const sweptOf = (ask: {
  readonly report: OrchestratorSweep
  readonly target: SweepTarget
  readonly now: DateTime.Utc
}): SweptEntry =>
  SweptEntry.make({
    generation: ask.target.generation,
    threadId: ask.target.threadId,
    sentAt: ask.now,
    said: A.join(
      A.map(sweepLines(OrchestratorSweep.make(Struct.assign(ask.report, { at: noInstant }))), (line) => line.text),
      "\n"
    )
  })

/** Whether the holder's lease still stands when the timer next fires, with time left to renew. */
const outlastsNextSweep = (ask: { readonly record: RoleRecord; readonly now: DateTime.Utc }): boolean =>
  DateTime.isGreaterThan(
    lapsesAt(ask.record),
    DateTime.add(ask.now, { minutes: sweepTimerMinutes + wakeMarginMinutes })
  )

/**
 * The last delivery, when it already told this holder what this sweep says and the holder need not be woken to renew;
 * none when the sweep is to be sent.
 *
 * @category getters
 */
export const alreadySaid = (ask: {
  readonly last: O.Option<SweptEntry>
  readonly swept: SweptEntry
  readonly record: O.Option<RoleRecord>
}): O.Option<SweptEntry> =>
  O.filter(
    ask.last,
    (last) =>
      last.generation === ask.swept.generation &&
      Str.Equivalence(last.threadId, ask.swept.threadId) &&
      Str.Equivalence(last.said, ask.swept.said) &&
      O.exists(ask.record, (record) => outlastsNextSweep({ record, now: ask.swept.sentAt }))
  )

/** A holder in a few words: its session's title and its machine. */
const holderWords = (holder: RoleHolder): string => `"${titleOf(holder.session)}" on ${holder.machine}`

/**
 * The line a delivery prints; a delivery that should have reached the holder and did not goes to standard error.
 *
 * @category formatting
 */
export const deliveryLine = (delivery: SweepDelivery): Line =>
  SweepDelivery.match(delivery, {
    Sent: (sent) =>
      out(
        `Sent the sweep to thread ${sent.threadId} on ${sent.machine}, the holder of generation ${sent.generation}. Nothing was renewed.`
      ),
    Unchanged: (same) =>
      out(
        `Not sent: nothing changed since the sweep of ${DateTime.formatIso(same.sentAt)}, which thread ${same.threadId} on ${same.machine}, the holder of generation ${same.generation}, was sent; its lease outlasts the next sweep.`
      ),
    NoHolder: () => out("Not sent: the record is empty, so no session holds the orchestrator role."),
    Released: (released) =>
      out(
        `Not sent: generation ${released.generation} was released by ${holderWords(released.holder)}, so nobody holds the role.`
      ),
    Lapsed: (lapsed) =>
      out(
        `Not sent: generation ${lapsed.generation}'s lease lapsed at ${DateTime.formatIso(lapsed.lapsedAt)}; it was held by ${holderWords(lapsed.holder)}. Any session may claim the next generation, and a successor thread is started to.`
      ),
    NoThread: (held) =>
      err(
        `Not sent: generation ${held.generation} is held by ${holderWords(held.holder)}, whose record names no T3 thread to send to.`
      ),
    RecordUnread: (unread) => err(`Not sent: the role's record could not be read: ${unread.said}`),
    SendFailed: (failed) =>
      err(
        `Not sent: the T3 CLI could not deliver the sweep to thread ${failed.threadId} on ${failed.machine} (generation ${failed.generation}): ${failed.said}`
      )
  })

/**
 * The lines `sweep --deliver` prints: the sweep's own, then what became of its delivery, then, on standard error, why a
 * sweep that was sent could not be recorded, then, when the lease had lapsed, what became of filling it.
 *
 * @category formatting
 */
export const deliveryLines = (done: OrchestratorDelivery): ReadonlyArray<Line> =>
  A.flatten([
    sweepLines(done.report),
    [deliveryLine(done.delivery)],
    done.unrecorded.pipe(
      A.fromOption,
      A.map((said) => err(`The sweep was sent but could not be recorded, so the same one may be sent again: ${said}`))
    ),
    done.successor.pipe(A.fromOption, A.map(successorLine))
  ])

/** A value inside a unit file: `%` doubled, since systemd reads `%` as a specifier. */
const specifierSafe = (text: string): string => Str.replaceAll(text, "%", "%%")

/** A value inside a quoted `Environment=` assignment: backslashes and quotes escaped, `%` doubled. */
const quotedValue = (text: string): string =>
  pipe(text, Str.replaceAll("\\", "\\\\"), Str.replaceAll('"', '\\"'), specifierSafe)

/**
 * What one timer's pair of unit files says: the command its service runs, any more lines of its `[Service]`, and when
 * its timer starts it.
 */
type UnitPair = {
  readonly service: string
  readonly serviceDescription: string
  readonly serviceLines: ReadonlyArray<string>
  readonly command: string
  readonly timer: string
  readonly timerDescription: string
  readonly timerLines: ReadonlyArray<string>
}

/** A service that runs one `bun run beep` command once in the clone, and the timer that starts it. */
const unitPair = (ask: { readonly setting: TimerSetting; readonly pair: UnitPair }): ReadonlyArray<TimerUnitFile> => {
  const service = A.flatten([
    [
      "[Unit]",
      `Description=${ask.pair.serviceDescription}`,
      "",
      "[Service]",
      "Type=oneshot",
      `WorkingDirectory=${specifierSafe(ask.setting.root)}`,
      'Environment="PATH=%h/.local/share/mise/shims:%h/.local/bin:/usr/local/bin:/usr/bin:/bin"'
    ],
    ask.pair.serviceLines,
    ask.setting.t3Cli.pipe(
      A.fromOption,
      A.map((cli) => `Environment="T3CODE_CLI_PATH=${quotedValue(cli)}"`)
    ),
    [`ExecStart=/usr/bin/env bun run beep ${ask.pair.command}`, ""]
  ])
  const timer = A.flatten([
    ["[Unit]", `Description=${ask.pair.timerDescription}`, "", "[Timer]"],
    ask.pair.timerLines,
    [`Unit=${ask.pair.service}`, "", "[Install]", "WantedBy=timers.target", ""]
  ])
  return [
    TimerUnitFile.make({ name: ask.pair.service, text: A.join(service, "\n") }),
    TimerUnitFile.make({ name: ask.pair.timer, text: A.join(timer, "\n") })
  ]
}

/**
 * The sweep's pair: `orchestrator sweep --deliver` every half hour, a firing missed while the machine was off caught up,
 * and a pass stopped after ten minutes.
 */
const sweepPair: UnitPair = {
  service: timerService,
  serviceDescription: "Send the orchestrator sweep to the thread that holds the role",
  serviceLines: ["TimeoutStartSec=10min"],
  command: "orchestrator sweep --deliver",
  timer: timerUnit,
  timerDescription: "Every half hour, send the orchestrator sweep to the role's holder",
  timerLines: [`OnCalendar=*:00/${sweepTimerMinutes}`, "Persistent=true"]
}

/** The tell's pair: `orchestrator tell` at the top of every minute, to the second, a pass stopped after three minutes. */
const tellPair: UnitPair = {
  service: tellService,
  serviceDescription: "Tell the owners of open pull requests the lines their red jobs refused with",
  serviceLines: ["TimeoutStartSec=3min"],
  command: "orchestrator tell",
  timer: tellUnit,
  timerDescription: "Every minute, tell the owners of open pull requests of their red jobs",
  timerLines: ["OnCalendar=*:*:00", "AccuracySec=1s"]
}

/**
 * What a timer's pair of unit files says, by the timer's name.
 *
 * @category getters
 */
export const pairOf: (name: TimerName) => UnitPair = TimerName.match({ sweep: () => sweepPair, tell: () => tellPair })

/**
 * The timers an install is for: the one it was asked for alone, else both.
 *
 * @category getters
 */
export const timersOf: (only: O.Option<TimerName>) => ReadonlyArray<TimerName> = O.match({
  onNone: () => TimerName.literals,
  onSome: (name) => A.of(name)
})

/**
 * What install runs after writing the files: systemd reads them again, and each timer asked for is enabled and started.
 *
 * @category getters
 */
export const installCommands = (names: ReadonlyArray<TimerName>): ReadonlyArray<ReadonlyArray<string>> =>
  A.prepend(
    A.map(names, (name) => ["enable", "--now", pairOf(name).timer]),
    ["daemon-reload"]
  )

/**
 * The lines install ends with: one for each timer it was not asked for, which it leaves as it found it.
 *
 * @category formatting
 */
export const leftLines = (names: ReadonlyArray<TimerName>): ReadonlyArray<Line> =>
  A.map(A.difference(TimerName.literals, names), (name) => out(`${pairOf(name).timer}: not asked for, left as it was.`))

/**
 * Whether a timer is on, in one plain line, from what `systemctl --user show` printed of it; none when it said nothing.
 *
 * @category formatting
 */
export const timerStateLine = (ask: {
  readonly name: TimerName
  readonly shown: ReadonlyArray<string>
}): O.Option<Line> => {
  const pair = pairOf(ask.name)
  const lead = `${pair.timer} ActiveState=`
  return O.map(A.findFirst(ask.shown, Str.startsWith(lead)), (line) =>
    out(
      Str.Equivalence(line, `${lead}active`)
        ? `The ${ask.name} timer is on: it runs \`${pair.command}\`.`
        : `The ${ask.name} timer is off: nothing runs \`${pair.command}\` by itself.`
    )
  )
}

/**
 * The asked timers' systemd user unit files, a service and its timer for each: the sweep's, whose service runs
 * `bun run beep orchestrator sweep --deliver` once in the clone every half hour and catches up a firing missed while
 * the machine was off, then the tell's, whose service runs `bun run beep orchestrator tell` at the top of every minute.
 *
 * **Details**
 *
 * Each service's `PATH` starts with mise's shims (`%h` is the home folder), so `bun` is the clone's pinned one, and
 * `T3CODE_CLI_PATH` is carried over when the installing shell had it. The tell's timer has `AccuracySec=1s`, since
 * systemd otherwise lets a timer fire up to a minute late; a missed firing is not caught up, since the next minute's
 * pass reads the same red jobs. Both services have a `TimeoutStartSec`, three minutes for the tell and ten for the
 * sweep, since a oneshot service has no start timeout and the timer starts no pass while one runs: a pass stuck on a T3
 * or `gh` call that never returns is stopped, and the next firing starts a fresh one, which for the sweep is also what
 * finds a lapsed lease.
 *
 * @category constructors
 */
export const timerFiles = (ask: {
  readonly setting: TimerSetting
  readonly names: ReadonlyArray<TimerName>
}): ReadonlyArray<TimerUnitFile> =>
  A.flatMap(ask.names, (name) => unitPair({ setting: ask.setting, pair: pairOf(name) }))

/**
 * How a unit file on disk compares with the one install would write.
 *
 * @category getters
 */
export const fileStateOf = (ask: {
  readonly wanted: TimerUnitFile
  readonly found: O.Option<string>
}): TimerFileState =>
  O.match(ask.found, {
    onNone: (): TimerFileState => "Missing",
    onSome: (text): TimerFileState => (Str.Equivalence(text, ask.wanted.text) ? "Matches" : "Differs")
  })

/**
 * The line `timer status` prints for one unit file.
 *
 * @category formatting
 */
export const fileStateLine = (ask: { readonly file: string; readonly state: TimerFileState }): Line =>
  TimerFileState.match(ask.state, {
    Missing: () => out(`${ask.file}: missing; \`orchestrator timer install\` writes it.`),
    Matches: () => out(`${ask.file}: as install writes it.`),
    Differs: () =>
      out(`${ask.file}: differs from what install would write; \`orchestrator timer install\` rewrites it.`)
  })
