/**
 * What runs found of the paths of a session, held until the list of owners says that the place is the person's.
 *
 * **Details**
 *
 * The one thing not to break: folders are moved, deleted and cloned over between two runs, so what stands at a path today
 * never makes a session the person's own that an earlier run gave to another owner, to nobody or to a doubt. Neither does
 * a line that is taken out of the list, moved, or written for somebody else. Only a line of the person's settles it that
 * did not say so then.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { OwnerLine } from "@beep/agent-record-model/Owner"
import { Owner, OwnerList } from "@beep/agent-record-model/Owner"
import { Doubt } from "@beep/agent-record-model/Placement"

import { localFolder } from "./FolderOwners.task.ts"
import { LearntVerdict } from "./Learnt.schema.ts"
import type { PathOwners, Shown } from "./ThreadSigns.rules.ts"
import { isPlaceGone, placeDoubts, remoteName } from "./ThreadSigns.rules.ts"

/** How far a folder is from the root. */
const deep = (folder: string): number => Str.split("/")(folder).length

/** Whether a path is a folder or in it. */
const isIn =
  (folder: string) =>
  (at: string): boolean =>
    at === folder || Str.startsWith(`${folder}/`)(at)

/** The folder of a place that could not be read, which can be named by its `.git`. */
const folderOfUnread = (place: string): string => Str.replace(/\/\.git$/, "")(place)

/** The places that a path led to, or the path where it is no link. */
const usedOf = ({
  at,
  ends
}: {
  readonly at: ReadonlyArray<string>
  readonly ends: ReadonlyArray<string>
}): ReadonlyArray<string> => (A.isReadonlyArrayNonEmpty(ends) ? ends : at)

/** The deepest of some folders that a place is in, or the place itself. */
const rootOf =
  (within: ReadonlyArray<string>) =>
  (place: string): string =>
    A.reduce(
      A.filter(within, (folder) => isIn(folder)(place)),
      O.none<string>(),
      (deepest, folder) => (O.exists(deepest, (one) => deep(one) >= deep(folder)) ? deepest : O.some(folder))
    ).pipe(O.getOrElse(() => place))

/** Whether nobody was found for the paths, and nothing left it in doubt. */
const isNobodys = ({ owners, unread, gone }: LearntVerdict): boolean =>
  A.isReadonlyArrayEmpty(owners) && A.isReadonlyArrayEmpty(unread) && O.isNone(gone)

/** Whether all that is known of a place is that it was gone, so nothing says that it was not the person's. */
const isOnlyGone = ({
  owners,
  unread,
  gone
}: Pick<LearntVerdict, "owners" | "unread"> & { readonly gone: O.Option<unknown> }): boolean =>
  A.isReadonlyArrayEmpty(owners) && A.isReadonlyArrayEmpty(unread) && O.isSome(gone)

/** The folders that a line of the list writes out. What follows is any name that begins so. */
const writtenOut = (sign: string): string => Str.replace(/\/?\*$/, "")(sign)

/** How many folders on the way to a place a line of the list that holds it names whole. */
const depthOn =
  (place: string) =>
  ({ sign }: Pick<OwnerLine, "sign">): number => {
    const folder = writtenOut(sign)
    return isIn(folder)(place) ? deep(folder) : deep(folder) - 1
  }

/** How deep a line has to go to be as exact as another. */
const depthOfLine = (sign: string): number => deep(writtenOut(sign)) + (Str.endsWith("*")(sign) ? 1 : 0)

const isMyLine = ({ owner }: OwnerLine): boolean => Owner.guards.Mine(owner)

/** Whether a line gives what it names to somebody else, a client or the private kind. */
const isAnothersLine = (line: OwnerLine): boolean => !isMyLine(line)

/** What a list of owners says of places and of remotes, line by line. */
const readList = (list: OwnerList) => {
  const linesOn = OwnerList.foldersOf(list)
  const linesFor = OwnerList.remotesOf(list)
  return {
    linesOn,
    /** The lines that name a remote, or that hold it where it is a folder of this machine. */
    ofRemote: (address: string): ReadonlyArray<OwnerLine> =>
      O.match(localFolder(address), {
        onSome: linesOn,
        onNone: () => O.match(remoteName(address), { onNone: () => [], onSome: linesFor })
      }),
    /** Whether a line names a remote itself, and not others beside it. */
    names:
      (address: string) =>
      (line: OwnerLine): boolean =>
        O.contains(line.sign)(remoteName(address))
  }
}

/** The part of what was found of a path that tells how exact a line has to be. */
type Judged = Pick<LearntVerdict, "within" | "unread" | "others">

/**
 * How deep a line has to go to say whose a place is.
 *
 * **Details**
 *
 * To the repository, to the place that could not be read, or as deep as the line that gave it to another owner, whichever
 * is deepest. A place with none of these has to be named itself.
 */
const depthNeeded =
  ({ within, unread, others }: Judged) =>
  (place: string): number => {
    const around = A.filter([...within, ...A.map(unread, folderOfUnread)], (folder) => isIn(folder)(place))
    const known = [...A.map(around, deep), ...A.map(others, depthOfLine)]
    return A.isReadonlyArrayNonEmpty(known) ? A.reduce(known, 0, Num.max) : deep(place)
  }

/** A place and every folder around it. */
const upFrom = (place: string): ReadonlyArray<string> =>
  A.map(
    A.scan(Str.split("/")(place), A.empty<string>(), (names, name) => A.append(names, name)),
    (names) => A.join(names, "/")
  )

/** The folders that a line has to name to settle what was found, the widest that is exact enough of each place. */
const foldersToName = (one: LearntVerdict): ReadonlyArray<string> =>
  A.map(usedOf({ at: one.paths, ends: one.ends }), (place) =>
    A.findFirst(upFrom(place), (folder) => deep(folder) >= depthNeeded(one)(place)).pipe(O.getOrElse(() => place))
  )

const isAnothers = (owner: Owner): boolean => !Owner.guards.Mine(owner)

/**
 * Whether every place was seen in a repository that could be read, and no line gave one to another owner. Of a place
 * that was gone only an earlier run knew the remotes, and those say nothing of who had it since.
 */
const isReadInRepositories = ({ paths, ends, within, unread, others, gone }: LearntVerdict): boolean =>
  O.isNone(gone) &&
  A.isReadonlyArrayEmpty(unread) &&
  A.isReadonlyArrayEmpty(others) &&
  A.every(usedOf({ at: paths, ends }), (place) => A.some(within, (folder) => isIn(folder)(place)))

/** The questions about what runs found that only today's list answers. */
const makeSettles = (list: OwnerList) => {
  const { linesOn, ofRemote, names } = readList(list)
  const myLinesOn = (place: string) => A.filter(linesOn(place), isMyLine)
  const isNewTo =
    ({ mine }: LearntVerdict) =>
    ({ sign }: OwnerLine): boolean =>
      !A.contains(mine, sign)
  const isForAnother = (address: string): boolean => A.some(ofRemote(address), isAnothersLine)
  // A folder that it was cloned from says nothing of the remote that stands behind that one.
  const isRemote = (address: string): boolean => O.isNone(localFolder(address))
  const isMyRemote = (address: string): boolean =>
    isRemote(address) && A.some(ofRemote(address), isMyLine) && !isForAnother(address)

  /** Whether lines of the person's name every place, one of them a new one. */
  const isNamed = (one: LearntVerdict): boolean => {
    const places = usedOf({ at: one.paths, ends: one.ends })
    const exactOn = (place: string) =>
      A.filter(myLinesOn(place), (line) => depthOn(place)(line) >= depthNeeded(one)(place))
    return (
      A.every(places, (place) => A.isReadonlyArrayNonEmpty(exactOn(place))) &&
      A.some(A.flatMap(places, exactOn), isNewTo(one))
    )
  }

  /** Whether new lines name each place that could not be read, where no other owner is known. */
  const isReadNow = (one: LearntVerdict): boolean => {
    const isUnreadNamed = (unread: string): boolean => {
      const folder = folderOfUnread(unread)
      return A.some(myLinesOn(folder), (line) => isNewTo(one)(line) && depthOn(folder)(line) >= deep(folder))
    }
    return (
      !A.some(one.owners, isAnothers) &&
      A.isReadonlyArrayNonEmpty(one.unread) &&
      A.every(one.unread, isUnreadNamed) &&
      !A.some(one.remotes, isForAnother)
    )
  }

  /** Whether a new line names a remote that was written down, and no other remote or owner speaks against it. */
  const isRemoteNamed = (one: LearntVerdict): boolean => {
    const places = usedOf({ at: one.paths, ends: one.ends })
    const isNewlyMine = (address: string): boolean =>
      isRemote(address) &&
      A.some(ofRemote(address), (line) => isMyLine(line) && isNewTo(one)(line) && names(address)(line))
    const isOneEnough = !A.some(one.owners, isAnothers) && places.length === 1
    return (
      isReadInRepositories(one) &&
      A.some(one.remotes, isNewlyMine) &&
      !A.some(one.remotes, isForAnother) &&
      (isOneEnough || A.every(one.remotes, isMyRemote))
    )
  }

  /** Whether a new line holds each place that was gone, and all that an earlier run knew there was the person's. */
  const isFoundAgain = (one: LearntVerdict): boolean =>
    isOnlyGone(one) &&
    A.every(one.remotes, isMyRemote) &&
    A.every(usedOf({ at: one.paths, ends: one.ends }), (place) => A.some(myLinesOn(place), isNewTo(one)))

  return {
    /**
     * Whether a line of the person's says that the places are theirs, and did not say so when they were judged.
     *
     * **Details**
     *
     * It names the repository or a place in it, the place that could not be read, or a remote that was written down, and
     * that one by its whole name. Where another owner was found, or several places, one remote says nothing of the
     * others, so all have to be the person's. Of a place that was only gone nothing contrary is known, so a line around
     * it is enough. Where an earlier run knew a remote there that is not the person's, the line names the place.
     */
    isLifted: (one: LearntVerdict): boolean =>
      isNamed(one) || isReadNow(one) || isRemoteNamed(one) || isFoundAgain(one),
    /** What was found, without the doubt where the list names the places for another owner now. */
    asListed: (one: LearntVerdict): LearntVerdict => {
      const named = A.map(usedOf({ at: one.paths, ends: one.ends }), (place) =>
        O.filter(A.head(linesOn(place)), (line) => !isMyLine(line) && depthOn(place)(line) >= depthNeeded(one)(place))
      )
      return A.every(named, O.isSome)
        ? LearntVerdict.make(
            Struct.assign(one, {
              owners: A.dedupe([...one.owners, ...A.map(A.getSomes(named), ({ owner }) => owner)]),
              unread: [],
              gone: O.none()
            })
          )
        : one
    }
  }
}

/** A path with today's answer and what earlier runs found of it. */
const together = ({
  today,
  found
}: {
  readonly today: PathOwners
  readonly found: ReadonlyArray<LearntVerdict>
}): PathOwners => {
  const isMine = A.every(found, ({ owners }) => A.some(owners, Owner.guards.Mine))
  const owners = [...today.owners, ...A.flatMap(found, (one) => one.owners)]
  const goneThen = O.map(O.firstSomeOf(A.map(found, ({ gone }) => gone)), (around) => ({ around, isFolderGone: true }))
  return {
    ...today,
    owners: A.dedupe(A.filter(owners, (owner) => isMine || !Owner.guards.Mine(owner))),
    unread: A.dedupe([...today.unread, ...A.flatMap(found, (one) => one.unread)]),
    // Another folder at the same place today does not tell what stood there then.
    gone: O.orElse(goneThen, () => today.gone)
  }
}

/** Whether a path says something of a thread that no later look may take back, as the thread used it. */
const tellsOf = {
  ran: ({ owners, unread, gone }: PathOwners): boolean =>
    A.isReadonlyArrayEmpty(owners) ||
    !A.every(owners, Owner.guards.Mine) ||
    A.isReadonlyArrayNonEmpty(unread) ||
    O.isSome(gone),
  // A file that was opened tells only of a client. That it is nobody's says nothing.
  opened: (found: PathOwners): boolean =>
    A.some(found.owners, Owner.guards.Client) || A.isReadonlyArrayNonEmpty(found.unread) || isPlaceGone(found),
  named: ({ owners, unread }: PathOwners): boolean =>
    A.some(owners, Owner.guards.Client) || A.isReadonlyArrayNonEmpty(unread)
}

/** A path and whose it is found to be. */
interface Found {
  readonly at: string
  readonly found: PathOwners
}

/** The question that answers whose a path is. */
type Look = (at: string) => PathOwners

/**
 * Which verdicts count for a path: those on it, and those on a place that it is in.
 *
 * **Details**
 *
 * A session goes on in a folder of the place where it was judged, and what was found there is true of that one too. Not
 * where the path stands today in a repository of its own inside the judged place, or where a line of the list goes deeper
 * than it, since that is another place.
 */
const makeCovering = ({
  verdicts,
  linesOn
}: {
  readonly verdicts: ReadonlyArray<LearntVerdict>
  readonly linesOn: (place: string) => ReadonlyArray<OwnerLine>
}): ((input: { readonly at: string; readonly today: Look }) => ReadonlyArray<LearntVerdict>) => {
  const by = (keysOf: (one: LearntVerdict) => ReadonlyArray<string>) =>
    A.groupBy(
      A.flatMap(verdicts, (one) => A.map(A.dedupe(keysOf(one)), (key) => ({ key, one }))),
      ({ key }) => key
    )
  const byPath = by(({ paths }) => paths)
  const byRoot = by((one) => A.map(usedOf({ at: one.paths, ends: one.ends }), rootOf(one.within)))
  const among = (groups: typeof byPath) => (key: string) => O.getOrElse(R.get(groups, key), () => [])
  if (A.isReadonlyArrayEmpty(verdicts)) return () => []
  return ({ at, today }) => {
    const placesOf = (path: string) => usedOf({ at: [path], ends: today(path).ends })
    const { within, isInStanding } = today(at)
    /** Whether a place is a further one, inside the place that was judged. */
    const isApart =
      (judged: ReadonlyArray<string>) =>
      (place: string): boolean =>
        A.every(judged, (root) => {
          const isDeeper = (folder: string): boolean => folder !== root && isIn(root)(folder) && isIn(folder)(place)
          const isListedDeeper = A.some(linesOn(place), (line) => depthOn(place)(line) > deep(root))
          return isListedDeeper || (isInStanding && A.some(within, isDeeper))
        })
    const places = placesOf(at)
    const inRoot = A.flatMap(places, (place) =>
      A.flatMap(A.flatMap(upFrom(place), among(byRoot)), ({ key, one }) => (isApart([key])(place) ? [] : [one]))
    )
    const inPath = A.flatMap(A.flatMap(upFrom(at), among(byPath)), ({ key, one }) =>
      key !== at && A.every(places, isApart(placesOf(key))) ? [] : [one]
    )
    return A.dedupe([...inPath, ...inRoot])
  }
}

/**
 * What earlier runs found of the paths of sessions, under one list of owners
 *
 * @category models
 */
export interface HeldVerdicts {
  /**
   * What can be told of a path that one session used, together with what earlier runs found of it. An owner and a doubt
   * are added. The person is taken away where a run found the path not to be theirs.
   */
  readonly hold: (judged: ReadonlyArray<LearntVerdict>) => (today: Look) => Look
  /**
   * What a run is to keep: all that was found before, and what today's folders alone say. One that the list settles stays
   * too, so that it counts again once its line is taken out. Of what was found of the rest of its thread it keeps the
   * paths that its own lines show, so no path of another session gets into what is kept of this one.
   */
  readonly after: (input: {
    readonly before: ReadonlyArray<LearntVerdict>
    readonly thread: ReadonlyArray<LearntVerdict>
    readonly shown: Pick<Shown, "ran" | "opened" | "named">
    readonly today: Look
  }) => ReadonlyArray<LearntVerdict>
  /**
   * The places that an earlier run found nobody's and that would be the person's own today, as a line of the list has to
   * name them, and all other verdicts.
   */
  readonly asNobodys: (input: { readonly judged: ReadonlyArray<LearntVerdict>; readonly today: Look }) => {
    readonly folders: ReadonlyArray<string>
    readonly others: ReadonlyArray<LearntVerdict>
  }
  /**
   * The places that an earlier list gave to another owner and that today's list gives to no other, as a line of the
   * list has to name them.
   */
  readonly asAnothers: (judged: ReadonlyArray<LearntVerdict>) => ReadonlyArray<string>
}

/**
 * Make the rules on what earlier runs found, for one list of owners as it is written.
 *
 * **Details**
 *
 * The list is taken without the places that its links lead to, so that a changed link never looks like a changed list.
 *
 * @see {@link HeldVerdicts} for what each of them answers
 * @category constructors
 */
export const makeHeldVerdicts = (list: OwnerList): HeldVerdicts => {
  const { linesOn, ofRemote } = readList(list)
  const { isLifted, asListed } = makeSettles(list)
  const counting = (judged: ReadonlyArray<LearntVerdict>) =>
    A.filter(LearntVerdict.each(judged), (one) => !isLifted(one))
  const signsOfLines = (lines: ReadonlyArray<OwnerLine>) =>
    A.sort(A.dedupe(A.map(lines, ({ sign }) => sign)), Str.Order)
  const verdictOf = ({ at, found: { ends, remotes, within, owners, unread, gone } }: Found): LearntVerdict => {
    const places = A.dedupe([at, ...ends])
    const lines = [
      ...A.flatMap([...places, ...A.map(unread, folderOfUnread)], linesOn),
      ...A.flatMap(remotes, ofRemote)
    ]
    const forOthers = A.filter(A.flatMap(usedOf({ at: [at], ends }), linesOn), isAnothersLine)
    return LearntVerdict.make({
      paths: [at],
      ends,
      within,
      remotes,
      mine: signsOfLines(A.filter(lines, isMyLine)),
      others: signsOfLines(forOthers),
      owners,
      unread,
      gone: O.map(gone, ({ around }) => around)
    })
  }
  return {
    hold: (judged) => {
      const covering = makeCovering({ verdicts: A.map(counting(judged), asListed), linesOn })
      return (today) => (at) => {
        const found = covering({ at, today })
        return A.isReadonlyArrayNonEmpty(found) ? together({ today: today(at), found }) : today(at)
      }
    },
    after: ({ before, thread, shown, today }) => {
      const folders = A.map(shown.ran, ({ folder }) => folder)
      const own = HashSet.fromIterable([...folders, ...shown.opened, ...shown.named])
      const copied = A.filter(LearntVerdict.each(thread), ({ paths }) => A.some(paths, (at) => HashSet.has(own, at)))
      const among = (tells: (found: PathOwners) => boolean) => (paths: ReadonlyArray<string>) =>
        A.flatMap(paths, (at): ReadonlyArray<Found> => {
          const found = today(at)
          return Str.isNonEmpty(at) && tells(found) ? [{ at, found }] : []
        })
      const ran = among(tellsOf.ran)(folders)
      // Where a file is gone and its folder stands, nothing is in doubt.
      const others = A.map(
        [...among(tellsOf.opened)(shown.opened), ...among(tellsOf.named)(shown.named)],
        ({ at, found }) => ({ at, found: { ...found, gone: O.filter(found.gone, () => isPlaceGone(found)) } })
      )
      return LearntVerdict.grouped([...LearntVerdict.each(before), ...copied, ...A.map([...ran, ...others], verdictOf)])
    },
    asNobodys: ({ judged, today }) => {
      const all = counting(judged)
      const isMineNow = (at: string): boolean => A.some(today(at).owners, Owner.guards.Mine)
      const nobodys = A.filter(all, (one) => isNobodys(one) && A.some(one.paths, isMineNow))
      return {
        folders: A.dedupe(A.flatMap(nobodys, foldersToName)),
        others: A.filter(all, (one) => !isNobodys(one))
      }
    },
    asAnothers: (judged) => {
      const isAnothersThen = ({ owners }: LearntVerdict): boolean =>
        A.some(owners, (owner) => !Owner.guards.Mine(owner))
      const isAnothersToday = (one: LearntVerdict): boolean =>
        A.some(
          [...A.flatMap(usedOf({ at: one.paths, ends: one.ends }), linesOn), ...A.flatMap(one.remotes, ofRemote)],
          isAnothersLine
        )
      const left = A.filter(counting(judged), (one) => isAnothersThen(one) && !isAnothersToday(one))
      return A.dedupe(A.flatMap(left, foldersToName))
    }
  }
}

/**
 * A place of a private session that is in doubt, before it is made into hashes
 *
 * @category models
 */
export interface DoubtedPlace {
  readonly place: string
  /** The lines that gave the place to the person. */
  readonly lines: ReadonlyArray<string>
  /** How deep a line of the list has to go to settle the doubt. */
  readonly depth: number
  readonly doubt: Doubt
}

/**
 * A place of a private session with the lines that give it to the person, before it is made into hashes
 *
 * @category models
 */
export interface MyPlace {
  readonly place: string
  readonly lines: ReadonlyArray<{ readonly line: string; readonly depth: number }>
}

/**
 * What is kept of the paths of a private session, for one list of owners as it is written.
 *
 * **Details**
 *
 * The same rule settles a doubt here as for an ordinary session, without the remotes, of which nothing is kept.
 *
 * @see {@link DoubtedPlace} for what is kept of a doubt
 * @category constructors
 */
export const makePrivatePlaces = (list: OwnerList) => {
  const { linesOn } = readList(list)
  const myLinesOn = (place: string) =>
    A.map(A.filter(linesOn(place), isMyLine), (line) => ({ line: line.sign, depth: depthOn(place)(line) }))
  const othersOn = (place: string) => A.flatMap(linesOn(place), (line) => (isMyLine(line) ? [] : [line.sign]))
  return {
    /** The person's lines that name a folder. */
    mine: A.flatMap(list.listed, ({ owner, folders }) => (Owner.guards.Mine(owner) ? folders : [])),
    /** The doubts on the paths of some of its files. */
    doubted: ({ shown, look }: { readonly shown: Shown; readonly look: Look }): ReadonlyArray<DoubtedPlace> =>
      A.flatMap(placeDoubts(look)(shown), ({ at, doubt }) => {
        const { ends, owners, unread, within, gone } = look(at)
        return A.map(usedOf({ at: [at], ends }), (place) => ({
          place,
          lines: A.map(myLinesOn(place), ({ line }) => line),
          depth: isOnlyGone({ owners, unread, gone })
            ? 0
            : depthNeeded({ within, unread, others: othersOn(place) })(place),
          doubt
        }))
      }),
    /** The person's lines on each of its places now. */
    listed: ({ shown, look }: { readonly shown: Shown; readonly look: Look }): ReadonlyArray<MyPlace> => {
      const paths = [...A.map(shown.ran, ({ folder }) => folder), ...shown.opened, ...shown.named]
      const places = HashSet.fromIterable(A.flatMap(paths, (at) => usedOf({ at: [at], ends: look(at).ends })))
      return A.flatMap(A.fromIterable(places), (place) => {
        const lines = myLinesOn(place)
        return A.isReadonlyArrayNonEmpty(lines) ? [{ place, lines }] : []
      })
    }
  }
}
