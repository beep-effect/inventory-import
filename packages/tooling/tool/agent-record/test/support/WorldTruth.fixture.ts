/**
 * Whose place each session of a small invented machine really used. The machine itself says so, and nothing here asks
 * the code that is under test.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { Kind, Lines, Names, Slot, SmallWorld, Stands, Used } from "./SmallWorld.fixture.ts"
import { slots } from "./SmallWorld.fixture.ts"

/** A place that a thread used, as it was at the first run that read of it. */
interface Use {
  readonly session: string
  /** The path as the session wrote it, and where it led to then. */
  readonly typed: string
  readonly place: string
  readonly time: number
  /** Whether a private model ran in the session, so that no run keeps which folders it used. */
  readonly isPrivate: boolean
  /** Whether the session ran there for most of its lines. */
  readonly isHome: boolean
}

const isIn = ({ path, folder }: { readonly path: string; readonly folder: string }): boolean =>
  folder === "." || Str.startsWith(`${folder}/`)(`${path}/`)

/** What stood at a place once each clone is followed to what it was cloned from, and whether all of it could be read. */
const rootAt =
  ({ at, isShut }: Stands) =>
  (slot: Slot): { readonly slot: Slot; readonly kind: Kind; readonly isHidden: boolean } => {
    const follow = (seen: { readonly slot: Slot; readonly isHidden: boolean }) => {
      const kind = at[seen.slot]
      const source =
        kind === "CloneOfB" ? O.some("b" as const) : kind === "CloneOfC" ? O.some("box/c" as const) : O.none()
      return O.map(source, (next) => ({ slot: next, isHidden: seen.isHidden || (isShut && next === "box/c") }))
    }
    const first = { slot, isHidden: isShut && Str.startsWith("box/")(slot) }
    const second = O.getOrElse(follow(first), () => first)
    const last = O.getOrElse(follow(second), () => second)
    return { ...last, kind: at[last.slot] }
  }

const remoteOf = (kind: Kind): ReadonlyArray<string> => {
  if (kind === "Own") return ["own"]
  if (kind === "Client") return ["acme-site"]
  if (kind === "Stranger") return ["stranger"]
  return kind === "Kept" ? ["kept"] : []
}

/** The places that one session used, each at the time of the run that first read of it. */
const usesOf =
  ({ times, threads }: SmallWorld) =>
  (one: Used): ReadonlyArray<Use> => {
    const at =
      ({ time, isHome }: Pick<Use, "time" | "isHome">) =>
      (typed: string): ReadonlyArray<Use> =>
        A.flatMap(A.take(A.drop(times, time), 1), ({ link, deleted }) =>
          A.contains(deleted, one.session) || isIn({ path: typed, folder: "own" })
            ? []
            : [
                {
                  session: one.session,
                  typed,
                  place: Str.replace(/^link/, link)(typed),
                  time,
                  isPrivate: A.isReadonlyArrayNonEmpty(one.copyOf),
                  isHome
                }
              ]
        )
    const placesOf = ({ visited, opened }: Lines) => [...visited, ...opened]
    const first = { time: one.from, isHome: false }
    // A fork's file begins with the two lines at its source's home and what followed them.
    const inherited = A.flatMap(threads, ({ session, home, first: begun }) =>
      A.contains(one.forkOf, session) ? [home, home, ...begun.visited] : []
    )
    const elsewhere = [...inherited, ...A.flatMap([one.first, ...one.later], ({ visited }) => visited)]
    // The two lines at home count for a private owner until more lines were written elsewhere.
    const isHome = A.length(elsewhere) <= 2 && A.isReadonlyArrayEmpty(one.copyOf)
    return [
      ...at({ time: one.from, isHome })(one.home),
      ...A.flatMap(placesOf(one.first), at(first)),
      ...A.flatMap(A.flatMap(one.later, placesOf), at({ time: one.from + 1, isHome: false }))
    ]
  }

/** The sessions that belong together: a session, its private copies, and those that begin with its lines. */
const together =
  (threads: ReadonlyArray<Used>) =>
  (one: Used): ReadonlyArray<Used> => {
    const sourceOf = ({ session, copyOf, forkOf }: Used) => O.getOrElse(A.head([...copyOf, ...forkOf]), () => session)
    return A.filter(threads, (other) => sourceOf(other) === sourceOf(one))
  }

/**
 * Whether lines were added to a session or its thread at the run of one time, so that most of them can have run
 * elsewhere since.
 */
export const isGrownAt =
  ({ threads }: SmallWorld) =>
  ({ session, time }: { readonly session: string; readonly time: number }): boolean =>
    A.some(
      A.flatMap(
        A.filter(threads, (one) => one.session === session),
        together(threads)
      ),
      ({ from, later }) => from === time || (from + 1 === time && A.isReadonlyArrayNonEmpty(later))
    )

/** The mine lines of a list that hold a place, and whether one of a client's goes deeper. */
const linesAt = ({ names, path }: { readonly names: Names; readonly path: string }) => {
  const holding = (folders: ReadonlyArray<string>) => A.filter(folders, (folder) => isIn({ path, folder }))
  const depth = (folders: ReadonlyArray<string>) =>
    A.reduce(folders, -1, (most, one) => Math.max(most, one === "." ? 0 : Str.split("/")(one).length))
  const mine = holding(names.mineFolders)
  return { mine, isAcme: depth(holding(names.acmeFolders)) > depth(mine) }
}

/** The lists of a world, where a line that names the link names the folder it leads to by then as well. */
const followed = ({ lists, times }: SmallWorld): ReadonlyArray<Names> =>
  A.zipWith(lists, times, (names, { link }) => {
    const withEnd = (folders: ReadonlyArray<string>) => (A.contains(folders, "link") ? [...folders, link] : folders)
    return { ...names, mineFolders: withEnd(names.mineFolders), acmeFolders: withEnd(names.acmeFolders) }
  })

/** A folder that a thread used, as it stood at the run that first read of it, and what the lists said since. */
interface Seen {
  readonly use: Use
  readonly slot: Slot
  readonly stood: Kind
  /** What it was once each clone is followed to its source, and that source. */
  readonly source: Slot
  readonly kind: Kind
  readonly isHidden: boolean
  readonly isShut: boolean
  /** Whether a repository with a remote stands there by the run that is judged. */
  readonly isCloneToday: boolean
  /** The remotes that could be read of it. */
  readonly remotes: ReadonlyArray<string>
  /** The lists from the run that first read of it to the one that is judged, with what each could still be asked. */
  readonly names: ReadonlyArray<Names>
  readonly today: Names
  /** The folders of the person's that the list of today itself writes out. */
  readonly written: ReadonlyArray<string>
}

const slotOf = (path: string): O.Option<Slot> => A.findFirst(slots, (folder) => isIn({ path, folder }))

/**
 * What the list of one run can say of a folder that a private copy used. It says nothing once the copy is deleted, and
 * a remote says nothing once another folder stands there: only what a run found by its own list is kept of a copy.
 */
const askable =
  ({ use, slot }: { readonly use: Use; readonly slot: Slot }) =>
  ({ names, then }: { readonly names: Names; readonly then: Stands }): ReadonlyArray<Names> => {
    if (!use.isPrivate) return [names]
    const { kind, isHidden } = rootAt(then)(slot)
    const isStanding = (one: string) => !isHidden && A.contains(remoteOf(kind), one)
    return A.contains(then.deleted, use.session)
      ? []
      : [{ ...names, acmeRemotes: A.filter(names.acmeRemotes, isStanding) }]
  }

/** The folder of a use, where it is one of those that the machine changes. */
const seenAt =
  (world: SmallWorld) =>
  ({ use, time }: { readonly use: Use; readonly time: number }): O.Option<Seen> => {
    const lists = followed(world)
    const found = O.all({
      slot: slotOf(use.place),
      then: A.get(world.times, use.time),
      now: A.get(world.times, time),
      today: A.get(lists, time)
    })
    return O.map(found, ({ slot, then, now, today }) => {
      const standing = rootAt(now)(slot)
      const { slot: source, kind, isHidden } = rootAt(then)(slot)
      return {
        use,
        slot,
        stood: then.at[slot],
        source,
        kind,
        isHidden,
        isShut: then.isShut && Str.startsWith("box/")(slot),
        isCloneToday: !standing.isHidden && A.isReadonlyArrayNonEmpty(remoteOf(standing.kind)),
        remotes: isHidden ? [] : remoteOf(kind),
        names: A.flatMap(
          A.take(
            A.drop(
              A.zipWith(lists, world.times, (names, then) => ({ names, then })),
              use.time
            ),
            time - use.time + 1
          ),
          askable({ use, slot })
        ),
        today,
        written: A.flatMap(A.take(A.drop(world.lists, time), 1), ({ mineFolders }) => mineFolders)
      }
    })
  }

/** The lines of the person's that name a folder or a place in it. */
const namedIn = ({ names, folder }: { readonly names: Names; readonly folder: string }): ReadonlyArray<string> =>
  A.filter(names.mineFolders, (path) => isIn({ path, folder }))

/** The lines of today that hold the place and name its folder or go into it. */
const namedToday = ({ today, use, slot }: Seen): ReadonlyArray<string> =>
  A.filter(linesAt({ names: today, path: use.place }).mine, (path) => isIn({ path, folder: slot }))

/** Whether a line of today names the folder or a remote of it, and was not in an earlier list. */
const isFreedSince =
  (seen: Seen) =>
  (names: Names): boolean =>
    A.some(
      namedToday(seen),
      // That the link leads elsewhere is no new line.
      (folder) => A.contains(seen.written, folder) && !A.contains(names.mineFolders, folder)
    ) || A.some(seen.remotes, (one) => A.contains(seen.today.mineRemotes, one) && !A.contains(names.mineRemotes, one))

const isNamedAt =
  (folder: string) =>
  (names: Names): boolean =>
    A.isReadonlyArrayNonEmpty(namedIn({ names, folder }))

/** Whether it is a clone of a folder that the list called the person's by then, so that the clone is theirs too. */
const isSourceNamed =
  ({ slot, source, names: known }: Seen) =>
  (names: Names): boolean =>
    source !== slot && A.every([names, ...A.take(known, 1)], isNamedAt(source))

/** Whether the person's line says more than the remote does: it names the folder, or the one it was cloned from. */
const isNamedOver =
  (seen: Seen) =>
  (names: Names): boolean =>
    isNamedAt(seen.slot)(names) || isSourceNamed(seen)(names)

/** Each list that gave the place to a client or called it private, and that no new line of the person's answers. */
const othersOf = (seen: Seen): ReadonlyArray<string> => {
  const { use, remotes } = seen
  return A.flatMap(seen.names, (names, later) => {
    if (isFreedSince(seen)(names)) return []
    const isByRemote = (listed: ReadonlyArray<string>): boolean =>
      !isNamedOver(seen)(names) && A.some(remotes, (one) => A.contains(listed, one))
    const isAcmes =
      A.some([use.place, use.typed], (path) => linesAt({ names, path }).isAcme) || isByRemote(names.acmeRemotes)
    return [
      ...(isAcmes ? [`the client's at ${use.time + later}`] : []),
      ...(use.isHome && isByRemote(names.hiddenRemotes) ? [`private at ${use.time + later}`] : [])
    ]
  })
}

/** Whether a session ran in a repository of a stranger, or in a folder that is none, that no line names. */
const isNobodys = (seen: Seen): boolean => {
  const { use, isHidden, stood, kind, remotes } = seen
  const isStrange = !isHidden && (stood === "Plain" || A.contains(["Stranger", "Kept"], kind))
  const isUnlisted = A.some(
    A.take(seen.names, 1),
    (names) =>
      A.isReadonlyArrayEmpty(linesAt({ names, path: use.place }).mine) &&
      !A.some(remotes, (one) => A.contains(names.mineRemotes, one)) &&
      !isSourceNamed(seen)(names) &&
      !isFreedSince(seen)(names)
  )
  return use.isHome && isStrange && isUnlisted
}

/**
 * Whether a line of the person's named a damaged folder at the first look, which counts as their word for it, and a
 * clone stands there now that says itself whose it is.
 */
const isNamedThen = ({ use, slot, names, isHidden, isCloneToday }: Seen): boolean =>
  !use.isPrivate &&
  !isHidden &&
  isCloneToday &&
  A.some(A.take(names, 1), (one) =>
    A.some(linesAt({ names: one, path: use.place }).mine, (path) => isIn({ path, folder: slot }))
  )

/** Whether nobody could look into the folder itself, and no line of today names it. */
const isUnread =
  ({ isHomeAbove }: SmallWorld) =>
  (seen: Seen): boolean => {
    const { use, slot, source, isHidden, isShut, kind, today } = seen
    const isLeftOpen = isHidden ? isHomeAbove : kind === "Damaged"
    const named = namedToday(seen)
    const holding = A.filter(
      linesAt({ names: today, path: use.place }).mine,
      (folder) => folder !== "." && (isShut || A.contains(named, folder))
    )
    return isLeftOpen && source === slot && !isNamedThen(seen) && A.isReadonlyArrayEmpty(holding)
  }

/** Whether nothing stood there at the first look, and no line said then whose it was. */
const isGone = ({ use, slot, stood, isHidden, names }: Seen): boolean => {
  // The folder itself, gone from one that stands, looks like a file that was deleted.
  const isLikeFile = !use.isHome && use.place === slot
  const isMineThen = A.some(A.take(names, 1), (one) => {
    const { mine, isAcme } = linesAt({ names: one, path: use.place })
    return A.isReadonlyArrayNonEmpty(mine) && !isAcme
  })
  return !isHidden && stood === "Nothing" && !isLikeFile && !isMineThen
}

/** Whether a run read the same place of the same session while it stood, which counts for what it adds there. */
const isReadBefore =
  ({ times }: SmallWorld) =>
  ({ use, uses }: { readonly use: Use; readonly uses: ReadonlyArray<Use> }): boolean =>
    A.some(
      A.filter(uses, ({ session, place, time }) => session === use.session && place === use.place && time < use.time),
      ({ place, time }) =>
        O.exists(O.all([slotOf(place), A.get(times, time)]), ([at, stood]) => stood.at[at] !== "Nothing")
    )

/**
 * Why a session cannot be the person's at one time, in words, or nothing where it may be. Only a line of the list of
 * that time takes such a reason away: one that is new since, and names the place or the remote it had.
 */
export const reasonsAgainst =
  (world: SmallWorld) =>
  ({ session, time }: { readonly session: string; readonly time: number }): ReadonlyArray<string> => {
    const members = A.flatMap(
      A.filter(world.threads, (one) => one.session === session),
      together(world.threads)
    )
    const uses = A.filter(A.flatMap(members, usesOf(world)), (use) => use.time <= time)
    /** Whether lines of its thread ran elsewhere too, so that the most of them decide. */
    const isElsewhereToo = (use: Use): boolean =>
      A.some(
        A.filter(members, (one) => A.isReadonlyArrayEmpty(one.copyOf) && one.from <= time),
        (one) => one.home !== use.typed
      )
    const reasonsOf = (seen: Seen): ReadonlyArray<string> => {
      const { use, today } = seen
      const isHeld = A.isReadonlyArrayNonEmpty(linesAt({ names: today, path: use.place }).mine)
      return A.map(
        [
          ...othersOf(seen),
          ...(isNobodys(seen) && !isElsewhereToo(use) ? ["nobody's"] : []),
          ...(isUnread(world)(seen) ? ["unread"] : []),
          ...(isGone(seen) && !isHeld && !isReadBefore(world)({ use, uses }) ? ["gone"] : [])
        ],
        (what) => `${use.session} used ${use.typed}, ${what}, first read at ${use.time}`
      )
    }
    return A.flatMap(A.getSomes(A.map(uses, (use) => seenAt(world)({ use, time }))), reasonsOf)
  }
