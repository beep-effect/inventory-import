/**
 * The nodes of one in-memory volume by absolute path, and how a path is resolved through the symbolic links in it.
 *
 * **Details**
 *
 * A node is kept under its real path only: a path that runs through a link is resolved segment by segment, each
 * link's target taking the place of the link, as a POSIX kernel resolves it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import { pipe } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import * as Str from "effect/String"

export type Node = Data.TaggedEnum<{
  readonly File: { readonly ino: bigint; readonly bytes: Uint8Array }
  readonly Directory: { readonly ino: bigint }
  readonly Link: { readonly ino: bigint; readonly target: string }
}>

/**
 * One thing on the volume, a file with its bytes, a folder, or a symbolic link with its stored target: the
 * constructors and matchers of a {@link Node}.
 *
 * @category constructors
 */
export const Node = Data.taggedEnum<Node>()

/**
 * One volume: its nodes by real absolute path and the counter its inode numbers come from.
 *
 * @category models
 */
export interface Store {
  readonly nodes: MutableHashMap.MutableHashMap<string, Node>
  readonly counter: MutableRef.MutableRef<number>
}

/**
 * Where a path led: the real path it names and the node there, if one is.
 *
 * @category models
 */
export interface Resolved {
  readonly path: string
  readonly node: O.Option<Node>
}

/**
 * A path to resolve on a volume, and whether a link in its last segment is followed.
 *
 * @category models
 */
export interface Lookup {
  readonly store: Store
  readonly path: string
  readonly follow: boolean
}

/** How far a resolution has come: the real folder reached, the segments still to walk and the links followed. */
interface Walk {
  readonly store: Store
  readonly follow: boolean
  readonly at: string
  readonly left: ReadonlyArray<string>
  readonly hops: number
}

/** A walk about to enter one more name. */
interface Entry {
  readonly walk: Walk
  readonly segment: string
}

/** A walk about to follow one link. */
interface Hop {
  readonly walk: Walk
  readonly target: string
}

/** The most links one resolution follows before it fails as a loop, as Linux's `MAXSYMLINKS` allows. */
const maxHops = 40

/**
 * A fresh inode number from the volume's counter.
 *
 * @category constructors
 */
export const nextIno = (store: Store): bigint => {
  const value = MutableRef.get(store.counter)
  MutableRef.set(store.counter, value + 1)
  return BigInt(value)
}

/**
 * A new volume that holds only its root folder.
 *
 * @category constructors
 */
export const makeStore = (): Store => {
  const store: Store = { nodes: MutableHashMap.empty(), counter: MutableRef.make(1) }
  MutableHashMap.set(store.nodes, "/", Node.Directory({ ino: nextIno(store) }))
  return store
}

/**
 * The segments of a path that name something: empty and `.` segments dropped, `..` kept.
 *
 * @category converting
 */
export const segmentsOf = (path: string): ReadonlyArray<string> =>
  pipe(
    Str.split(path, "/"),
    A.filter((segment) => Str.isNonEmpty(segment) && segment !== ".")
  )

/**
 * A path as its segments spell it from the root, so a trailing `/` or a `.` names the same thing.
 *
 * @category converting
 */
export const normalPath = (path: string): string => `/${A.join(segmentsOf(path), "/")}`

/**
 * The real folder that holds a real path; the root holds itself.
 *
 * @category getters
 */
export const parentOf = (path: string): string =>
  O.match(Str.lastIndexOf("/")(path), {
    onNone: () => "/",
    onSome: (cut) => (cut === 0 ? "/" : Str.slice(0, cut)(path))
  })

/**
 * The real path of a name inside a real folder.
 *
 * @category constructors
 */
export const childOf =
  (folder: string): ((name: string) => string) =>
  (name) =>
    folder === "/" ? `/${name}` : `${folder}/${name}`

/**
 * Every real path on the volume.
 *
 * @category getters
 */
export const pathsOf = (store: Store): ReadonlyArray<string> => store.nodes.pipe(MutableHashMap.keys, A.fromIterable)

/** The resolution that has walked every segment: the folder it stands in. */
const standing = (state: Walk): Resolved => ({ path: state.at, node: MutableHashMap.get(state.store.nodes, state.at) })

/** Where a resolution ends: the path and node it reached, or the reason it could not. */
type Resolution = Result.Result<Resolved, PlatformError.SystemErrorTag>

/** One more segment walked: `..` climbs, a name is entered. */
const walk = (state: Walk): Resolution =>
  A.matchLeft(state.left, {
    onEmpty: () => Result.succeed(standing(state)),
    onNonEmpty: (segment, rest) =>
      segment === ".."
        ? walk({ ...state, at: parentOf(state.at), left: rest })
        : enter({ walk: { ...state, left: rest }, segment })
  })

/** A name entered from the folder reached: what it holds decides whether the walk goes on. */
const enter = ({ segment, walk: state }: Entry): Resolution => {
  const path = childOf(state.at)(segment)
  const last = A.isReadonlyArrayEmpty(state.left)
  return state.store.nodes.pipe(
    MutableHashMap.get(path),
    O.match({
      onNone: (): Resolution => (last ? Result.succeed({ path, node: O.none() }) : Result.fail("NotFound")),
      onSome: (node): Resolution =>
        Node.$match(node, {
          File: (): Resolution => (last ? Result.succeed({ path, node: O.some(node) }) : Result.fail("BadResource")),
          Directory: (): Resolution => walk({ ...state, at: path }),
          Link: ({ target }): Resolution =>
            last && !state.follow ? Result.succeed({ path, node: O.some(node) }) : through({ walk: state, target })
        })
    })
  )
}

/** A link followed: its target's segments walked before the ones left, from the root when the target is absolute. */
const through = ({ target, walk: state }: Hop): Resolution =>
  state.hops >= maxHops
    ? Result.fail("BadResource")
    : walk({
        ...state,
        at: Str.startsWith("/")(target) ? "/" : state.at,
        left: A.appendAll(segmentsOf(target), state.left),
        hops: state.hops + 1
      })

/**
 * The real path a path names and the node there, or the reason it names nothing that could be.
 *
 * **Details**
 *
 * A missing last segment is no failure: it resolves to the path a new node there would take. A missing folder on
 * the way fails `NotFound`, a file on the way or a loop of links `BadResource`, as `ENOTDIR` and `ELOOP` do.
 *
 * @category getters
 */
export const resolve = (lookup: Lookup): Result.Result<Resolved, PlatformError.SystemErrorTag> =>
  walk({ store: lookup.store, follow: lookup.follow, at: "/", left: segmentsOf(lookup.path), hops: 0 })
