/**
 * What a list of refused sessions refuses, and how two readings of one list come together. A refusal is for good: no
 * rule here takes an entry off a list.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { GitHubLogin, Harness, MachineName } from "@beep/agent-record-model/Common"

import type { RefusedSession } from "./RefusedSessions.schema.ts"
import { RefusalHold, RefusedSessions } from "./RefusedSessions.schema.ts"
import { sessionOf } from "./SessionFile.rules.ts"

/** A file as its harness names it. */
interface HarnessFile {
  readonly harness: Harness
  readonly file: string
}

/** The person and machine that sent a session. */
interface Sender {
  readonly person: GitHubLogin
  readonly machine: MachineName
}

/**
 * The sessions that a rebuild leaves out. The sender is missing where an erase was not told it.
 *
 * @category models
 */
export interface LeftOut {
  readonly entries: ReadonlyArray<{
    readonly harness: Harness
    readonly sessionId: string
    readonly sender?: Sender | undefined
  }>
}

/** A session by its harness alone. The id comes last, since only it can hold a slash. */
const sessionKey = (session: { readonly harness: Harness; readonly sessionId: string }): string =>
  `${session.harness}/${session.sessionId}`

/** A session by the person and machine that sent it. A GitHub login is the same in any case. */
const senderKey = (session: {
  readonly harness: Harness
  readonly sender: Sender
  readonly sessionId: string
}): string => `${Str.toLowerCase(session.sender.person)}/${session.sender.machine}/${sessionKey(session)}`

/**
 * Tell whether a file on this machine belongs to a refused session.
 *
 * **Details**
 *
 * The sender is left out. A machine that was enrolled again under another name still holds the same session.
 *
 * @category predicates
 */
export const refusesFile = (list: LeftOut): ((file: HarnessFile) => boolean) => {
  const refused = HashSet.fromIterable(A.map(list.entries, sessionKey))
  return ({ harness, file }) =>
    O.exists(sessionOf({ harness, file }), (sessionId) => HashSet.has(refused, sessionKey({ harness, sessionId })))
}

/**
 * Tell whether a list names a session, of the sender given or else of anybody.
 *
 * @category predicates
 */
export const namesSession = (
  list: Pick<RefusedSessions, "entries">
): ((session: {
  readonly harness: Harness
  readonly sessionId: string
  readonly sender?: Sender | undefined
}) => boolean) => {
  const listed = HashSet.fromIterable(A.flatMap(list.entries, (entry) => [sessionKey(entry), senderKey(entry)]))
  return ({ sender, ...session }) =>
    HashSet.has(listed, sender === undefined ? sessionKey(session) : senderKey({ ...session, sender }))
}

/**
 * Tell whether stored evidence belongs to a refused session of the same sender.
 *
 * **Details**
 *
 * The store knows who sent each segment, so another machine's session with the same id stays. An entry without a sender
 * refuses no segment for the same reason.
 *
 * @category predicates
 */
export const refusesEvidence = (list: LeftOut): ((segment: HarnessFile & { readonly sender: Sender }) => boolean) => {
  const refused = HashSet.fromIterable(
    A.flatMap(list.entries, ({ sender, ...session }) =>
      sender === undefined ? [] : [senderKey({ ...session, sender })]
    )
  )
  return ({ harness, file, sender }) =>
    O.exists(sessionOf({ harness, file }), (sessionId) =>
      HashSet.has(refused, senderKey({ harness, sender, sessionId }))
    )
}

/**
 * Each refused session as one text, for a query that has to leave them all out.
 *
 * **Details**
 *
 * A row's own text is its sender's person in lower case, its sender's machine, its harness and its session's id, with a
 * slash between them.
 *
 * @see {@link refusesEvidence} for the same rule on one segment
 * @see {@link refusedSources} for the sessions that a line was copied from
 * @category getters
 */
export const refusedKeys = (list: Pick<RefusedSessions, "entries">): ReadonlyArray<string> =>
  A.map(list.entries, senderKey)

/**
 * Each refused session as one text, whoever sent it: its harness and its id, with a slash between them.
 *
 * **When to use**
 *
 * Use it for the session that a line was copied from. A copy names no sender.
 *
 * @see {@link refusedKeys} for a session's own lines
 * @category getters
 */
export const refusedSources = (list: Pick<RefusedSessions, "entries">): ReadonlyArray<string> =>
  A.map(list.entries, sessionKey)

/**
 * The reason why a source could not be read, in general words when the given one names a refused session.
 *
 * **Details**
 *
 * Such a reason quotes a file's path, and a session's path holds its id.
 *
 * @category formatting
 */
export const withoutRefusedName =
  (list: LeftOut): ((reason: string) => string) =>
  (reason) =>
    A.some(list.entries, ({ sessionId }) => Str.includes(sessionId)(reason)) ? "A file could not be read." : reason

/**
 * When the last erase at work ends at the latest, or nothing when none is.
 *
 * @category getters
 */
export const heldUntil = ({
  list,
  now
}: {
  readonly list: Pick<RefusedSessions, "holds">
  readonly now: DateTime.Utc
}): O.Option<DateTime.Utc> =>
  pipe(
    A.map(list.holds, (hold) => hold.until),
    A.filter(DateTime.isGreaterThan(now)),
    A.match({ onEmpty: O.none, onNonEmpty: (ends) => O.some(A.max(ends, DateTime.Order)) })
  )

/**
 * The list just read, with every entry that this machine already knew.
 *
 * **Details**
 *
 * 1Password can answer with an older list for a while. Keeping the entries of both means that an older answer never
 * lets a session back in. The holds come from the list just read alone, or a lifted hold would stay.
 *
 * @category converting
 */
export const withKnown = ({
  read,
  held
}: {
  readonly read: RefusedSessions
  readonly held: Pick<RefusedSessions, "entries">
}): RefusedSessions =>
  RefusedSessions.make({
    writtenAt: read.writtenAt,
    holds: read.holds,
    entries: R.values(R.fromIterableBy([...held.entries, ...read.entries], senderKey))
  })

/**
 * What one erase wants a store's list to show.
 *
 * **Details**
 *
 * `id` names the erase, so that it changes only its own hold. A `hold` runs until `until` when it is written, and one
 * that ends at `enough` or later is left as it is. No `hold` lifts the erase's own.
 *
 * @category models
 */
export interface RefusalChange {
  readonly id: string
  readonly entries: ReadonlyArray<RefusedSession>
  readonly hold: O.Option<{ readonly until: DateTime.Utc; readonly enough: DateTime.Utc }>
}

/**
 * The list just read with an erase's change in it, and with every entry that this machine already knew.
 *
 * **Details**
 *
 * An entry that is there keeps its first `refusedAt`. Another erase's hold is dropped only a day after it ended, since
 * the clock of the machine that wrote it can differ.
 *
 * @category converting
 */
export const withChange = ({
  read,
  known,
  change,
  now
}: {
  readonly read: RefusedSessions
  readonly known: Pick<RefusedSessions, "entries">
  readonly change: RefusalChange
  readonly now: DateTime.Utc
}): RefusedSessions => {
  const dayAgo = DateTime.subtract(now, { days: 1 })
  const others = A.filter(read.holds, ({ id, until }) => id !== change.id && DateTime.isGreaterThan(until, dayAgo))
  const own = O.map(change.hold, ({ until }) => RefusalHold.make({ id: change.id, until }))
  const { entries } = withKnown({ read, held: { entries: [...change.entries, ...known.entries] } })
  return RefusedSessions.make({ writtenAt: now, holds: [...others, ...O.toArray(own)], entries })
}

/**
 * Tell whether a list shows an erase's change, and every entry that this machine already knew.
 *
 * @category predicates
 */
export const showsChange = ({
  list,
  known,
  change
}: {
  readonly list: RefusedSessions
  readonly known: Pick<RefusedSessions, "entries">
  readonly change: RefusalChange
}): boolean => {
  const listed = HashSet.fromIterable(A.map(list.entries, senderKey))
  const own = A.findFirst(list.holds, ({ id }) => id === change.id)
  return (
    A.every([...known.entries, ...change.entries], (entry) => HashSet.has(listed, senderKey(entry))) &&
    O.match(change.hold, {
      onNone: () => O.isNone(own),
      onSome: ({ enough }) => O.exists(own, ({ until }) => DateTime.isGreaterThanOrEqualTo(until, enough))
    })
  )
}
