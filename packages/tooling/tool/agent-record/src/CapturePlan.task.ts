/**
 * What one run captures of Claude Code: the threads of the person's own store that changed.
 *
 * **Details**
 *
 * A thread of a client, a private one and one to sort stay out, and so does a session whose repository has no name. The
 * one thing not to break: a file is planned with the size and time it had when its session was judged, so the reader can
 * tell what was added since, which nobody judged.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { RepositoryName } from "@beep/agent-record-model/Common"
import type { OwnerList } from "@beep/agent-record-model/Owner"
import { Owner } from "@beep/agent-record-model/Owner"

import type { CaptureLedger } from "./CaptureLedger.schema.ts"
import type { ChosenFile, StandingFile } from "./CapturePlan.rules.ts"
import { lastOfAnyCopy, oneCopyOfEach, repositoryAmong, stampOf } from "./CapturePlan.rules.ts"
import type { CapturedSessions } from "./CapturedSessions.schema.ts"
import { CapturedSession, SessionStamp } from "./CapturedSessions.schema.ts"
import type { FileSeen, SessionSeen } from "./ClaudeThreads.task.ts"
import type { Due } from "./Due.rules.ts"
import { dueAmong } from "./Due.rules.ts"
import type { LocalEnrollment } from "./LocalEnrollment.schema.ts"
import type { MachineThreads } from "./OwnThreads.task.ts"
import { refusesFile } from "./RefusedSessions.rules.ts"
import type { RefusedSessions } from "./RefusedSessions.schema.ts"
import { isBesideParent } from "./SessionFile.rules.ts"
import type { PlacedThread, ThreadPart } from "./Threads.rules.ts"

/**
 * One project folder and the files that a run reads in it
 *
 * @category models
 */
export interface PlannedSource {
  /** The project folder that its captures are kept under. A file can be read from a copy of it in another place. */
  readonly root: string
  readonly repository: RepositoryName
  readonly files: ReadonlyArray<ChosenFile & { readonly session: string }>
}

/**
 * What one run captures of Claude Code, and what it leaves with the reason
 *
 * @category models
 */
export interface CapturePlan extends Omit<Due, "sessions"> {
  /** Every folder of projects that was read. */
  readonly places: ReadonlyArray<string>
  readonly sources: ReadonlyArray<PlannedSource>
  /** The sessions taken, each with its files as they were when it was judged. */
  readonly sessions: ReadonlyArray<CapturedSession>
  /** The repository of each session of the person's own that has one, whether it is taken now or not. */
  readonly repositories: HashMap.HashMap<string, RepositoryName>
  /** The first folder of each session of the person's own whose repository has no name. */
  readonly unnamed: ReadonlyArray<string>
  /** How many sessions captured before wait because nobody knows any more which repository they went under. */
  readonly unplaced: number
  /** How many sessions of the person's own were erased from the store. */
  readonly refused: number
  /** How many sessions of the person's own wait because their files could not be listed. */
  readonly unlisted: number
  /** How many sessions of this machine were captured before and are not taken any more. */
  readonly elsewhere: number
  /** Whether every place could be looked at. What is not taken for lack of that is still due. */
  readonly isLookedAt: boolean
}

/**
 * Plan what one run captures: the threads that go to his own store, that changed since they were captured and that are
 * due.
 *
 * @see {@link dueAmong} for which are due
 * @category programs
 */
export const planCapture = Effect.fn("agents.planCapture")(function* (input: {
  readonly read: Pick<
    MachineThreads,
    "threads" | "gone" | "sessions" | "projects" | "places" | "heldBack" | "others" | "learnt"
  >
  readonly enrollment: LocalEnrollment
  readonly list: OwnerList
  readonly captured: CapturedSessions
  readonly ledger: CaptureLedger
  readonly refused: Pick<RefusedSessions, "entries">
  /** What the runs on this machine captured each session under, for one that nothing was learnt of. */
  readonly under: HashMap.HashMap<string, RepositoryName>
  /** How much one run takes, two GiB where none is given. */
  readonly atMost?: number
}): Effect.fn.Return<CapturePlan, never, Path.Path> {
  const { read, enrollment, list, captured, ledger, refused, under, ...room } = input
  const path = yield* Path.Path
  const places = read.projects
  const seen = HashMap.fromIterable(A.map(read.sessions, (one) => [one.session, one] as const))
  const nameAmong = repositoryAmong({ enrolled: enrollment.repositories, listed: list.repositories })
  const before = HashSet.fromIterable(
    A.map(ledger.entries, ({ file }) => Str.replace(/(?:\.jsonl)?(?:\/.*)?$/, "")(file))
  )
  const learntName = HashMap.fromIterable(
    A.flatMap(read.learnt.sessions, ({ session, repository }) =>
      repository.pipe(
        O.map((name) => [session, name] as const),
        O.toArray
      )
    )
  )
  // Once a line of a session is captured, all that follows goes under the same repository, whatever became of its folder.
  // Where that one is not known, the folder's name of today could be another one and split the session in two.
  const repositoryOf = ({ session, ran }: SessionSeen): O.Option<RepositoryName> =>
    HashSet.has(before, session)
      ? O.firstSomeOf([HashMap.get(learntName, session), HashMap.get(under, session)])
      : nameAmong(ran)
  const refuses = refusesFile(refused)
  const isErased = (session: string) => refuses({ harness: "ClaudeCode", file: `${session}.jsonl` })
  // A sub-agent's file beside its parent's has a name of its own, and only its lines say whose it is.
  const isRefused = ({ session, sameThreadAs }: ThreadPart) =>
    isErased(session) || (isBesideParent(`${session}.jsonl`) && A.some(sameThreadAs, isErased))
  // Without the index nobody knows which sessions also stand in a place that was not read, so none is taken.
  const isIndexRead = O.match(read.others, { onNone: () => true, onSome: (rest) => rest.isIndexRead })
  const isLookedAt = isIndexRead && A.every(read.places, ({ sessions: listing }) => Result.isSuccess(listing))
  const [mine, others] = A.partition(read.threads, (thread) =>
    Owner.guards.Mine(thread.placement.owner) ? Result.succeed(thread) : Result.fail(thread)
  )
  const sessionsIn = A.flatMap(({ parts }: PlacedThread) => A.map(parts, ({ session }) => session))

  const isHeldBack = ({ session }: { readonly session: string }) => HashSet.has(read.heldBack, session)
  const ownThreads = isIndexRead ? mine : []
  const ownParts: ReadonlyArray<ThreadPart> = A.flatMap(ownThreads, ({ parts }: PlacedThread) => parts)
  const own = A.flatMap(
    A.filter(ownParts, (part: ThreadPart) => !isHeldBack(part)),
    (part: ThreadPart) =>
      seen.pipe(
        HashMap.get(part.session),
        O.map((one) => ({ ...one, repository: repositoryOf(one), isRefused: isRefused(part) })),
        O.toArray
      )
  )
  const allowed = A.filter(own, (one) => !one.isRefused)
  const nameless = A.filter(allowed, ({ repository }) => O.isNone(repository))
  const named = A.flatMap(allowed, ({ repository, ...one }) =>
    repository.pipe(
      O.map((name) => ({ ...one, repository: name })),
      O.toArray
    )
  )

  const standing = ({ projects, file, ...one }: FileSeen): StandingFile => {
    const root = path.join(projects, A.headNonEmpty(Str.split(path.relative(projects, file), path.sep)))
    return { ...one, root, file: path.relative(root, file) }
  }
  const described = A.filter(named, ({ isPartUnlisted }) => !isPartUnlisted)
  const ready = HashMap.fromIterable(
    A.map(described, (one) => [one.session, { ...one, files: A.map(one.files, standing) }] as const)
  )
  const stamps = HashMap.map(ready, ({ files }) => SessionStamp.make(stampOf(files)))

  const now = yield* DateTime.now
  const threads = A.flatMap(ownThreads, (thread) =>
    A.match(
      A.filter(thread.parts, ({ session }) => HashMap.has(ready, session)),
      { onEmpty: () => [], onNonEmpty: (parts) => [Struct.assign(thread, { parts })] }
    )
  )
  const { sessions, ...due } = dueAmong({ threads, stamps, captured, now, ...room })
  const taken = A.flatMap(sessions, (session) => ready.pipe(HashMap.get(session), O.toArray))

  const lastOf = lastOfAnyCopy(ledger)
  const stampBefore = HashMap.fromIterable(A.map(captured.sessions, ({ session, stamp }) => [session, stamp] as const))
  const planned = A.flatMap(taken, ({ session, repository, files }) => {
    const changedBefore = stampBefore.pipe(
      HashMap.get(session),
      O.map(({ changedAt }) => changedAt)
    )
    return A.map(oneCopyOfEach({ files, captured: lastOf, changedBefore }), (file) => ({
      ...file,
      session,
      repository
    }))
  })
  const sources = pipe(
    A.groupBy(planned, ({ under, repository }) => `${repository}\n${under}`),
    R.values,
    A.map((files): PlannedSource => ({ root: files[0].under, repository: files[0].repository, files }))
  )
  // A receipt once a day says that this harness was looked at, also when nothing of it had changed. Where a folder could
  // not be listed it was not, and the store's check for quiet days is to find that out.
  const idle = pipe(
    O.all({ root: A.head(places), first: A.head(enrollment.repositories) }),
    O.filter(() => due.isDaily && isLookedAt),
    O.map(({ root, first }): PlannedSource => ({ root, repository: first.repository, files: [] })),
    O.toArray
  )
  const notHis = A.filter(read.gone, ({ owner }) => !Owner.guards.Mine(owner))
  const kept = HashSet.fromIterable([
    ...sessionsIn(others),
    ...A.map(notHis, ({ session }) => session),
    ...read.heldBack
  ])
  return {
    ...due,
    places,
    sources: A.isReadonlyArrayNonEmpty(sources) ? sources : idle,
    sessions: A.flatMap(taken, ({ session }) =>
      stamps.pipe(
        HashMap.get(session),
        O.map((stamp) => CapturedSession.make({ session, stamp })),
        O.toArray
      )
    ),
    repositories: HashMap.fromIterable(A.map(named, ({ session, repository }) => [session, repository] as const)),
    unnamed: A.map(
      A.filter(nameless, ({ session }) => !HashSet.has(before, session)),
      ({ ran }) => O.match(A.head(ran), { onNone: () => "no folder", onSome: ({ folder }) => folder })
    ),
    unplaced: A.countBy(nameless, ({ session }) => HashSet.has(before, session)),
    refused: own.length - allowed.length,
    unlisted: named.length - described.length,
    elsewhere: HashSet.intersection(before, kept).pipe(HashSet.size),
    isLookedAt
  }
})
