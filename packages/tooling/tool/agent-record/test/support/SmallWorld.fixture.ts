/**
 * Small invented machines whose folders, clones, links and list of owners change by chance between runs.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import type * as PlatformError from "effect/PlatformError"
import * as Random from "effect/Random"
import * as Str from "effect/String"

import type { OwnerList } from "@beep/agent-record-model/Owner"

import { modelLine } from "./ModelLines.fixture.ts"
import type { PlannedFails, PlannedNeeds } from "./PlannedRun.fixture.ts"
import { plant, transcriptOf } from "./PlannedRun.fixture.ts"
import { listing } from "./Stories.fixture.ts"
import { opened } from "./Workshop.fixture.ts"

/** The folders that change. The last two lie in one that can be shut. */
export const slots = ["a", "b", "box/c", "box/d"] as const
export type Slot = (typeof slots)[number]

/** What can stand at such a folder: a repository by whose remote it has, a clone of a neighbour, or none. */
const kinds = ["Nothing", "Plain", "Own", "Client", "Stranger", "Kept", "CloneOfB", "CloneOfC", "Damaged"] as const
export type Kind = (typeof kinds)[number]
/** The person's own stand more often, so that enough sessions are theirs before something changes. */
const drawn = [...kinds, "Own", "Own", "Own", "Plain"] as const

/** What stands on the machine at one time. */
export interface Stands {
  readonly at: Readonly<Record<Slot, Kind>>
  readonly isShut: boolean
  /** The folder that the link leads to. */
  readonly link: Slot
  /** How many lines each private model's copy has more than at first, and the copies that were deleted. */
  readonly grown: number
  readonly deleted: ReadonlyArray<string>
}

/** What some lines of a session used: each place is a folder that changes, or the link. */
export interface Lines {
  /** The places it went on in for one line each. */
  readonly visited: ReadonlyArray<string>
  /** The files it opened, and folders it named as a file. */
  readonly opened: ReadonlyArray<string>
}

/** One session. */
export interface Used {
  readonly session: string
  /** The place that it ran in for most of its lines, or the person's own repository. */
  readonly home: string
  readonly first: Lines
  /** The time at which it began, and what the lines used that came in the time after that. */
  readonly from: number
  readonly later: ReadonlyArray<Lines>
  /** The session that it is a private model's copy of. */
  readonly copyOf: ReadonlyArray<string>
  /** The session whose first lines it begins with, and whether it names that one. */
  readonly forkOf: ReadonlyArray<string>
  readonly isNaming: boolean
}

/** What the list of owners names: each folder from the one that everything stands in, and each remote by its name. */
export interface Names {
  readonly mineFolders: ReadonlyArray<string>
  readonly mineRemotes: ReadonlyArray<string>
  readonly acmeFolders: ReadonlyArray<string>
  readonly acmeRemotes: ReadonlyArray<string>
  readonly hiddenRemotes: ReadonlyArray<string>
}

/** One invented machine: what stands there before each run, and the threads on it. */
export interface SmallWorld {
  readonly times: ReadonlyArray<Stands>
  readonly threads: ReadonlyArray<Used>
  /** The list of owners at each time. */
  readonly lists: ReadonlyArray<Names>
  readonly isHomeAbove: boolean
}

const chance = (part: number) => Effect.map(Random.next, (one) => one < part)

const someStands = Effect.gen(function* (): Effect.fn.Return<Stands> {
  const kind = Random.choice(drawn)
  const at = { a: yield* kind, b: yield* kind, "box/c": yield* kind, "box/d": yield* kind }
  return { at, isShut: yield* chance(0.4), link: yield* Random.choice(slots), grown: 0, deleted: [] }
})

/** The next time, at which each thing changed or stayed as it was. */
const later = Effect.fnUntraced(function* (before: Stands): Effect.fn.Return<Stands> {
  const fresh = yield* someStands
  const kindOf = (slot: Slot) => Effect.map(chance(0.4), (is) => (is ? fresh.at[slot] : before.at[slot]))
  const at = {
    a: yield* kindOf("a"),
    b: yield* kindOf("b"),
    "box/c": yield* kindOf("box/c"),
    "box/d": yield* kindOf("box/d")
  }
  const isLed = yield* chance(0.4)
  const grown = before.grown + ((yield* chance(0.5)) ? 1 : 0)
  const deleted = (yield* chance(0.2)) ? [...before.deleted, "x1"] : before.deleted
  return { at, isShut: fresh.isShut, link: isLed ? fresh.link : before.link, grown, deleted }
})

const some = Effect.fnUntraced(function* <T>({
  one,
  most
}: {
  readonly one: Effect.Effect<T>
  readonly most: number
}): Effect.fn.Return<ReadonlyArray<T>> {
  const count = yield* Random.nextIntBetween(0, most)
  return yield* Effect.forEach(
    A.makeBy(count, () => one),
    (each) => each,
    { concurrency: 1 }
  )
})

const lines = Effect.gen(function* (): Effect.fn.Return<Lines> {
  const place = Random.choice([...slots, "link"] as const)
  const file = Effect.flatMap(place, (one) => Random.choice([`${one}/a.md`, `${one}/deep/b.md`, one] as const))
  const isMoving = yield* chance(0.3)
  return { visited: yield* some({ one: place, most: isMoving ? 1 : 0 }), opened: yield* some({ one: file, most: 1 }) }
})

const without =
  (gone: string) =>
  (names: ReadonlyArray<string>): ReadonlyArray<string> =>
    A.filter(names, (name) => name !== gone)

/** The same list with one line that is new, changed or taken out. A folder or remote has one owner at a time. */
const edited = Effect.fnUntraced(function* (names: Names): Effect.fn.Return<Names> {
  const folder = yield* Random.choice([".", "box", ...slots, "link"] as const)
  const remote = yield* Random.choice(["acme-site", "stranger", "kept"] as const)
  const free: Names = {
    ...names,
    mineFolders: without(folder)(names.mineFolders),
    acmeFolders: without(folder)(names.acmeFolders)
  }
  const unnamed: Names = {
    ...names,
    mineRemotes: without(remote)(names.mineRemotes),
    acmeRemotes: without(remote)(names.acmeRemotes),
    hiddenRemotes: without(remote)(names.hiddenRemotes)
  }
  return yield* Random.choice([
    { ...free, mineFolders: [...free.mineFolders, folder] },
    { ...free, mineFolders: [...free.mineFolders, folder] },
    { ...free, mineFolders: [...without(".")(free.mineFolders), "."] },
    { ...free, acmeFolders: folder === "." ? free.acmeFolders : [...free.acmeFolders, folder] },
    { ...names, acmeFolders: A.map(names.acmeFolders, (one) => `moved/${one}`) },
    { ...names, acmeFolders: [] },
    { ...names, acmeRemotes: ["acme-web"] },
    { ...unnamed, mineRemotes: [...unnamed.mineRemotes, remote] },
    { ...unnamed, acmeRemotes: [...unnamed.acmeRemotes, remote] }
  ] as const)
})

const unlisted: Names = {
  mineFolders: [],
  mineRemotes: ["own"],
  acmeFolders: [],
  acmeRemotes: ["acme-site"],
  hiddenRemotes: ["kept"]
}

/** A list for each of three times, which mostly changes between them. */
const someLists = Effect.fnUntraced(function* (first: Names): Effect.fn.Return<ReadonlyArray<Names>> {
  const next = (names: Names) => Effect.flatMap(chance(0.6), (is) => (is ? edited(names) : Effect.succeed(names)))
  const second = yield* next(first)
  return [first, second, yield* next(second)]
})

/** The session that another begins with or copies, where it is one that does. */
const sourceIf = (is: boolean): Effect.Effect<ReadonlyArray<string>> =>
  is ? Effect.map(Random.choice(["s1", "s2", "s3", "s4"] as const), (one) => [one]) : Effect.succeed([])

/** A machine by chance, with three times and seven threads: two are a private model's copies and one goes on from another. */
export const smallWorld = Effect.gen(function* (): Effect.fn.Return<SmallWorld> {
  const first = yield* someStands
  const second = yield* later(first)
  const third = yield* later(second)
  const threads = yield* Effect.forEach(
    ["s1", "s2", "s3", "s4", "f1", "x1", "x2"],
    Effect.fnUntraced(function* (session): Effect.fn.Return<Used> {
      const isCopy = Str.startsWith("x")(session)
      const isFork = session === "f1"
      const isAway = !isCopy && (yield* chance(0.4))
      const isGrowing = yield* chance(0.5)
      return {
        session,
        home: isAway ? yield* Random.choice([...slots, "link"] as const) : "own",
        first: yield* lines,
        from: isFork ? yield* Random.choice([1, 2] as const) : (yield* chance(0.6)) ? 0 : 1,
        later: isGrowing ? [yield* lines] : [],
        copyOf: yield* sourceIf(isCopy),
        forkOf: yield* sourceIf(isFork),
        isNaming: yield* chance(0.5)
      }
    }),
    { concurrency: 1 }
  )
  return {
    times: [first, second, third],
    threads,
    lists: yield* Effect.flatMap(edited(unlisted), someLists),
    isHomeAbove: yield* chance(0.7)
  }
})

/**
 * A machine on which at most one thing can tell on each session: a file that it opened, the folder it ran in, or a file
 * that its private copy opened where nobody can look. Its folders mostly go after the first run, or others stand there.
 * On a machine where more happens, one mistake is often hidden by another reason to hold the same session.
 */
export const quietWorld = Effect.gen(function* (): Effect.fn.Return<SmallWorld> {
  const { times, threads, lists } = yield* smallWorld
  const [start = yield* someStands, ...rest] = times
  const first = {
    a: yield* Random.choice(["Plain", "Plain", "Own", "CloneOfC", "CloneOfC", "Nothing"] as const),
    b: yield* Random.choice(["Plain", "Own", "Stranger", "Stranger", "Kept", "Nothing"] as const),
    "box/c": yield* Random.choice(["Client", "Damaged"] as const),
    "box/d": yield* Random.choice(["Client", "Damaged"] as const)
  }
  const near = Random.choice(["a", "b"] as const)
  const next = Random.choice(["Nothing", "Nothing", "Own", "Plain"] as const)
  const since = yield* Effect.forEach(
    rest,
    Effect.fnUntraced(function* (now): Effect.fn.Return<Stands> {
      const at = { a: yield* next, b: yield* next, "box/c": yield* next, "box/d": yield* next }
      return { ...now, at, link: yield* near, isShut: false, deleted: [] }
    }),
    { concurrency: 1 }
  )
  const isShut = yield* chance(0.6)
  const usedBy = Effect.fnUntraced(function* (one: Used): Effect.fn.Return<Used> {
    const file = yield* Random.choice(["a.md", "deep/b.md"] as const)
    const opening = (slot: string): Lines => ({ visited: [], opened: [`${slot}/${file}`] })
    const from = (yield* chance(0.3)) ? 1 : 0
    const nothing: Lines = { visited: [], opened: [] }
    const quiet: Used = { ...one, home: "own", from: 0, first: nothing, later: [], copyOf: [], forkOf: [] }
    if (one.session === "f1") return { ...quiet, from: one.from, forkOf: ["s2"] }
    if (one.session === "s1") return quiet
    if (one.session === "s2") return { ...quiet, home: yield* Random.choice(["a", "b", "link"] as const) }
    const isCopy = Str.startsWith("x")(one.session)
    const used = opening(isCopy ? yield* Random.choice(["box/c", "box/d"] as const) : yield* near)
    return { ...quiet, from, first: used, later: A.map(one.later, () => used), copyOf: isCopy ? ["s1"] : [] }
  })
  return {
    times: [{ ...start, at: first, link: yield* near, isShut }, ...since],
    threads: yield* Effect.forEach(threads, usedBy, { concurrency: 1 }),
    // A first list that names one of the folders decides most of it alone.
    lists: yield* Random.choice([
      yield* someLists(unlisted),
      yield* someLists({ ...unlisted, mineFolders: ["."] }),
      yield* someLists({ ...unlisted, mineFolders: ["."], acmeFolders: ["b"] }),
      lists
    ] as const),
    isHomeAbove: true
  }
})

/** The list of owners with those names, for the folder that everything stands in. */
export const listOf = ({ code, names }: { readonly code: string; readonly names: Names }): OwnerList => {
  const folders = A.map((one: string) => (one === "." ? code : `${code}/${one}`))
  const remotes = A.map((one: string) => `git.example/x/${one}`)
  return listing({
    mine: { folders: folders(names.mineFolders), remotes: remotes(names.mineRemotes) },
    acme: { folders: folders(names.acmeFolders), remotes: remotes(names.acmeRemotes) },
    hidden: { remotes: remotes(names.hiddenRemotes) }
  })
}

/** Write a repository as git keeps it, with one remote. Starting git for each would take most of a test's time. */
const repository = Effect.fnUntraced(function* (at: {
  readonly folder: string
  readonly config: string
}): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const git = `${at.folder}/.git`
  yield* Effect.forEach(["objects", "refs"], (one) => fs.makeDirectory(`${git}/${one}`, { recursive: true }), {
    concurrency: 1,
    discard: true
  })
  yield* fs.writeFileString(`${git}/HEAD`, "ref: refs/heads/main\n")
  yield* fs.writeFileString(`${git}/config`, at.config)
})

const remote = (url: string): string =>
  `[core]\n\trepositoryformatversion = 0\n\tbare = false\n[remote "origin"]\n\turl = ${url}\n`

/** Open the folder that can be shut, so that what is in it can be changed and deleted. */
export const openBox = Effect.fnUntraced(function* (
  code: string
): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  yield* fs.makeDirectory(`${code}/box`, { recursive: true })
  yield* fs.chmod(`${code}/box`, 0o700)
})

/** Make the folders what they are at one time. One that is the same as before is left alone. */
export const standAs = Effect.fnUntraced(function* (at: {
  readonly code: string
  readonly now: Stands
  readonly before: ReadonlyArray<Stands>
}): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
  const { code, now, before } = at
  const fs = yield* FileSystem.FileSystem
  yield* openBox(code)
  if (A.isReadonlyArrayEmpty(before))
    yield* repository({ folder: `${code}/own`, config: remote("git@git.example:x/own.git") })
  const configs: Readonly<Record<Exclude<Kind, "Nothing" | "Plain">, string>> = {
    Own: remote("git@git.example:x/own.git"),
    Client: remote("git@git.example:x/acme-site.git"),
    Kept: remote("git@git.example:x/kept.git"),
    Stranger: remote("git@git.example:x/stranger.git"),
    CloneOfB: remote(`${code}/b`),
    CloneOfC: remote(`${code}/box/c`),
    Damaged: "[remote\n"
  }
  yield* Effect.forEach(
    slots,
    Effect.fnUntraced(function* (slot): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
      const kind = now.at[slot]
      if (A.some(before, (one) => one.at[slot] === kind)) return
      const folder = `${code}/${slot}`
      yield* fs.remove(folder, { recursive: true, force: true })
      if (kind === "Nothing") return
      yield* fs.makeDirectory(`${folder}/deep`, { recursive: true })
      yield* fs.writeFileString(`${folder}/a.md`, "Invented.")
      if (kind !== "Plain") yield* repository({ folder, config: configs[kind] })
    }),
    { concurrency: 1, discard: true }
  )
  yield* fs.remove(`${code}/link`, { force: true })
  yield* fs.symlink(`${code}/${now.link}`, `${code}/link`)
  if (now.isShut) yield* fs.chmod(`${code}/box`, 0o000)
})

/** Write the threads of a machine into a folder of projects, named by the given rule and with their paths in its order. */
export const plantAll = Effect.fnUntraced(function* (at: {
  readonly projects: string
  readonly code: string
  readonly threads: ReadonlyArray<Used>
  readonly named: (session: string) => string
  readonly inOrder: (paths: ReadonlyArray<string>) => ReadonlyArray<string>
  readonly now: Stands
  readonly time: number
}): Effect.fn.Return<void, PlannedFails, PlannedNeeds> {
  const { projects, code, threads, named, inOrder, now, time } = at
  const fs = yield* FileSystem.FileSystem
  yield* fs.remove(projects, { recursive: true, force: true })
  yield* Effect.forEach(
    A.filter(threads, ({ session, from }) => from <= time && !A.contains(now.deleted, session)),
    (one) => {
      const session = named(one.session)
      const folder = `${code}/${one.home}`
      const linesOf =
        (by: string) =>
        ({ visited, opened: files }: Lines): ReadonlyArray<string> => [
          ...A.map(
            inOrder(visited),
            (place) =>
              `{"type":"user","uuid":"${by}-on","cwd":"${code}/${place}","message":{"content":"Go on here."}}\n`
          ),
          ...A.map(inOrder(files), (file) => opened({ file: `${code}/${file}`, session: by }))
        ]
      const link = (of: string): string => `{"type":"derived-from","sessions":[{"id":"${named(of)}","via":"fork"}]}\n`
      const ends = [
        ...linesOf(session)(one.first),
        ...A.flatMap(one.copyOf, (of) => [link(of), ...A.makeBy(now.grown + 1, () => modelLine("private/one"))]),
        ...A.flatMap(one.from < time ? one.later : [], linesOf(session))
      ]
      const sources = A.filter(threads, (source) => A.contains(one.forkOf, source.session))
      const begun = A.map(sources, (source) => {
        const of = named(source.session)
        const first = A.join(linesOf(of)(source.first), "")
        const names = one.isNaming ? link(source.session) : ""
        return transcriptOf({ session: of, folder: `${code}/${source.home}`, turns: 2, ends: first + names })
      })
      const text = A.join(begun, "") + transcriptOf({ session, folder, turns: 2, ends: A.join(ends, "") })
      return Effect.flatMap(plant({ projects, session, folder }), (file) =>
        // A file whose length and time are as before is one that nobody wrote to since.
        Effect.andThen(fs.writeFileString(file, text), fs.utimes(file, 0, 0))
      )
    },
    { concurrency: 1, discard: true }
  )
})
