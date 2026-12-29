/**
 * What earlier runs learnt of the sessions, beside what their files show today.
 *
 * **Details**
 *
 * The one thing not to break: a session that lost a file keeps every sign that the file showed, and so does each thread
 * that one of its links leads to. A session whose files are all there is judged by them alone.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import type { OwnerSigns } from "@beep/agent-record-model/Placement"
import { Doubt } from "@beep/agent-record-model/Placement"

import type { HeldVerdicts } from "./HeldVerdicts.rules.ts"
import type { LearntVerdict } from "./Learnt.schema.ts"
import { LearntSession, LearntStarter } from "./Learnt.schema.ts"
import type { WordsMatch } from "./ThreadLinks.rules.ts"
import type { PathOwners } from "./ThreadSigns.rules.ts"
import { Shown, isTelling, knownStanding } from "./ThreadSigns.rules.ts"
import { distinct } from "./WrittenPaths.rules.ts"

/**
 * A session as it stands on this machine now
 *
 * @category models
 */
export interface SessionNow {
  readonly session: string
  readonly files: LearntSession["files"]
  /** Whether every file of it could be read. */
  readonly isRead: boolean
  /** What all its files show together. */
  readonly shown: Shown
  /** How many lines ran in which folder by each file, two copies with the same numbers once. */
  readonly read: LearntSession["read"]
  /** What its own lines tie it to others by: their sessions, the marks of compactions and its first lines. */
  readonly ties: LearntSession["ties"]
}

/**
 * What an earlier run knew of one session and its files no longer tell
 *
 * @category models
 */
export interface Recalled {
  readonly learnt: O.Option<LearntSession>
  /** Whether all its files are there and still show what they did, or nothing was learnt of it. */
  readonly isWhole: boolean
  /** Whether its files are all as large as before, and yet one shows no longer what it did. */
  readonly isReplaced: boolean
  readonly sameThreadAs: ReadonlyArray<string>
  readonly goesOnIn: ReadonlyArray<string>
  readonly startedBy: ReadonlyArray<string>
}

/**
 * What earlier runs learnt, set against what stands on this machine now
 *
 * @category models
 */
export interface Recall {
  readonly of: (session: string) => Recalled
  /** Whether a session lost a file or a sign since it was learnt, or all its files. */
  readonly isLost: (session: string) => boolean
  /** The sessions without any file now. */
  readonly gone: ReadonlyArray<LearntSession>
}

/**
 * What a session showed once, with the repositories that it opened a file of. A client can be listed for those since.
 *
 * @category converting
 */
export const shownBefore = ({ shown, openedIn }: LearntSession): Shown =>
  Shown.make(Struct.assign(shown, { opened: A.dedupe(A.appendAll(shown.opened, openedIn)) }))

/** The doubts that a session's files and its links raise. A look at the list and at the folders raises the others again. */
const isLasting = (doubt: Doubt): boolean => doubt === Doubt.Enum.HalfMissing || doubt === Doubt.Enum.StarterUnknown

/** The doubts that say nothing about a line that is gone. That a file could not be read is over once it can be. */
const isJudgedAnew = (doubt: Doubt): boolean => isLasting(doubt) || doubt === Doubt.Enum.PartUnread

/**
 * Whether the files of a session still show every place, link, server and doubt that they once did.
 *
 * **Details**
 *
 * The harness only adds lines to a transcript, so one that is as large as before and shows less is another file. Which
 * names of clients count, and how a line is read, are the list's and the code's to say. The doubts and the unread lines
 * are compared only while both are the same as then.
 */
const stillShows =
  ({ now, isSameJudge }: { readonly now: SessionNow; readonly isSameJudge: boolean }) =>
  ({ shown: before, ties }: LearntSession): boolean => {
    const { shown } = now
    const isAmong = (texts: ReadonlyArray<string>) => {
      const all = HashSet.fromIterable(texts)
      return (text: string): boolean => HashSet.has(all, text)
    }
    const foldersOf = ({ ran }: Shown) => A.map(ran, ({ folder }) => folder)
    const pairs: ReadonlyArray<readonly [then: ReadonlyArray<string>, today: ReadonlyArray<string>]> = [
      [foldersOf(before), foldersOf(shown)],
      [before.opened, shown.opened],
      [before.named, shown.named],
      [before.servers, shown.servers],
      [ties, now.ties]
    ]
    const isSameText = (): boolean =>
      before.unread <= shown.unread &&
      A.every(before.doubts, (doubt) => isJudgedAnew(doubt) || A.contains(shown.doubts, doubt))
    return A.every(pairs, ([then, today]) => A.every(then, isAmong(today))) && (!isSameJudge || isSameText())
  }

/**
 * Set what was learnt against what stands on this machine now.
 *
 * **Details**
 *
 * A link that came from another session's file is kept when that session lost one, although this one's own are all
 * there.
 *
 * @category getters
 */
export const recallAmong = (input: {
  readonly learnt: ReadonlyArray<LearntSession>
  readonly now: ReadonlyArray<SessionNow>
  /** Whether the list of owners and the code are the ones that it was learnt with. */
  readonly isSameJudge: boolean
}): Recall => {
  const now = HashMap.fromIterable(A.map(input.now, (one) => [one.session, one] as const))
  const learnt = HashMap.fromIterable(A.map(input.learnt, (one) => [one.session, one] as const))
  const isThere = (one: LearntSession): boolean =>
    HashMap.get(now, one.session).pipe(O.exists(({ files, isRead }) => isRead && LearntSession.isWhole(files)(one)))
  const stillShowsAll = (one: LearntSession): boolean =>
    HashMap.get(now, one.session).pipe(
      O.exists((today) => stillShows({ now: today, isSameJudge: input.isSameJudge })(one))
    )
  const sessionsWhere = (isMeant: (one: LearntSession) => boolean) =>
    HashSet.fromIterable(A.map(A.filter(input.learnt, isMeant), ({ session }) => session))
  const replaced = sessionsWhere((one) => isThere(one) && !stillShowsAll(one))
  const lost = HashSet.union(
    replaced,
    sessionsWhere((one) => !isThere(one))
  )
  const isLost = (session: string): boolean => HashSet.has(lost, session)
  return {
    isLost,
    gone: A.filter(input.learnt, ({ session }) => !HashMap.has(now, session)),
    of: (session) => {
      const known = HashMap.get(learnt, session)
      const isKept = (other: string): boolean => other !== session && (isLost(session) || isLost(other))
      const linksOf = (read: (shown: Shown) => ReadonlyArray<string>): ReadonlyArray<string> =>
        A.filter(
          A.flatMap(O.toArray(known), ({ shown }) => read(shown)),
          isKept
        )
      return {
        learnt: known,
        isWhole: !isLost(session),
        isReplaced: HashSet.has(replaced, session),
        sameThreadAs: linksOf((shown) => shown.sameThreadAs),
        goesOnIn: linksOf((shown) => shown.goesOnIn),
        startedBy: linksOf((shown) => shown.startedBy)
      }
    }
  }
}

/**
 * The starter that a session's first message leads to, by today's files and by what was learnt.
 *
 * **Details**
 *
 * A starter that lost a file no longer holds the words, so what was learnt says who it is. A thread that gave the same
 * words earlier counts although its files are gone.
 *
 * @category getters
 */
export const matchWith = (input: {
  readonly session: string
  readonly learnt: O.Option<LearntStarter>
  readonly now: O.Option<WordsMatch>
  readonly isLost: Recall["isLost"]
}): O.Option<{ readonly match: WordsMatch; readonly isRecalled: boolean }> => {
  const { session, learnt, now, isLost } = input
  const today = O.toArray(now)
  const others = A.flatMap(today, (one) => one.others)
  const named = ({
    starter,
    from
  }: {
    readonly starter: string
    readonly from: ReadonlyArray<string>
  }): WordsMatch => ({
    session,
    starter,
    others: A.filter(A.dedupe(from), (other) => other !== starter)
  })
  const lostOthers = learnt.pipe(
    O.toArray,
    A.flatMap((one) => one.others),
    A.filter(isLost)
  )
  const recalled = learnt.pipe(
    O.filter(({ starter }) => isLost(starter)),
    O.map((one) => ({
      match: named({
        starter: one.starter,
        from: [...one.others, ...A.map(today, ({ starter }) => starter), ...others]
      }),
      isRecalled: true
    }))
  )
  const found = O.map(now, ({ starter }) => ({
    match: named({ starter, from: [...others, ...lostOthers] }),
    isRecalled: false
  }))
  return O.orElse(recalled, () => found)
}

/**
 * What is to be kept of a session that was read, for when its files are gone.
 *
 * **Details**
 *
 * It keeps places, names and numbers, and no words. Of the files that a tool was given, those that said nothing about an
 * owner are left out, and only the repository is kept of those in one with a remote. A client can be listed for it later.
 *
 * @category converting
 */
export const learntNow = (input: {
  readonly now: SessionNow
  /** What each group of copies showed. */
  readonly shown: ReadonlyArray<Shown>
  readonly signs: OwnerSigns
  readonly sameThreadAs: ReadonlyArray<string>
  readonly goesOnIn: ReadonlyArray<string>
  readonly startedBy: ReadonlyArray<string>
  readonly match: O.Option<WordsMatch>
  readonly recalled: Recalled
  readonly beginnings: ReadonlyArray<string>
  /** What earlier runs found of the paths of its thread. */
  readonly judged: ReadonlyArray<LearntVerdict>
  /** What today's folders say of a path, and what earlier runs found that is held beside it. */
  readonly look: (at: string) => PathOwners
  readonly verdicts: HeldVerdicts
}): LearntSession => {
  const { now, signs, sameThreadAs, goesOnIn, startedBy, match, recalled, judged, verdicts } = input
  const all = Shown.sum(input.shown)
  const known = O.toArray(recalled.learnt)
  const wasPlain = A.flatMap(known, ({ plain }) => plain)
  const today = knownStanding(recalled.learnt)(input.look)
  const look = verdicts.hold(judged)(today)
  const isNobodys = (at: string): boolean => {
    const { owners, unread, repositories } = look(at)
    return A.isReadonlyArrayEmpty([...owners, ...unread, ...repositories])
  }
  const tells = (at: string): boolean => isTelling(look(at))
  const ran = A.map(all.ran, ({ folder }) => folder)
  const opened = A.filter(all.opened, (at) => !A.contains(ran, at))
  // Where nothing stands now, something that nobody saw can have stood, although the folder around it stands.
  const isStanding = (at: string): boolean => look(at).isPlain && O.isNone(look(at).gone)
  /** Whether its repository stands and could be read, by today's folders alone. */
  const isRead = (at: string): boolean => {
    const { unread, gone, isInStanding } = input.look(at)
    return isInStanding && A.isReadonlyArrayEmpty(unread) && O.isNone(gone)
  }
  const standing = A.filter([...ran, ...all.opened], isRead)
  const lost = recalled.isWhole ? [] : A.map(known, shownBefore)
  const one = LearntSession.make({
    session: now.session,
    repository: O.flatMap(recalled.learnt, ({ repository }) => repository),
    files: now.files,
    shown: Shown.make({
      ran: all.ran,
      clients: [],
      opened: A.filter(all.opened, tells),
      named: A.filter(all.named, tells),
      servers: all.servers,
      doubts: A.dedupe([
        ...A.filter(all.doubts, (doubt) => doubt !== Doubt.Enum.SharedServer),
        ...A.filter(signs.doubts, isLasting)
      ]),
      sameThreadAs,
      goesOnIn,
      startedBy,
      compactions: [],
      told: [],
      unread: all.unread
    }),
    read: now.read,
    ties: now.ties,
    openedIn: A.dedupe(A.flatMap(all.opened, (at) => look(at).repositories)),
    plain: A.filter(A.dedupe([...wasPlain, ...A.filter([...ran, ...opened], isStanding)]), isNobodys),
    stood: distinct([
      ...A.flatMap(known, ({ stood }) => stood),
      ...standing,
      ...A.flatMap(standing, (at) => input.look(at).repositories)
    ]),
    beginnings: input.beginnings,
    judged: verdicts.after({
      before: A.flatMap(known, (before) => before.judged),
      thread: judged,
      shown: Shown.sum([all, ...lost]),
      today
    }),
    matched: O.map(match, ({ starter, others }) => LearntStarter.make({ starter, others }))
  })
  return recalled.learnt.pipe(
    O.filter(() => !recalled.isWhole),
    O.match({
      onNone: () => one,
      onSome: (before) => LearntSession.withLost({ before, isReplaced: recalled.isReplaced })(one)
    })
  )
}
