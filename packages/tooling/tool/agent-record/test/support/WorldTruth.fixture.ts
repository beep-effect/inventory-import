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
import { allSlots } from "./SmallWorld.fixture.ts"

/** A place that a thread used, as it was at the first run that read of it. */
interface Use {
  readonly session: string
  /** The path as the session wrote it, and where it led to then. */
  readonly typed: string
  readonly place: string
  readonly time: number
  /** Whether a private model ran in the session, so that no run keeps which folders it used. */
  readonly isPrivate: boolean
  /** Whether the session ran there, and whether it did for most of its lines. */
  readonly isRan: boolean
  readonly isHome: boolean
}

const isIn = ({ path, folder }: { readonly path: string; readonly folder: string }): boolean =>
  folder === "." || Str.startsWith(`${folder}/`)(`${path}/`)

/** What stood at a place once each clone is followed to what it was cloned from. */
interface Root {
  readonly kind: Kind
  /** The folders on the way that could be seen: a clone names its source, and one that is shut names none. */
  readonly sources: ReadonlyArray<Slot>
  /** Whether some of it could not be read. */
  readonly isHidden: boolean
}

const rootAt =
  ({ at, isShut }: Stands) =>
  (slot: Slot): Root => {
    const follow = (seen: { readonly slot: Slot; readonly isHidden: boolean }) => {
      const kind = at[seen.slot]
      const source =
        kind === "CloneOfB" ? O.some("b" as const) : kind === "CloneOfC" ? O.some("box/c" as const) : O.none()
      return O.map(source, (next) => ({ slot: next, isHidden: seen.isHidden || (isShut && next === "box/c") }))
    }
    const first = { slot, isHidden: isShut && Str.startsWith("box/")(slot) }
    const second = O.getOrElse(follow(first), () => first)
    const last = O.getOrElse(follow(second), () => second)
    const sources = [...(first.isHidden ? [] : [second.slot]), ...(second.isHidden ? [] : [last.slot])]
    return { kind: at[last.slot], isHidden: last.isHidden, sources: A.filter(sources, (one) => one !== slot) }
  }

const remoteOf = (kind: Kind): ReadonlyArray<string> => {
  if (kind === "Own") return ["own"]
  if (kind === "Client") return ["acme-site"]
  if (kind === "Stranger") return ["stranger"]
  if (kind === "Other") return ["other"]
  return kind === "Kept" ? ["kept"] : []
}

/** The places that one session used, each at the time of the run that first read of it. */
const usesOf =
  ({ times, threads }: SmallWorld) =>
  (one: Used): ReadonlyArray<Use> => {
    const at =
      ({ time, isRan, isHome }: Pick<Use, "time" | "isRan" | "isHome">) =>
      (typed: string): ReadonlyArray<Use> =>
        A.flatMap(A.take(A.drop(times, time), 1), ({ link, deleted }) =>
          A.contains(deleted, one.session) || typed === "own"
            ? []
            : [
                {
                  session: one.session,
                  typed,
                  place: Str.replace(/^(?:link|own\/lnk)/, link)(typed),
                  time,
                  isPrivate: A.isReadonlyArrayNonEmpty(one.copyOf),
                  isRan,
                  isHome
                }
              ]
        )
    const linesAt =
      (time: number) =>
      ({ visited, opened }: Lines) => [
        ...A.flatMap(visited, at({ time, isRan: true, isHome: false })),
        ...A.flatMap(opened, at({ time, isRan: false, isHome: false }))
      ]
    // A fork's file begins with the two lines at its source's home and what followed them.
    const inherited = A.flatMap(threads, ({ session, home, first: begun }) =>
      A.contains(one.forkOf, session) ? [home, home, ...begun.visited] : []
    )
    const elsewhere = [...inherited, ...A.flatMap([one.first, ...one.later], ({ visited }) => visited)]
    // The two lines at home count for a private owner until more lines were written elsewhere.
    const isHome = A.length(elsewhere) <= 2 && A.isReadonlyArrayEmpty(one.copyOf)
    return [
      ...at({ time: one.from, isRan: true, isHome })(one.home),
      ...linesAt(one.from)(one.first),
      ...A.flatMap(one.later, linesAt(one.from + 1))
    ]
  }

/**
 * The sessions that belong together: a session, its private copies, and those that begin with its lines.
 *
 * Where the source's file was gone before a run read it, a private copy belongs only to a session that names that source
 * as the copy does. The first line that both hold does not join them. That is a known limit of the capture, so such a
 * copy counts for nothing here.
 */
const together =
  ({ threads: all, times }: SmallWorld) =>
  (one: Used): ReadonlyArray<Used> => {
    const sourceOf = ({ session, copyOf, forkOf }: Used) => O.getOrElse(A.head([...copyOf, ...forkOf]), () => session)
    const isNeverRead = (session: string): boolean =>
      A.some(
        A.filter(all, (other) => other.session === session),
        ({ from }) => O.exists(A.get(times, from), ({ deleted }) => A.contains(deleted, session))
      )
    // A private copy always names its source, so only the fork can leave it out.
    const isNaming = one.isNaming || A.isReadonlyArrayNonEmpty(one.copyOf)
    const threads = A.filter(all, ({ copyOf }) => isNaming || !A.some(copyOf, isNeverRead))
    return A.filter(threads, (other) => sourceOf(other) === sourceOf(one))
  }

/**
 * Whether lines were added to a session or its thread at the run of one time, so that most of them can have run
 * elsewhere since.
 */
export const isGrownAt =
  (world: SmallWorld) =>
  ({ session, time }: { readonly session: string; readonly time: number }): boolean =>
    A.some(
      A.flatMap(
        A.filter(world.threads, (one) => one.session === session),
        together(world)
      ),
      ({ from, later }) => from === time || (from + 1 === time && A.isReadonlyArrayNonEmpty(later))
    )

const deep = (folder: string): number => (folder === "." ? 0 : Str.split("/")(folder).length)

/** The mine lines of a list that hold a place, and whether one of a client's or a private one goes deeper. */
const linesAt = ({ names, path }: { readonly names: Names; readonly path: string }) => {
  const holding = (folders: ReadonlyArray<string>) => A.filter(folders, (folder) => isIn({ path, folder }))
  const depth = (folders: ReadonlyArray<string>) => A.reduce(folders, -1, (most, one) => Math.max(most, deep(one)))
  const mine = holding(names.mineFolders)
  const [ofMine, ofAcme, ofHidden] = [
    depth(mine),
    depth(holding(names.acmeFolders)),
    depth(holding(names.hiddenFolders))
  ]
  return {
    mine,
    isAcme: ofAcme > Math.max(ofMine, ofHidden),
    isHidden: ofHidden > Math.max(ofMine, ofAcme),
    /** Whether a client's line holds it too, behind the private one. */
    isAcmeBehind: ofHidden > Math.max(ofMine, ofAcme) && ofAcme >= 0,
    /** How deep the line of another owner's is that holds it. */
    others: Math.max(ofAcme, ofHidden)
  }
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
  /** What it was once each clone is followed to its source, and the sources that could be seen. */
  readonly sources: ReadonlyArray<Slot>
  readonly kind: Kind
  readonly isHidden: boolean
  readonly isShut: boolean
  /** The remotes that could be read of it. */
  readonly remotes: ReadonlyArray<string>
  /** The lists from the run that first read of it to the one that is judged, with what each could still be asked. */
  readonly names: ReadonlyArray<Names>
  readonly today: Names
  /** The folders of the person's that the list of today itself writes out. */
  readonly written: ReadonlyArray<string>
}

const isRepository = (kind: Kind): boolean => kind !== "Nothing" && kind !== "Plain"

/**
 * The folder that a path lies in. The inner one is a folder of its own only while something stands there, and a plain
 * one in a repository belongs to that.
 */
const slotOf = ({ path, then: { at } }: { readonly path: string; readonly then: Stands }): O.Option<Slot> => {
  const isInnerApart = isRepository(at["a/in"]) || (at["a/in"] === "Plain" && !isRepository(at.a))
  return A.findFirst(allSlots, (folder) => isIn({ path, folder }) && (folder !== "a/in" || isInnerApart))
}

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
      then: A.get(world.times, use.time),
      today: A.get(lists, time)
    })
    const stood = O.flatMap(found, (at) =>
      O.map(slotOf({ path: use.place, then: at.then }), (slot) => ({ ...at, slot }))
    )
    return O.map(stood, ({ slot, then, today }) => {
      const { sources, kind, isHidden } = rootAt(then)(slot)
      return {
        use,
        slot,
        stood: then.at[slot],
        sources,
        kind,
        isHidden,
        isShut: then.isShut && Str.startsWith("box/")(slot),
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

/**
 * Whether a line of today names the folder, was not in an earlier list, and goes as deep as the line of another owner's
 * did there. A line for a remote gives nothing back. */
const isFreedSince =
  (seen: Seen) =>
  (names: Names): boolean =>
    A.some(
      namedToday(seen),
      // That the link leads elsewhere is no new line.
      (folder) =>
        A.contains(seen.written, folder) &&
        !A.contains(names.mineFolders, folder) &&
        deep(folder) >= linesAt({ names, path: seen.use.place }).others
    )

const isNamedAt =
  (folder: string) =>
  (names: Names): boolean =>
    A.isReadonlyArrayNonEmpty(namedIn({ names, folder }))

/** Whether it is a clone of a folder that the list called the person's by then, so that the clone is theirs too. */
const isSourceNamed =
  ({ sources, names: known }: Seen) =>
  (names: Names): boolean =>
    A.some(sources, (source) => A.every([names, ...A.take(known, 1)], isNamedAt(source)))

/** Whether a line that calls the place private names its folder or goes into it, or names the one it was cloned from. */
const isNamedPrivate =
  ({ use, slot, sources, names: known }: Seen) =>
  (names: Names): boolean =>
    A.some(sources, (source) =>
      A.every([names, ...A.take(known, 1)], ({ hiddenFolders }) => A.contains(hiddenFolders, source))
    ) ||
    (linesAt({ names, path: use.place }).isHidden &&
      A.some(names.hiddenFolders, (path) => isIn({ path, folder: slot })))

/**
 * Whether a line says more than the remote does: one of the person's names the folder, or the one it was cloned from. A
 * private line does so for a session that ran there. It does not say that no client owns a file that was only opened.
 */
const isNamedOver =
  (seen: Seen) =>
  (names: Names): boolean =>
    isNamedAt(seen.slot)(names) || isSourceNamed(seen)(names) || (seen.use.isRan && isNamedPrivate(seen)(names))

/** Whether a list calls the folder private that it was cloned from, and does not give the clone to the person. */
const isSourceHidden =
  ({ slot, sources }: Seen) =>
  (names: Names): boolean =>
    !isNamedAt(slot)(names) && A.some(sources, (source) => A.contains(names.hiddenFolders, source))

/** Whether a list gives the place to the client, and whether it calls it private. */
const saidIn =
  (seen: Seen) =>
  (names: Names): { readonly isAcmes: boolean; readonly isHidden: boolean } => {
    const { use, remotes } = seen
    const isByRemote = (listed: ReadonlyArray<string>): boolean =>
      !isNamedOver(seen)(names) && A.some(remotes, (one) => A.contains(listed, one))
    const isAcmeAt = (path: string): boolean => {
      const { isAcme, isAcmeBehind } = linesAt({ names, path })
      return isAcme || (isAcmeBehind && !use.isRan)
    }
    return {
      isAcmes: A.some([use.place, use.typed], isAcmeAt) || isByRemote(names.acmeRemotes),
      isHidden:
        linesAt({ names, path: use.place }).isHidden || isSourceHidden(seen)(names) || isByRemote(names.hiddenRemotes)
    }
  }

/** Each list that gave the place to a client or called it private, and that no new line of the person's answers. */
const othersOf = (seen: Seen): ReadonlyArray<string> => {
  const { use } = seen
  return A.flatMap(seen.names, (names, later) => {
    if (isFreedSince(seen)(names)) return []
    const { isAcmes, isHidden } = saidIn(seen)(names)
    return [
      ...(isAcmes ? [`the client's at ${use.time + later}`] : []),
      ...(isHidden && !use.isPrivate ? [`private at ${use.time + later}`] : [])
    ]
  })
}

/** Whether a session ran in a repository of a stranger, or in a folder that is none, that no line names. */
const isNobodys = (seen: Seen): boolean => {
  const { use, isHidden, stood, kind, remotes } = seen
  const isStrange = !isHidden && (stood === "Plain" || A.contains(["Stranger", "Other", "Kept", "Bare"], kind))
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

/** Whether a line of the person's named the folder at the first look, which counts as their word for what stood there.
 */
const isNamedThen = ({ use, slot, names }: Seen): boolean =>
  A.some(A.take(names, 1), (one) =>
    A.some(linesAt({ names: one, path: use.place }).mine, (path) => isIn({ path, folder: slot }))
  )

/** Whether nobody could look into the folder itself, and no line of today names it. */
const isUnread =
  ({ isHomeAbove }: SmallWorld) =>
  (seen: Seen): boolean => {
    const { use, sources, isHidden, isShut, kind, today, names } = seen
    const isLeftOpen = isHidden ? isHomeAbove : kind === "Damaged"
    const named = namedToday(seen)
    const holding = A.filter(
      linesAt({ names: today, path: use.place }).mine,
      (folder) => folder !== "." && (isShut || A.contains(named, folder))
    )
    // The line that named the source at the first look said whose its clones are.
    const isSourceMine = A.some(sources, (source) => A.some(A.take(names, 1), isNamedAt(source)))
    return isLeftOpen && !isSourceMine && !isNamedThen(seen) && A.isReadonlyArrayEmpty(holding)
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

/**
 * Where the different lines of some sessions ran that a run has read by one time. A fork holds the first lines of its
 * source again, and they count once.
 */
const linesRan =
  ({ threads, times }: SmallWorld) =>
  ({ members, time }: { readonly members: ReadonlyArray<Used>; readonly time: number }): ReadonlyArray<string> => {
    const isThere = ({ session, at }: { readonly session: string; readonly at: number }): boolean =>
      at <= time && O.exists(A.get(times, at), ({ deleted }) => !A.contains(deleted, session))
    const begun = ({ session, home, first }: Used) => [
      { line: `${session} first`, folder: home },
      { line: `${session} second`, folder: home },
      ...A.map(first.visited, (folder) => ({ line: `${session} on ${folder}`, folder }))
    ]
    const read = A.flatMap(members, (one) => [
      ...(isThere({ session: one.session, at: one.from })
        ? A.flatMap([one, ...A.filter(threads, ({ session }) => A.contains(one.forkOf, session))], begun)
        : []),
      ...(isThere({ session: one.session, at: one.from + 1 })
        ? A.flatMap(one.later, ({ visited }) =>
            A.map(visited, (folder) => ({ line: `${one.session} on ${folder}`, folder }))
          )
        : [])
    ])
    return A.map(
      A.dedupeWith(read, (one, other) => one.line === other.line),
      ({ folder }) => folder
    )
  }

/** Whether a run read the same place of the same session while it stood, which counts for what it adds there. */
const isReadBefore =
  ({ times }: SmallWorld) =>
  ({ use, uses }: { readonly use: Use; readonly uses: ReadonlyArray<Use> }): boolean =>
    A.some(
      A.filter(uses, ({ session, place, time }) => session === use.session && place === use.place && time < use.time),
      ({ place, time }) =>
        O.exists(A.get(times, time), (then) =>
          O.exists(slotOf({ path: place, then }), (slot) => then.at[slot] !== "Nothing")
        )
    )

/**
 * The folders around a place that is gone where a run read of a repository, unless all it knows there are remotes of
 * the person's. A run that read any place in that folder counts, whatever session showed it.
 */
const knownBefore =
  (world: SmallWorld) =>
  ({ seen, time }: { readonly seen: Seen; readonly time: number }): ReadonlyArray<string> => {
    const known = A.getSomes(
      A.map(
        A.filter(A.flatMap(world.threads, usesOf(world)), (use) => use.time <= time),
        (use) => seenAt(world)({ use, time })
      )
    )
    const isOwn = ({ remotes }: Seen): boolean =>
      A.isReadonlyArrayNonEmpty(remotes) && A.every(remotes, (one) => A.contains(seen.today.mineRemotes, one))
    const isTold = (one: Seen): boolean =>
      isIn({ path: seen.use.place, folder: one.slot }) && isRepository(one.stood) && !one.isShut && !isOwn(one)
    return A.map(A.filter(known, isTold), ({ slot }) => slot)
  }

/**
 * Why a session cannot be the person's at one time, in words, or nothing where it may be. Only a line of the list of
 * that time takes such a reason away: one that is new since, and names the place or the remote it had.
 */
export const reasonsAgainst =
  (world: SmallWorld) =>
  ({ session, time }: { readonly session: string; readonly time: number }): ReadonlyArray<string> => {
    const members = A.flatMap(
      A.filter(world.threads, (one) => one.session === session),
      together(world)
    )
    const uses = A.filter(A.flatMap(members, usesOf(world)), (use) => use.time <= time)
    const ran = linesRan(world)({ members: A.filter(members, (one) => A.isReadonlyArrayEmpty(one.copyOf)), time })
    /** Whether more of the different lines of its thread ran elsewhere, so that those decide. */
    const isElsewhereToo = (use: Use): boolean => {
      const here = A.length(A.filter(ran, (folder) => folder === use.typed))
      return A.length(ran) - here > here
    }
    /** Whether the place is gone, no line of today answers that, and no run read it while it stood. */
    const isLost = (seen: Seen): boolean => {
      const { use, today } = seen
      // A line goes at least as deep as each repository that a run knows of there.
      const known = knownBefore(world)({ seen, time })
      const answers = A.filter(linesAt({ names: today, path: use.place }).mine, (path) =>
        A.every(known, (folder) => isIn({ path, folder }))
      )
      return isGone(seen) && A.isReadonlyArrayEmpty(answers) && !isReadBefore(world)({ use, uses })
    }
    const reasonsOf = (seen: Seen): ReadonlyArray<string> => {
      const { use } = seen
      return A.map(
        [
          ...othersOf(seen),
          ...(isNobodys(seen) && !isElsewhereToo(use) ? ["nobody's"] : []),
          ...(isUnread(world)(seen) ? ["unread"] : []),
          ...(isLost(seen) ? ["gone"] : [])
        ],
        (what) => `${use.session} used ${use.typed}, ${what}, first read at ${use.time}`
      )
    }
    return A.flatMap(A.getSomes(A.map(uses, (use) => seenAt(world)({ use, time }))), reasonsOf)
  }
