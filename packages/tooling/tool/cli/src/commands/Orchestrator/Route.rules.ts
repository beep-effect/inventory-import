/**
 * The rules of `orchestrator route <pr>`, pure over the pull request's body and the role's record: the owner is read
 * from the provenance footer first, and from the register only when the footer names nobody.
 *
 * **Details**
 *
 * Must not break: every route says which source it used, and a thread is named only where the footer or a register
 * row names it. A footer session with no T3 thread is said to have none; no thread is guessed. A session's machine
 * comes from the role's record (its holder, or a register row reached at the session's id) and is otherwise said to
 * be unrecorded, since a footer carries no machine. A footer that names the helper which did the work is reached at the
 * helper, with the root thread beside it for when the helper is gone; the root still owns the pull request. A stamp
 * that could not look its thread up wrote a delegated thread where the root belongs: that thread is a helper's, and
 * its root is said to be unknown.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import type { FooterPlace } from "../Pr/Provenance.rules.ts"
import { readTwin } from "../Pr/Provenance.rules.ts"
import type { PrNumber, Session } from "../Pr/Provenance.schema.ts"
import { Harness, Role } from "../Pr/Provenance.schema.ts"
import { isDelegatedThread, titleOf } from "./Role.rules.ts"
import type { MachineName, RegisterUnit, RoleRecord } from "./Role.schema.ts"
import { RegisterKind } from "./Role.schema.ts"
import { FooterLack, RouteFinding } from "./Route.schema.ts"

/** What names a session: its T3 thread when it has one, else the harness's own id. */
const keyOf = (ids: { readonly threadId: O.Option<string>; readonly sessionId: O.Option<string> }): O.Option<string> =>
  O.orElse(ids.threadId, () => ids.sessionId)

/** The machine the role's record knows a session to run on: the holder's, or that of a register row reached at its id. */
const machineOf = (ask: { readonly session: Session; readonly current: O.Option<RoleRecord> }): O.Option<MachineName> =>
  O.flatMap(keyOf(ask.session), (key) =>
    O.flatMap(ask.current, (record) =>
      O.contains(keyOf(record.holder.session), key)
        ? O.some(record.holder.machine)
        : O.map(
            A.findFirst(record.register, (unit) => Str.Equivalence(unit.address, key)),
            (unit) => unit.machine
          )
    )
  )

/** The sessions a footer names, or why it names none. */
const footerSessions = (place: O.Option<FooterPlace>): Result.Result<A.NonEmptyReadonlyArray<Session>, FooterLack> =>
  O.match(place, {
    onNone: (): Result.Result<A.NonEmptyReadonlyArray<Session>, FooterLack> => Result.fail("Missing"),
    onSome: (found): Result.Result<A.NonEmptyReadonlyArray<Session>, FooterLack> =>
      O.match(readTwin(found), {
        onNone: (): Result.Result<A.NonEmptyReadonlyArray<Session>, FooterLack> => Result.fail("Unreadable"),
        onSome: (footer): Result.Result<A.NonEmptyReadonlyArray<Session>, FooterLack> =>
          A.isReadonlyArrayNonEmpty(footer.sessions) ? Result.succeed(footer.sessions) : Result.fail("NoSession")
      })
  })

/** Whether a register row names the pull request in what it owns, as `#<number>`. */
const namesPull = (ask: { readonly unit: RegisterUnit; readonly number: PrNumber }): boolean =>
  O.isSome(Str.match(new RegExp(`#${ask.number}(?![0-9])`, "u"))(ask.unit.owns))

/** The thread a footer session is reached at: the helper that did the work, else the root; none without a T3 thread. */
const reachOf = (session: Session): O.Option<RouteFinding> =>
  O.match(session.helper, {
    onNone: () => O.map(session.threadId, (threadId) => RouteFinding.cases.Reach.make({ threadId })),
    onSome: (helper) => O.some(RouteFinding.cases.Reach.make({ threadId: helper.threadId, root: session.threadId }))
  })

/** The thread a footer names as a session's root although T3 made it for a helper, so the real root is not known. */
const unrootedThread = (session: Pick<Session, "threadId" | "helper">): O.Option<string> =>
  O.isSome(session.helper) ? O.none() : O.filter(session.threadId, isDelegatedThread)

/** A footer session's lines: who it is and where it runs, then the call that reaches its thread, if it names one. */
const ownerFindings = (ask: {
  readonly session: Session
  readonly current: O.Option<RoleRecord>
}): ReadonlyArray<RouteFinding> =>
  A.flatten([
    [RouteFinding.cases.Owner.make({ session: ask.session, machine: machineOf(ask) })],
    unrootedThread(ask.session).pipe(
      O.map((threadId) => RouteFinding.cases.RootUnknown.make({ threadId })),
      A.fromOption
    ),
    A.fromOption(reachOf(ask.session))
  ])

/** A register row's lines: the unit, then the call that reaches it when it is a T3 thread. */
const unitFindings = (unit: RegisterUnit): ReadonlyArray<RouteFinding> =>
  A.prepend(
    RegisterKind.is.thread(unit.kind) ? A.of(RouteFinding.cases.Reach.make({ threadId: unit.address })) : A.empty(),
    RouteFinding.cases.Unit.make({ unit })
  )

/** The register's answer, when the footer named nobody: the rows that name the pull request, or that none do. */
const fromRegister = (ask: {
  readonly number: PrNumber
  readonly footer: FooterLack
  readonly record: Result.Result<O.Option<RoleRecord>, string>
}): ReadonlyArray<RouteFinding> =>
  Result.match(ask.record, {
    onFailure: (said): ReadonlyArray<RouteFinding> =>
      A.of(RouteFinding.cases.RegisterUnreadable.make({ number: ask.number, footer: ask.footer, said })),
    onSuccess: (current): ReadonlyArray<RouteFinding> => {
      const units = O.match(current, {
        onNone: (): ReadonlyArray<RegisterUnit> => A.empty(),
        onSome: (record) => A.filter(record.register, (unit) => namesPull({ unit, number: ask.number }))
      })
      return A.isReadonlyArrayNonEmpty(units)
        ? A.prepend(
            A.flatMap(units, unitFindings),
            RouteFinding.cases.FromRegister.make({ number: ask.number, footer: ask.footer })
          )
        : A.of(RouteFinding.cases.NoOwner.make({ number: ask.number, footer: ask.footer }))
    }
  })

/**
 * Who owns a pull request, and how to reach each owner: the sessions its provenance footer names, or, when it names
 * none, the register's units whose `owns` names `#<number>`; the first line says which source it was.
 *
 * @category getters
 */
export const routeOf = (ask: {
  readonly number: PrNumber
  readonly place: O.Option<FooterPlace>
  readonly record: Result.Result<O.Option<RoleRecord>, string>
}): ReadonlyArray<RouteFinding> => {
  const current = Result.getOrElse(ask.record, (): O.Option<RoleRecord> => O.none())
  return ask.place.pipe(
    footerSessions,
    Result.match({
      onFailure: (footer) => fromRegister({ number: ask.number, footer, record: ask.record }),
      onSuccess: (sessions): ReadonlyArray<RouteFinding> =>
        A.prepend(
          A.flatMap(sessions, (session) => ownerFindings({ session, current })),
          RouteFinding.cases.FromFooter.make({ number: ask.number })
        )
    })
  )
}

/** Why a footer named no owner, in words. */
const lackWords = FooterLack.match({
  Missing: () => "it has no provenance footer",
  Unreadable: () => "its provenance footer could not be read",
  NoSession: () => "its provenance footer names no session"
})

/**
 * The helper that did a session's work, as words that follow the session's thread; empty when the root did it. A
 * thread that is itself a helper's is said to be one whose root is not known.
 *
 * @category formatting
 */
export const helperWords = (session: Pick<Session, "threadId" | "helper">): string =>
  O.match(session.helper, {
    onNone: () => (O.isSome(unrootedThread(session)) ? ", a helper whose root thread is not known" : ""),
    onSome: (helper) => {
      const title = O.match(helper.title, { onNone: () => "", onSome: (known) => `"${known}", ` })
      return `, its helper ${title}thread ${helper.threadId}`
    }
  })

/**
 * Why a message meant for a helper goes to the root thread.
 *
 * @category formatting
 */
export const helperLostWords = (lost: Extract<RouteFinding, { readonly _tag: "HelperLost" }>): string =>
  `The helper's thread ${lost.threadId} did this work and could not be found (${lost.said}), so the root thread ${lost.root} answers for it.`

/**
 * That a helper's root thread is not known, so nothing stands in for the helper.
 *
 * @category formatting
 */
export const rootUnknownWords = (unknown: Extract<RouteFinding, { readonly _tag: "RootUnknown" }>): string =>
  `The thread ${unknown.threadId} is a helper's, and its root thread was not known when the footer was written, so there is no other thread to turn to.`

/**
 * That a thread is gone and gets no message.
 *
 * @category formatting
 */
export const threadLostWords = (lost: Extract<RouteFinding, { readonly _tag: "ThreadLost" }>): string =>
  `The thread ${lost.threadId} could not be found (${lost.said}), so no message goes to it.`

/** A footer session in one line: its part, title, harness, ids and model, and its machine. */
const ownerWords = (owner: { readonly session: Session; readonly machine: O.Option<MachineName> }): string => {
  const session = owner.session
  const title = titleOf(session)
  const thread = O.match(session.threadId, {
    onNone: () => "the footer names no T3 thread, so there is no thread to send to",
    onSome: (id) => `T3 thread ${id}${helperWords(session)}`
  })
  const own = O.match(session.sessionId, {
    onNone: () => "",
    onSome: (id) => `, ${Harness.harnessOwnName(session.harness)} ${id}`
  })
  const model = O.getOrElse(session.model, () => "model unknown")
  const machine = O.match(owner.machine, {
    onNone: () => "machine not recorded (a footer carries none, and the role's record does not name this session)",
    onSome: (name) => `on ${name}`
  })
  return `${Role.roleWords(session.role)} it: "${title}", ${Harness.harnessWords(session.harness)}${own} (${model}); ${thread}; ${machine}.`
}

/** A register row in one line: its name, kind, address and machine, where it stands, and its orphan plan. */
const unitWords = (unit: RegisterUnit): string => {
  const reached = RegisterKind.is.thread(unit.kind)
    ? `T3 thread ${unit.address}`
    : `${unit.kind} ${unit.address}, not a T3 thread, so no thread call reaches it`
  return `Unit ${unit.id}: ${reached}, on ${unit.machine}, ${unit.state}; owns ${unit.owns}; last heard from ${DateTime.formatIso(unit.lastContact)}; if nobody can reach it: ${unit.orphanPlan}.`
}

/**
 * The line each finding of a route prints; a route that found no owner goes to standard error.
 *
 * @category formatting
 */
export const routeSentence = (finding: RouteFinding): Line =>
  RouteFinding.match(finding, {
    FromFooter: (from) => out(`#${from.number}: the owner is read from its provenance footer.`),
    FromRegister: (from) =>
      out(
        `#${from.number}: ${lackWords(from.footer)}, so the owner is read from the register: the units whose owns names #${from.number}.`
      ),
    Owner: (owner) => out(ownerWords(owner)),
    Unit: (found) => out(unitWords(found.unit)),
    Reach: (reach) =>
      out(
        `Reach it: t3_thread_send({ threadId: "${reach.threadId}", message: "..." }), or from a shell: t3 thread send ${reach.threadId} "..."`
      ),
    HelperLost: (lost) => out(helperLostWords(lost)),
    RootUnknown: (unknown) => out(rootUnknownWords(unknown)),
    ThreadLost: (lost) => out(threadLostWords(lost)),
    NoOwner: (none) =>
      err(
        `#${none.number}: no owner found. ${Str.capitalize(lackWords(none.footer))}, and no unit in the register names #${none.number} in what it owns.`
      ),
    RegisterUnreadable: (failed) =>
      err(
        `#${failed.number}: ${lackWords(failed.footer)}, and the role's record could not be read to look in the register: ${failed.said}`
      )
  })
