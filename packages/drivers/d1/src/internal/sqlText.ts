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

const openingPlace = (pair: string): Place => {
  if (pair === "--") return "LineComment"
  if (pair === "/*") return "BlockComment"
  if (Str.startsWith("'")(pair)) return "Literal"
  if (Str.startsWith('"')(pair)) return "Identifier"
  return "Code"
}

interface Cursor {
  readonly at: number
  readonly place: Place
}

/** The span consumed inside a quoted token or comment, and the place after that span. */
const insideStep = ({ at, place, char, next }: Cursor & { readonly char: string; readonly next: string }): Cursor => {
  if (place === "LineComment") return { at: at + 1, place: char === "\n" ? "Code" : place }
  if (place === "BlockComment") return char + next === "*/" ? { at: at + 2, place: "Code" } : { at: at + 1, place }
  if (char !== quoteOf(place)) return { at: at + 1, place }
  return char === next ? { at: at + 2, place } : { at: at + 1, place: "Code" }
}

/** Each character with its SQLite quoting or comment context. Doubled quotes share that context. */
const readOf = (sql: string): ReadonlyArray<Read> => {
  const chars = A.fromIterable(Iterable.append(sql, ""))
  const spans = Iterable.unfold<Cursor, ReadonlyArray<Read>>({ at: 0, place: "Code" }, ({ at, place }) => {
    if (at >= chars.length - 1) return O.none()
    const char = A.getUnsafe(chars, at)
    const next = A.getUnsafe(chars, at + 1)
    const context = place === "Code" ? openingPlace(char + next) : place
    const cursor = place === "Code" ? { at: at + 1, place: context } : insideStep({ at, place, char, next })
    const span =
      cursor.at === at + 1
        ? [{ char, place: context }]
        : [
            { char, place: context },
            { char: next, place: context }
          ]
    return O.some([span, cursor] as const)
  })
  return A.fromIterable(Iterable.flatten(spans))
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

/** Leading space and the space just inside an opening parenthesis are omitted. */
const keepsSpaceAfter = (last: string): boolean => Str.isNonEmpty(last) && last !== "("

/** A comma supplies its own following space. A closing parenthesis discards pending whitespace. */
const spacedToken = ({ here, space }: { readonly here: Read; readonly space: boolean }) => {
  const comma = here.place === "Code" && here.char === ","
  const closing = here.place === "Code" && here.char === ")"
  const before = space && !comma && !closing
  return [{ last: here.char, space: comma }, before ? ` ${here.char}` : here.char] as const
}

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
  const read = withoutComments(sql)
  const tokens = Iterable.unfold(0, (at): O.Option<readonly [Read, number]> => {
    if (at >= read.length) return O.none()
    const here = A.getUnsafe(read, at)
    if (here.place !== "Identifier") return O.some([here, at + 1] as const)
    let end = at + 1
    while (read[end]?.place === "Identifier") end += 1
    const quoted = textOf(A.makeBy(end - at, (offset) => A.getUnsafe(read, at + offset)))
    const name = Str.slice(quoted, 1, -1)
    const char = /^[A-Za-z_][A-Za-z0-9_]*$/u.test(name) && A.contains(columns, name) ? name : quoted
    return O.some([{ char, place: here.place }, end] as const)
  })
  const [, pieces] = A.mapAccum(
    tokens,
    { last: "", space: false },
    ({ last, space }, here): readonly [{ readonly last: string; readonly space: boolean }, string] => {
      if (here.place === "Code" && /\s/u.test(here.char)) return [{ last, space: space || keepsSpaceAfter(last) }, ""]
      if (here.place === "Literal" && here.char === " ") return [{ last, space: true }, space ? " " : ""]
      return spacedToken({ here, space })
    }
  )
  return A.join(pieces, "")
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
