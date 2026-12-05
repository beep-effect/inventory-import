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

/** A walk through SQL text: where it is, whether the next character was already read, and what it has read. */
interface Walk {
  readonly place: Place
  readonly skip: boolean
  readonly read: ReadonlyArray<Read>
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
  const start: Walk = { place: "Code", skip: false, read: [] }
  return A.reduce(chars, start, (walk, char, index): Walk => {
    if (walk.skip) return { ...walk, skip: false }
    if (walk.place === "Code") {
      const opens: Place =
        char === "-" && nextIs(index)("-")
          ? "LineComment"
          : char === "/" && nextIs(index)("*")
            ? "BlockComment"
            : char === "'"
              ? "Literal"
              : char === '"'
                ? "Identifier"
                : "Code"
      return { place: opens, skip: false, read: A.append(walk.read, { char, place: opens }) }
    }
    const read = A.append(walk.read, { char, place: walk.place })
    if (walk.place === "Literal" || walk.place === "Identifier") {
      const quote = quoteOf(walk.place)
      if (char !== quote) return { ...walk, read }
      if (nextIs(index)(quote)) return { ...walk, skip: true, read: A.append(read, { char: quote, place: walk.place }) }
      return { ...walk, place: "Code", read }
    }
    if (walk.place === "LineComment") return { ...walk, place: char === "\n" ? "Code" : walk.place, read }
    if (char === "*" && nextIs(index)("/")) {
      return { place: "Code", skip: true, read: A.append(read, { char: "/", place: walk.place }) }
    }
    return { ...walk, read }
  }).read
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

/** Whether `out` ends with `char`. */
const endsWith =
  (char: string) =>
  (out: ReadonlyArray<string>): boolean =>
    O.exists(A.last(out), (last) => last === char)

/**
 * SQL text in one written form: comments out, known column names unquoted, every run of spaces one
 * space, none at either end, after `(` or before `)` and `,`, one after `,`; a string literal kept exactly.
 * `"role" IN ('a','b')` and `role IN ( 'a', 'b' )` are both `role IN ('a', 'b')`.
 *
 * @category formatting
 */
export const sqlText: {
  /**
   * Data-last. Capture the known columns before normalizing SQL.
   *
   * **Example** (Use the same column names across differently quoted predicates)
   *
   * ```ts
   * import { sqlText } from "./sqlText.ts"
   *
   * const normalize = sqlText(["role"])
   * normalize('"role" IS NULL') === normalize("role IS NULL")
   * // => true
   * ```
   */
  (columns: ReadonlyArray<string>): (sql: string) => string
  /**
   * Data-first. Normalize the SQL with the known columns in one call.
   *
   * **Example** (Remove comments without changing a quoted literal)
   *
   * ```ts
   * import { sqlText } from "./sqlText.ts"
   *
   * sqlText("role IN ('admin',  'a  b') -- a note", ["role"])
   * // => "role IN ('admin', 'a  b')"
   * ```
   */
  (sql: string, columns: ReadonlyArray<string>): string
} = dual(2, (sql: string, columns: ReadonlyArray<string>): string => {
  const out: Array<string> = []
  const read = withoutComments(sql)
  let quoted = ""
  A.forEach(read, (here, index) => {
    if (here.place === "Identifier") {
      quoted += here.char
      if (read[index + 1]?.place !== "Identifier") {
        const name = Str.slice(quoted, 1, -1)
        out.push(/^[A-Za-z_][A-Za-z0-9_]*$/u.test(name) && A.contains(columns, name) ? name : quoted)
        quoted = ""
      }
      return
    }
    if (here.place !== "Code") {
      out.push(here.char)
      return
    }
    if (/\s/u.test(here.char)) {
      if (A.isReadonlyArrayNonEmpty(out) && !endsWith(" ")(out) && !endsWith("(")(out)) out.push(" ")
      return
    }
    if ((here.char === ")" || here.char === ",") && endsWith(" ")(out)) out.pop()
    out.push(here.char)
    if (here.char === ",") out.push(" ")
  })
  if (endsWith(" ")(out)) out.pop()
  return A.join(out, "")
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

/** Whether the predicate mentions this column outside string literals and comments.
 *
 * @category predicates
 */
export const mentionsColumn: {
  /**
   * Data-last. Capture the column name before checking predicates.
   *
   * **Example** (Find a guarded column in several SQL spellings)
   *
   * ```ts
   * import { mentionsColumn } from "./sqlText.ts"
   *
   * const guardsRole = mentionsColumn("role")
   * guardsRole('"role" IS NULL')
   * // => true
   * guardsRole("label = 'role'")
   * // => false
   * ```
   */
  (column: string): (predicate: string) => boolean
  /**
   * Data-first. Check the predicate and column together.
   *
   * **Example** (Distinguish a column from a comment)
   *
   * ```ts
   * import { mentionsColumn } from "./sqlText.ts"
   *
   * mentionsColumn("count > 0 -- role", "role")
   * // => false
   * ```
   */
  (predicate: string, column: string): boolean
} = dual(2, (predicate: string, column: string): boolean => {
  const code = codeOnly(withoutComments(sqlText(predicate, [column])))
  return A.some(A.fromIterable(Str.matchAll(code, /[A-Za-z_][A-Za-z0-9_]*/gu)), (word) => word[0] === column)
})

/**
 * A check found in a table's SQL: its name, when `CONSTRAINT <name>` comes just before it, and its condition as
 * written.
 *
 * @category models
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
 * @category getters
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
 * included), split at the commas that are not inside a literal or a parenthesis. The result is empty when the statement has no `ON <table> (...)` list.
 *
 * @category getters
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
