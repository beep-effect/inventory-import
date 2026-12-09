/**
 * What a change to `bun.lock` reaches, read from the lock on both sides: the workspaces whose resolved packages
 * changed, or every job when that cannot be told. A rule file of the profile.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import { identity } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { jsoncOf } from "../../Text.schema.ts"
import { LockReach } from "./CheckProfile.schema.ts"

/** A map as the lock writes it, each value as written: the lock's sections, a section, an entry's metadata. */
const Keyed = S.Record(S.String, S.Unknown).pipe(
  withStatics((codec) => ({
    decodeUnknownOption: S.decodeUnknownOption(codec)
  }))
)
type Keyed = typeof Keyed.Type

const decodeLock = S.decodeOption(jsoncOf(Keyed))

/** The sections a workspace's entry or a package's metadata lists dependency names in. */
const dependencySections = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"] as const

/** A field of a value that is a map, read as a map; none when either is not. */
const keyedField =
  (field: string) =>
  (value: unknown): O.Option<Keyed> =>
    O.flatMap(Keyed.decodeUnknownOption(value), (keyed) => O.flatMap(R.get(keyed, field), Keyed.decodeUnknownOption))

/** The names a value lists in its dependency sections, when it is a map; none otherwise. */
const namesIn = (value: unknown): ReadonlyArray<string> =>
  A.flatMap(dependencySections, (section) => O.match(keyedField(section)(value), { onNone: A.empty, onSome: R.keys }))

/** One side of the change: its workspaces by folder and its packages by key, as written. */
interface Side {
  readonly workspaces: Keyed
  readonly packages: Keyed
}

/** The keys whose value differs between two maps, a key on one side only among them. */
const changedKeys = ({ before, after }: { readonly before: Keyed; readonly after: Keyed }): ReadonlyArray<string> =>
  A.filter(A.dedupe([...R.keys(before), ...R.keys(after)]), (key) => !Eq.equals(R.get(before, key), R.get(after, key)))

/** A package entry that is a workspace's own (`name@workspace:folder`): the workspace graph carries that edge. */
const isWorkspaceEntry = (entry: unknown): boolean =>
  A.isArray(entry) && O.exists(A.head(entry), (first) => P.isString(first) && Str.includes("@workspace:")(first))

/**
 * The keys a name asked from a key may resolve to: nested under the asker (`parent/name`, at each prefix of the
 * asker's key that ends at a slash) or hoisted (`name`). Every one present is taken, so a nesting read the wrong way
 * reaches more, never less.
 */
const candidates = ({ parent, name }: Asked): ReadonlyArray<string> => {
  const parts = Str.split("/")(parent)
  const prefixes = Str.isNonEmpty(parent)
    ? A.map(A.range(1, parts.length), (count) => A.join(A.take(parts, count), "/"))
    : A.empty<string>()
  return [...A.map(prefixes, (prefix) => `${prefix}/${name}`), name]
}

/** A dependency name asked by a key of the lock: a package's key, or a workspace's package name. */
interface Asked {
  readonly parent: string
  readonly name: string
}

/** The package name a value of the lock gives, when it is a map that names one. */
const nameIn = (value: unknown): O.Option<string> =>
  O.flatMap(Keyed.decodeUnknownOption(value), (keyed) =>
    R.get(keyed, "name").pipe(
      O.filter(P.isString),
      O.filter((name) => Str.isNonEmpty(name))
    )
  )

/**
 * Whether a workspace's dependencies, followed through the packages they resolve to (dependencies, optional ones and
 * peers, optional peers among them), meet a changed package. The walk stops at another workspace's entry: the
 * workspace graph carries that edge.
 */
const meets =
  ({ side, changed }: { readonly side: Side; readonly changed: HashSet.HashSet<string> }) =>
  (folder: string): boolean => {
    const entry = O.getOrUndefined(R.get(side.workspaces, folder))
    const self = O.getOrElse(nameIn(entry), () => "")
    const step = ({
      frontier,
      seen
    }: {
      readonly frontier: ReadonlyArray<Asked>
      readonly seen: HashSet.HashSet<string>
    }): boolean => {
      const keys: ReadonlyArray<string> = A.dedupe(
        A.filter(
          A.flatMap(frontier, (asked) => candidates(asked)),
          (key: string) => R.has(side.packages, key) && !HashSet.has(seen, key)
        )
      )
      if (!A.isReadonlyArrayNonEmpty(keys)) return false
      if (A.some(keys, (key) => HashSet.has(changed, key))) return true
      const next = A.flatMap(keys, (key: string): ReadonlyArray<Asked> => {
        const tuple = O.getOrUndefined(R.get(side.packages, key))
        return A.isArray(tuple) && !isWorkspaceEntry(tuple)
          ? A.map(A.flatMap(tuple, namesIn), (name): Asked => ({ parent: key, name }))
          : A.empty<Asked>()
      })
      return step({ frontier: next, seen: HashSet.union(seen, HashSet.fromIterable(keys)) })
    }
    return step({
      frontier: A.map(namesIn(entry), (name): Asked => ({ parent: self, name })),
      seen: HashSet.empty()
    })
  }

/** The root workspace's key in the lock: its tools are what every task runs. */
const root = ""

/** One side of the lock, or none when it does not read. */
const sideOf = (text: string): O.Option<{ readonly sections: Keyed; readonly side: Side }> =>
  O.flatMap(decodeLock(text), (sections) =>
    O.map(
      O.all([
        Keyed.decodeUnknownOption(R.get(sections, "workspaces").pipe(O.getOrElse(() => ({})))),
        Keyed.decodeUnknownOption(R.get(sections, "packages").pipe(O.getOrElse(() => ({}))))
      ]),
      ([workspaces, packages]) => ({ sections, side: { workspaces, packages } })
    )
  )

/**
 * What a change to the lockfile reaches, from its text before and after: none for a side where the file is absent.
 * `Everything` when a side is absent or does not read, when a section other than `workspaces` and `packages` changed
 * (the root manifest writes them: `catalog`, `overrides`, `patchedDependencies`, `trustedDependencies`, the lock's
 * own version), when the root workspace's entry changed or its dependencies meet a changed package, or when a
 * reached workspace names no package. Otherwise `Workspaces`: each workspace whose own entry changed, or whose
 * dependencies, followed on either side, meet a package whose entry was added, removed or changed; by the names its
 * entry gives on either side.
 *
 * @category converting
 */
export const lockReach = (options: {
  readonly before: O.Option<string>
  readonly after: O.Option<string>
}): LockReach => Result.match(compared(options), { onFailure: identity, onSuccess: reachOf })

const everything = (why: string): LockReach => LockReach.cases.Everything.make({ why })

/** Why the two sides cannot be compared: one is absent, or one does not read. */
const unreadWhy = (options: { readonly before: O.Option<string>; readonly after: O.Option<string> }): string =>
  O.isNone(options.before)
    ? "it is new, so no two sides can be compared"
    : O.isNone(options.after)
      ? "it is gone, so no two sides can be compared"
      : "a side of it does not read as a lockfile"

/** The sections other than `workspaces` and `packages` that differ between two sides. */
const rootSections = (sides: {
  readonly before: { readonly sections: Keyed }
  readonly after: { readonly sections: Keyed }
}): ReadonlyArray<string> =>
  A.filter(
    changedKeys({ before: sides.before.sections, after: sides.after.sections }),
    (key) => key !== "workspaces" && key !== "packages"
  )

/** Both sides of the lock, when both read and only `workspaces` and `packages` differ; why not, otherwise. */
const compared = (options: {
  readonly before: O.Option<string>
  readonly after: O.Option<string>
}): Result.Result<ReadonlyArray<Side>, LockReach> =>
  O.match(O.all({ before: O.flatMap(options.before, sideOf), after: O.flatMap(options.after, sideOf) }), {
    onNone: () => Result.fail(everything(unreadWhy(options))),
    onSome: (sides) => {
      const sections = rootSections(sides)
      return A.isReadonlyArrayNonEmpty(sections)
        ? Result.fail(
            everything(`its ${A.join(sections, ", ")} changed, which the root manifest writes for every workspace`)
          )
        : Result.succeed([sides.before.side, sides.after.side])
    }
  })

/** The workspaces a change between two readable sides reaches, by the names their entries give on either side. */
const reachOf = (sides: ReadonlyArray<Side>): LockReach => {
  const [before = noSide, after = noSide] = sides
  const ownChanged = changedKeys({ before: before.workspaces, after: after.workspaces })
  const changed = HashSet.fromIterable(changedKeys({ before: before.packages, after: after.packages }))
  const folders = A.dedupe(A.flatMap(sides, (side) => R.keys(side.workspaces)))
  const reached = A.dedupe([
    ...ownChanged,
    ...A.filter(folders, (folder) => A.some(sides, (side) => meets({ side, changed })(folder)))
  ])
  if (A.contains(reached, root)) return everything("it reaches the root workspace, whose tools every task runs")
  const named = A.map(reached, (folder) => ({
    folder,
    names: A.dedupe(A.flatMap(sides, (side) => R.get(side.workspaces, folder).pipe(O.flatMap(nameIn), O.toArray)))
  }))
  return O.match(
    A.findFirst(named, ({ names }) => !A.isReadonlyArrayNonEmpty(names)),
    {
      onSome: ({ folder }) => everything(`it reaches ${folder}, whose entry names no package`),
      onNone: () => LockReach.cases.Workspaces.make({ names: A.dedupe(A.flatMap(named, ({ names }) => names)) })
    }
  )
}

/** A side with nothing in it. */
const noSide: Side = { workspaces: {}, packages: {} }
