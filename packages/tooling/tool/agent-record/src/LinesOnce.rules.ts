/**
 * How many different lines of a thread ran in which folder, where several of its files can hold the same line.
 *
 * **Details**
 *
 * The one thing not to break: where nobody can tell whether two lines are the same, the count must not make a thread the
 * person's. In the person's folders only lines count that are certainly different ones, and anywhere else all that may be.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { distinct } from "./WrittenPaths.rules.ts"

/**
 * Some lines of a session that ran in one folder
 *
 * @category models
 */
export interface LinesIn {
  readonly session: string
  readonly folder: string
  readonly lines: number
}

/**
 * Lines of a session in one folder that are certainly different from all others counted, and those that may be the same
 *
 * @category models
 */
export interface CountedLines extends LinesIn {
  /** How many more there are that another file of the thread may hold too. */
  readonly maybe: number
}

/**
 * A line that ran in a folder, with what tells it from every other
 *
 * @category models
 */
export interface NamedLine {
  readonly file: string
  readonly session: string
  readonly folder: string
  readonly id: O.Option<string>
  /** The line that it says it was copied from. */
  readonly copyOf: O.Option<string>
}

/** A reading as one text, which tells it from any other that differs. */
const inWords = (reading: ReadonlyArray<LinesIn>): string =>
  A.join(
    A.map(reading, ({ session, folder, lines }) => `${session} ${folder} ${lines}`),
    "\n"
  )

const linesIn = (reading: ReadonlyArray<LinesIn>): number => Num.sumAll(A.map(reading, ({ lines }) => lines))

/**
 * Count the lines of several readings of one thread, each of which holds no line twice.
 *
 * **Details**
 *
 * One reading can hold lines of another, and nothing says which. The longest one's are certainly different lines. All
 * those of the others may be among them. Of two that are equally long, the names decide which one comes first, so that
 * the answer does not depend on the order in which the files were found.
 *
 * @category getters
 */
export const countedOnce = (readings: ReadonlyArray<ReadonlyArray<LinesIn>>): ReadonlyArray<CountedLines> => {
  const longestFirst = Order.combine(Order.mapInput(Order.flip(Num.Order), linesIn), Order.mapInput(Str.Order, inWords))
  const ordered = A.sort(readings, longestFirst)
  return A.flatMap(ordered, (reading, place) =>
    A.map(reading, ({ session, folder, lines }) =>
      place === 0 ? { session, folder, lines, maybe: 0 } : { session, folder, lines: 0, maybe: lines }
    )
  )
}

/** The line that a copy was first made from, or nothing where the copies lead round in a circle. */
const firstOf =
  (sources: HashMap.HashMap<string, string>) =>
  (id: string): O.Option<string> => {
    const follow = ({ at, seen }: { readonly at: string; readonly seen: HashSet.HashSet<string> }): O.Option<string> =>
      HashMap.get(sources, at).pipe(
        O.match({
          onNone: () => O.some(at),
          onSome: (source) =>
            HashSet.has(seen, source) ? O.none() : follow({ at: source, seen: HashSet.add(seen, source) })
        })
      )
    return follow({ at: id, seen: HashSet.make(id) })
  }

/** How many of some lines ran in each folder of each session. */
const counted = (lines: ReadonlyArray<Omit<LinesIn, "lines">>): ReadonlyArray<LinesIn> =>
  A.flatMap(R.values(A.groupBy(lines, ({ session }) => session)), (ofSession) =>
    A.map(R.values(A.groupBy(ofSession, ({ folder }) => folder)), (same) => ({
      session: same[0].session,
      folder: same[0].folder,
      lines: same.length
    }))
  )

/** Lines by the one that each was first made from, so that all copies of a line have the same identifier. */
const byFirst = (lines: ReadonlyArray<NamedLine>): ReadonlyArray<Omit<NamedLine, "copyOf">> => {
  const sources = HashMap.fromIterable(
    A.filterMap(
      lines,
      Filter.fromPredicateOption(({ id, copyOf }) => O.filter(O.all([id, copyOf]), ([line, source]) => line !== source))
    )
  )
  const first = firstOf(sources)
  return A.map(lines, ({ file, session, folder, id, copyOf }) => ({
    file,
    session,
    folder,
    id: copyOf.pipe(
      O.orElse(() => id),
      O.flatMap(first)
    )
  }))
}

/**
 * How many different lines of one file ran in each folder, the folders in the order they first come up in.
 *
 * **Details**
 *
 * A file can hold the same line twice. Lines without an identifier are taken as different ones.
 *
 * @see {@link readingsOf} for the lines of several files
 * @category getters
 */
export const inOneFile = (
  lines: ReadonlyArray<Pick<NamedLine, "folder" | "id" | "copyOf">>
): ReadonlyArray<Omit<LinesIn, "session">> => {
  const told = byFirst(A.map(lines, (line) => ({ ...line, file: "", session: "" })))
  return A.map(R.toEntries(A.groupBy(told, ({ folder }) => folder)), ([folder, ran]) => {
    const named = A.getSomes(A.map(ran, ({ id }) => id))
    return { folder, lines: distinct(named).length + (ran.length - named.length) }
  })
}

/**
 * The lines of a thread's files as readings that each hold a line once.
 *
 * **Details**
 *
 * A copied line keeps the identifier of its source or names it. It belongs to the session that holds the most lines of
 * all those that hold it, and the others keep only what that one lacks. Such a rest is a reading of its own, because
 * some of its lines may have been written anew with other identifiers. So are the lines without an identifier, and those
 * that ran in another folder by another copy.
 *
 * @see {@link countedOnce} for what is made of them
 * @category getters
 */
export const readingsOf = (lines: ReadonlyArray<NamedLine>): ReadonlyArray<ReadonlyArray<LinesIn>> => {
  const told = byFirst(lines)
  const named = R.values(
    A.groupBy(
      A.filter(told, ({ id }) => O.isSome(id)),
      ({ id }) => O.getOrElse(id, () => "")
    )
  )
  const holders = A.flatMap(named, (same) => distinct(A.map(same, ({ session }) => session)))
  const held = A.groupBy(holders, identity)
  const lengthOf = ({ session }: Pick<NamedLine, "session">): number =>
    R.get(held, session).pipe(
      O.map(A.length),
      O.getOrElse(() => 0)
    )
  const longestFirst = Order.combine(
    Order.mapInput(Order.flip(Num.Order), lengthOf),
    Order.mapInput(Str.Order, ({ session }: Pick<NamedLine, "session">) => session)
  )
  const shared = A.map(named, (same) => A.sort(same, longestFirst))
  const bySession = A.groupBy(
    A.map(shared, ([line]) => line),
    ({ session }) => session
  )
  const elsewhere = A.flatMap(shared, ([line, ...others]) => A.filter(others, ({ folder }) => folder !== line.folder))
  const unnamed = A.groupBy(
    A.filter(told, ({ id }) => O.isNone(id)),
    ({ file }) => file
  )
  return A.map([...R.values(bySession), ...R.values(unnamed), ...A.map(elsewhere, A.of)], counted)
}
