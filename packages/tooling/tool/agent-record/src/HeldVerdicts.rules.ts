/**
 * What runs found of the paths of a session, held until the list of owners says something else of them.
 *
 * **Details**
 *
 * The one thing not to break: folders are moved, deleted and cloned over between two runs, so what stands at a path today
 * never makes a session the person's own that an earlier run gave to another owner, to nobody or to a doubt. One line in
 * the list settles it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Hash from "effect/Hash"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { Owner, OwnerList } from "@beep/agent-record-model/Owner"
import { Doubt } from "@beep/agent-record-model/Placement"

import { localFolder } from "./FolderOwners.task.ts"
import { LearntVerdict, PrivatePlace } from "./Learnt.schema.ts"
import type { ListedPlace } from "./PrivateSigns.rules.ts"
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

/** Whether nobody was found for the paths, and nothing left it in doubt. */
const isNobodys = ({ owners, unread, gone }: LearntVerdict): boolean =>
  A.isReadonlyArrayEmpty(owners) && A.isReadonlyArrayEmpty(unread) && O.isNone(gone)

/** What the list of owners says of some paths, of the places that they lead to and of the remotes around them. */
const saidBy = (
  list: OwnerList
): ((places: Pick<LearntVerdict, "paths" | "ends" | "remotes">) => ReadonlyArray<string>) => {
  const folderOf = OwnerList.folderOf(list)
  const ofRemote = OwnerList.ofRemote(list)
  const ofFolder = (at: string): O.Option<string> =>
    O.map(folderOf(at), ({ sign, owner }) => `${Owner.storeName(owner)} ${sign}`)
  const ofAddress = (address: string): O.Option<string> =>
    O.match(localFolder(address), {
      onSome: ofFolder,
      onNone: () =>
        remoteName(address).pipe(
          O.flatMap((name) => O.map(ofRemote(name), (owner) => `${Owner.storeName(owner)} ${name}`))
        )
    })
  return ({ paths, ends, remotes }) =>
    A.sort(
      A.dedupe(A.getSomes([...A.map(paths, ofFolder), ...A.map(ends, ofFolder), ...A.map(remotes, ofAddress)])),
      Str.Order
    )
}

/** Whether what was found of one path still counts under today's list. */
const makeStays = (list: OwnerList): ((one: LearntVerdict) => boolean) => {
  const folderOf = OwnerList.folderOf(list)
  const said = saidBy(list)
  const isSame = A.makeEquivalence(Str.Equivalence)
  return (one) => {
    const places = [...one.paths, ...one.ends]
    const isNamedDeep = (folder: string) => (at: string) =>
      isIn(folder)(at) && O.exists(folderOf(at), ({ sign }) => deep(sign) >= deep(folder))
    const isNamed = (folder: string): boolean => A.some([...places, folder], isNamedDeep(folder))
    /** Whether the list settles what could not be read: by naming it, or the repository that only led to it. */
    const isSettled = (unread: string): boolean => {
      const folder = folderOfUnread(unread)
      const isElsewhere = !A.some(places, isIn(folder)) && A.isReadonlyArrayNonEmpty(one.within)
      return isNamed(folder) || (isElsewhere && A.every(one.within, isNamed))
    }
    return isSame(said(one), one.listed) || !A.every(one.unread, isSettled)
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
  /** What a run is to keep: what still counts of before, and what today's folders alone say. */
  readonly after: (input: {
    readonly before: ReadonlyArray<LearntVerdict>
    readonly shown: Pick<Shown, "ran" | "opened" | "named">
    readonly today: Look
  }) => ReadonlyArray<LearntVerdict>
  /** The paths that an earlier run found nobody's and that would be the person's own today, and all but this. */
  readonly asNobodys: (input: { readonly judged: ReadonlyArray<LearntVerdict>; readonly today: Look }) => {
    readonly folders: ReadonlyArray<string>
    readonly others: ReadonlyArray<LearntVerdict>
  }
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
  const stays = makeStays(list)
  const said = saidBy(list)
  const staying = (judged: ReadonlyArray<LearntVerdict>) => A.filter(LearntVerdict.each(judged), stays)
  const verdictOf = ({ at, found: { ends, remotes, within, owners, unread, gone } }: Found): LearntVerdict =>
    LearntVerdict.make({
      paths: [at],
      ends,
      within,
      remotes,
      listed: said({ paths: [at], ends, remotes }),
      owners,
      unread,
      gone: O.map(gone, ({ around }) => around)
    })
  return {
    hold: (judged) => {
      const byPath = A.groupBy(staying(judged), ({ paths }) => A.join(paths, "\n"))
      return (today) => (at) =>
        O.match(R.get(byPath, at), {
          onNone: () => today(at),
          onSome: (found) => together({ today: today(at), found })
        })
    },
    after: ({ before, shown, today }) => {
      const among = (tells: (found: PathOwners) => boolean) => (paths: ReadonlyArray<string>) =>
        A.flatMap(paths, (at): ReadonlyArray<Found> => {
          const found = today(at)
          return Str.isNonEmpty(at) && tells(found) ? [{ at, found }] : []
        })
      const ran = among(tellsOf.ran)(A.map(shown.ran, ({ folder }) => folder))
      // Where a file is gone and its folder stands, nothing is in doubt.
      const others = A.map(
        [...among(tellsOf.opened)(shown.opened), ...among(tellsOf.named)(shown.named)],
        ({ at, found }) => ({ at, found: { ...found, gone: O.filter(found.gone, () => isPlaceGone(found)) } })
      )
      return LearntVerdict.grouped([...staying(before), ...A.map([...ran, ...others], verdictOf)])
    },
    asNobodys: ({ judged, today }) => {
      const all = staying(judged)
      const nobodys = A.flatMap(all, (one) => (isNobodys(one) ? one.paths : []))
      const isMineNow = (at: string): boolean => A.some(today(at).owners, Owner.guards.Mine)
      return {
        folders: A.dedupe(A.filter(nobodys, isMineNow)),
        others: A.filter(all, (one) => !isNobodys(one))
      }
    }
  }
}

/**
 * How deep a line of the list has to go to settle a doubt on a path.
 *
 * **Details**
 *
 * To the place that could not be read where it is on the way to the path, and else to the path's repository. Any line on
 * the path settles a doubt that rests on no unread place.
 */
const depthToSettle = ({
  at,
  unread,
  within
}: { readonly at: string } & Pick<PathOwners, "unread" | "within">): number => {
  const around = A.filter(A.map(unread, folderOfUnread), (folder) => isIn(folder)(at))
  const repositories = A.filter(within, (folder) => isIn(folder)(at))
  const places = around.length === unread.length ? around : [...around, ...repositories, at]
  return A.reduce(places, 0, (most, folder) => Num.max(most, deep(folder)))
}

/**
 * What is kept of the paths of a private session, by numbers alone, for one list of owners as it is written.
 *
 * @see {@link PrivatePlace} for what is kept of a doubt
 * @category constructors
 */
export const makePrivatePlaces = (list: OwnerList) => {
  const folderOf = OwnerList.folderOf(list)
  const said = saidBy(list)
  const listedNow = (at: string): { readonly mark: number; readonly listed: number } => ({
    mark: Hash.string(at),
    listed: Hash.string(A.join(said({ paths: [at], ends: [], remotes: [] }), "\n"))
  })
  return {
    /** The doubts on the paths of some of its files. */
    doubted: ({ shown, look }: { readonly shown: Shown; readonly look: Look }): ReadonlyArray<PrivatePlace> =>
      A.map(placeDoubts(look)(shown), ({ at, doubt }) => {
        const { unread, within } = look(at)
        const depth = doubt === Doubt.Enum.PartUnread ? depthToSettle({ at, unread, within }) : 0
        return PrivatePlace.make({ ...listedNow(at), doubt, depth })
      }),
    /** What the list says of each of its paths now, and how deep the line goes that says it. */
    listed: ({ ran, opened, named }: Shown): ReadonlyArray<ListedPlace> =>
      A.map([...A.map(ran, ({ folder }) => folder), ...opened, ...named], (at) => ({
        ...listedNow(at),
        depth: O.match(folderOf(at), { onNone: () => 0, onSome: ({ sign }) => deep(sign) })
      }))
  }
}
