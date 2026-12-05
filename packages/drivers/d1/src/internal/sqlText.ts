/**
 * SQL text read as SQLite reads it, for comparing a table's declaration with what a database stores: comments taken
 * out, known column names unquoted, spacing made one form, string literals kept exactly. Each reader here walks the
 * text once, knowing whether it is inside a string literal, a quoted identifier or a comment, so a `CHECK` or a comma
 * inside a literal or a comment is never read as SQL.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

/** Where a reader is in SQL text. */
const Place = LiteralKit(["Code", "Literal", "Identifier", "LineComment", "BlockComment"])
type Place = typeof Place.Type

/** One character of SQL text and where it stands. */
interface Read {
  readonly char: string
  readonly place: Place
}

/** The quote that opens and closes each quoted place. */
const quoteOf = (place: Place): string => (place === "Literal" ? "'" : '"')

/**
 * Each character of `sql` with where it stands. A quote that opens or ends a literal or an identifier counts as inside
 * it, and a doubled quote (`''`, `""`) stays inside, as SQLite reads them.
 */
const readOf = (sql: string): ReadonlyArray<Read> => {
  const chars = A.fromIterable(sql)
  const nextIs =
    (index: number) =>
    (char: string): boolean =>
      O.exists(A.get(chars, index + 1), (next) => next === char)
  const walk = function* (): Iterable<Read> {
    let place: Place = "Code"
    for (let index = 0; index < chars.length; index += 1) {
      const char = chars[index]
      if (char === undefined) continue
      if (place === "Code") {
        if (char === "-" && nextIs(index)("-")) place = "LineComment"
        else if (char === "/" && nextIs(index)("*")) place = "BlockComment"
        else if (char === "'") place = "Literal"
        else if (char === '"') place = "Identifier"
        yield { char, place }
        continue
      }
      yield { char, place }
      if (place === "Literal" || place === "Identifier") {
        const quote = quoteOf(place)
        if (char !== quote) continue
        if (nextIs(index)(quote)) {
          yield { char: quote, place }
          index += 1
        } else place = "Code"
      } else if (place === "LineComment") {
        if (char === "\n") place = "Code"
      } else if (char === "*" && nextIs(index)("/")) {
        yield { char: "/", place }
        index += 1
        place = "Code"
      }
    }
  }
  return A.fromIterable(walk())
}

/** Whether a character stands in a comment. */
const inComment = (read: Read): boolean => read.place === "LineComment" || read.place === "BlockComment"

/** `sql` with each comment made one space. */
const withoutComments = (sql: string): ReadonlyArray<Read> => {
  const read = readOf(sql)
  return A.filterMap(read, (here, index) => {
    if (!inComment(here)) return Result.succeed(here)
    const startsOne = O.match(A.get(read, index - 1), {
      onNone: () => true,
      onSome: (before) => before.place !== here.place
    })
    return startsOne ? Result.succeed({ char: " ", place: "Code" as const }) : Result.failVoid
  })
}

/** The characters of `read`, as text. */
const textOf = (read: ReadonlyArray<Read>): string =>
  A.join(
    A.map(read, (here) => here.char),
    ""
  )

/**
 * SQL text in one written form: comments out, known column names unquoted, every run of spaces one
 * space, none at either end, after `(` or before `)` and `,`, one after `,`; a string literal kept exactly.
 * `"role" IN ('a','b')` and `role IN ( 'a', 'b' )` are both `role IN ('a', 'b')`.
 *
 * @category rules
 */
export const sqlText: {
  (columns: ReadonlyArray<string>): (sql: string) => string
  (sql: string, columns: ReadonlyArray<string>): string
} = dual(2, (sql: string, columns: ReadonlyArray<string>): string => {
  const read = withoutComments(sql)
  const pieces = function* (): Iterable<string> {
    let quoted = ""
    let last = ""
    let space = false
    for (const [here, index] of Iterable.zip(read, Iterable.range(0))) {
      if (here.place === "Identifier") {
        quoted += here.char
        if (read[index + 1]?.place === "Identifier") continue
        const name = Str.slice(quoted, 1, -1)
        last = /^[A-Za-z_][A-Za-z0-9_]*$/u.test(name) && A.contains(columns, name) ? name : quoted
        if (space) yield " "
        yield last
        quoted = ""
        space = false
      } else if (here.place === "Code" && /\s/u.test(here.char)) {
        space = space || (Str.isNonEmpty(last) && last !== "(")
      } else if (here.place === "Literal" && here.char === " ") {
        if (space) yield " "
        space = true
      } else {
        const comma = here.place === "Code" && here.char === ","
        if (space && !comma && !(here.place === "Code" && here.char === ")")) yield " "
        last = here.char
        yield last
        space = comma
      }
    }
  }
  return A.join(A.fromIterable(pieces()), "")
})

/** Where a group starts in read SQL: the characters and the index of its `(`. */
interface GroupAt {
  readonly read: ReadonlyArray<Read>
  readonly open: number
}

/** The characters inside the group that opens at `open` (a `(` of code), and the index of its `)`; none when it never closes. */
const groupFrom = ({
  read,
  open
}: GroupAt): O.Option<{ readonly inside: ReadonlyArray<Read>; readonly end: number }> => {
  const depths = A.scan(A.drop(read, open), 0, (depth, here) =>
    here.place !== "Code" ? depth : here.char === "(" ? depth + 1 : here.char === ")" ? depth - 1 : depth
  )
  // `depths` starts with the depth before the `(`, so the depth after the character at `open + k` is `depths[k + 1]`.
  return O.map(
    A.findFirstIndex(A.drop(depths, 1), (depth) => depth === 0),
    (closes) => ({ inside: A.take(A.drop(read, open + 1), closes - 1), end: open + closes })
  )
}

/** The code of `read` with every literal, identifier and comment character made `_`, so a search finds only SQL. */
const codeOnly = (read: ReadonlyArray<Read>): string =>
  A.join(
    A.map(read, (here) => (here.place === "Code" ? here.char : "_")),
    ""
  )

/** Whether the predicate mentions this column outside string literals and comments. */
export const mentionsColumn: {
  (column: string): (predicate: string) => boolean
  (predicate: string, column: string): boolean
} = dual(2, (predicate: string, column: string): boolean => {
  const code = codeOnly(withoutComments(sqlText(predicate, [column])))
  return A.some(A.fromIterable(Str.matchAll(code, /[A-Za-z_][A-Za-z0-9_]*/gu)), (word) => word[0] === column)
})

/**
 * A check found in a table's SQL: its name, when `CONSTRAINT <name>` comes just before it, and its condition as
 * written.
 */
export interface CheckText {
  readonly name: O.Option<string>
  readonly sql: string
}

const checkWord = /\bCHECK\s*\(/giu
const constraintBefore = /\bCONSTRAINT\s+(\S+)\s*$/diu

/**
 * Every `CHECK (...)` of a `CREATE TABLE` statement, a column's and the table's, in the order they are written: its
 * name when `CONSTRAINT <name>` stands just before it, unquoted, and its condition as written.
 *
 * @category rules
 */
export const checksIn = (createTable: string): ReadonlyArray<CheckText> => {
  const read = withoutComments(createTable)
  const code = codeOnly(read)
  return A.filterMap(
    A.fromIterable(Str.matchAll(code, checkWord)),
    Filter.fromPredicateOption((found) =>
      O.flatMap(O.fromNullishOr(found.index), (at) =>
        O.map(groupFrom({ read, open: at + found[0].length - 1 }), ({ inside }) => {
          const name = O.flatMap(O.fromNullishOr(constraintBefore.exec(Str.takeLeft(code, at))), (match) =>
            O.map(O.fromNullishOr(match.indices?.[1]), ([start, end]) =>
              Str.replaceAll('"', "")(textOf(A.take(A.drop(read, start), end - start)))
            )
          )
          return { name, sql: textOf(inside) }
        })
      )
    )
  )
}

const onTable = /\bON\s+\S+?\s*\(/iu

/**
 * The parts of the key of a `CREATE INDEX ... ON <table> (...)` statement, each as written (its collation and order
 * included), split at the commas that are not inside a literal or a parenthesis. None when the statement has no list.
 *
 * @category rules
 */
export const indexPartsIn = (createIndex: string): ReadonlyArray<string> => {
  const read = withoutComments(createIndex)
  return O.match(
    O.flatMap(O.fromNullishOr(onTable.exec(codeOnly(read))), (on) =>
      groupFrom({ read, open: on.index + on[0].length - 1 })
    ),
    {
      onNone: A.empty<string>,
      onSome: ({ inside }) => {
        const depths = A.scan(inside, 0, (depth, here) =>
          here.place !== "Code" ? depth : here.char === "(" ? depth + 1 : here.char === ")" ? depth - 1 : depth
        )
        const cuts = A.filterMap(inside, (here, index) =>
          here.place === "Code" && here.char === "," && O.exists(A.get(depths, index), (depth) => depth === 0)
            ? Result.succeed(index)
            : Result.failVoid
        )
        const starts = A.prepend(
          A.map(cuts, (cut) => cut + 1),
          0
        )
        const ends = A.append(cuts, inside.length)
        return A.map(A.zip(starts, ends), ([start, end]) =>
          sqlText(textOf(A.take(A.drop(inside, start), end - start)), [])
        )
      }
    }
  )
}
