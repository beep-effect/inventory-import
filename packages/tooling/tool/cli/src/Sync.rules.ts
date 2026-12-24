/**
 * Reading and repairing configuration as text. The sync commands change one value in a file a person wrote, so they
 * never decode a file and print it again: a comment, the order of keys and the layout stay as they were. A file is
 * decoded through a schema to learn what it says, and the same text is searched for the stretch that says it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "./Cli.errors.ts"
import type { RepoShape } from "./Repo.service.ts"
import { $I } from "./internal/identity.ts"

/**
 * The widest line the formatter leaves alone (`printWidth` in `.oxfmtrc.json`).
 *
 * @category constants
 */
export const printWidth = 120

const quotedEnd: {
  (start: number, limit: number): (text: string) => number
  (text: string, start: number, limit: number): number
} = dual(3, (text: string, start: number, limit: number): number => {
  let i = start + 1
  while (i < limit && text[i] !== '"') i += text[i] === "\\" ? 2 : 1
  return i + 1
})

/** Rewrite tokens outside quoted strings while consuming each string, including escapes, in one step. */
const rewriteOutsideStrings = ({
  text,
  token
}: {
  readonly text: string
  readonly token: (at: { readonly char: string; readonly start: number }) => readonly [string, number]
}): string =>
  Iterable.reduce(
    Iterable.unfold(0, (start) => {
      const char = text[start]
      if (char === undefined) return O.none()
      if (char !== '"') return O.some(token({ char, start }))
      const end = quotedEnd(text, start, text.length)
      return O.some([Str.slice(start, end)(text), end] as const)
    }),
    "",
    Str.concat
  )

/**
 * JSON-with-comments text with every comment turned into spaces, so an offset into the result is the same offset
 * into the file, and a key in a comment is never mistaken for the file's own.
 *
 * @category converting
 */
export const blankComments = (text: string): string =>
  rewriteOutsideStrings({
    text,
    token: ({ char: c, start }) => {
      if (c === "/" && text[start + 1] === "/") {
        const end = O.getOrElse(Str.indexOf(text, "\n", start + 2), () => text.length)
        return [Str.repeat(end - start)(" "), end]
      }
      if (c === "/" && text[start + 1] === "*") {
        const end = O.match(Str.indexOf(text, "*/", start + 2), {
          onNone: () => text.length,
          onSome: (closing) => closing + 2
        })
        return [Str.replace(/[^\n]/g, " ")(Str.slice(start, end)(text)), end]
      }
      return [c, start + 1]
    }
  })

/** White space between JSON tokens. */
const isJsonSpace = (c: string | undefined): boolean => c === " " || c === "\t" || c === "\n" || c === "\r"

/**
 * JSON text with its trailing commas removed: a comma outside every string whose next character that is not white
 * space closes an array or an object. A comma inside a string is the string's own and stays, so `"label,}"` keeps its
 * comma. The text must already have its comments blanked or stripped.
 *
 * @category converting
 */
export const dropTrailingCommas = (text: string): string =>
  rewriteOutsideStrings({
    text,
    token: ({ char: c, start }) => {
      if (c === ",") {
        let next = start + 1
        while (next < text.length && isJsonSpace(text[next])) next += 1
        if (text[next] === "}" || text[next] === "]") return ["", start + 1]
      }
      return [c, start + 1]
    }
  })

/** A string found in a file: what it says and where its characters are, the quotes left out. */
class Found extends S.Opaque<Found, { readonly brand: unique symbol }>()(
  S.Struct({
    value: S.String.pipe(S.annotateKey({ description: "The characters between the quotes" })),
    start: S.Int.pipe(S.annotateKey({ description: "The first offset inside the opening quote" })),
    end: S.Int.pipe(S.annotateKey({ description: "The exclusive end offset at the closing quote" }))
  }).pipe($I.annotate("Found", { description: "A quoted string and its span in the file" }))
) {}

/**
 * A string with every character a regular expression reads as its own taken literally.
 *
 * @category formatting
 */
export const literally = (text: string): string => Str.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&")(text)

/**
 * Every `"key": "value"` of a JSON file, comments left out, in the order they are written.
 *
 * @category getters
 */
export const stringValues =
  (key: string) =>
  (text: string): ReadonlyArray<Found> =>
    A.map(
      A.fromIterable(
        Str.matchAll(new RegExp(`"${literally(key)}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`, "g"))(blankComments(text))
      ),
      (match) => {
        const value = match[1] ?? ""
        const end = (match.index ?? 0) + match[0].length - 1
        return Found.make({ value, start: end - value.length, end })
      }
    )

/** An array or object found in a file: from its opening bracket to after its closing one, and what is around it. */
class FoundBlock extends S.Opaque<FoundBlock, { readonly brand: unique symbol }>()(
  S.Struct({
    start: S.Int.pipe(S.annotateKey({ description: "The opening bracket's offset" })),
    end: S.Int.pipe(S.annotateKey({ description: "The exclusive end offset just after the closing bracket" })),
    indent: S.String.pipe(S.annotateKey({ description: "Leading whitespace on the opening line" })),
    before: S.Int.pipe(S.annotateKey({ description: "Characters preceding the opening bracket on its line" })),
    after: S.Int.pipe(S.annotateKey({ description: "Characters following the closing bracket on its line" }))
  }).pipe($I.annotate("FoundBlock", { description: "A block span with the surrounding line layout" }))
) {}

/**
 * A quoted string and its span in the file
 *
 * @category models
 */
export type { Found }

/**
 * A block span with the surrounding line layout
 *
 * @category models
 */
export type { FoundBlock }

/**
 * The string span shared by text scanners and the dependency planner.
 *
 * @category constants
 */
export const syncSpan = { string: Found }

/**
 * A stretch of a file with what a writer of it needs to know of the lines it is on.
 *
 * @category getters
 */
export const placed =
  (span: { readonly start: number; readonly end: number }) =>
  (text: string): FoundBlock => {
    const lineStart = O.match(Str.lastIndexOf("\n")(Str.slice(0, span.start)(text)), {
      onNone: () => 0,
      onSome: (index) => index + 1
    })
    const lineEnd = O.match(Str.indexOf("\n")(Str.slice(span.end)(text)), {
      onNone: () => text.length,
      onSome: (index) => span.end + index
    })
    const indent = /^[ \t]*/.exec(Str.slice(lineStart)(text))?.[0] ?? ""
    return FoundBlock.make({
      start: span.start,
      end: span.end,
      indent,
      before: span.start - lineStart,
      after: lineEnd - span.end
    })
  }

const bracketDepth = (char: string | undefined): number => {
  if (char === "{" || char === "[") return 1
  if (char === "}" || char === "]") return -1
  return 0
}

/**
 * The members written directly in an array or an object: an array's items, an object's `"key": value` pairs, each
 * from its first character to its last. What a string, a comment or a block inside a member holds divides nothing.
 *
 * **Example** (Keeping nested array entries inside their object member)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import * as A from "effect/Array"
 * import { membersOf } from "./Sync.rules.ts"
 *
 * const text = '{ "a": [1, 2], "b": 3 }'
 * const members = membersOf({ start: 0, end: text.length })(text)
 * A.map(members, ({ start, end }) => Str.slice(start, end)(text))
 * // => ['"a": [1, 2]', '"b": 3']
 * ```
 *
 * @category getters
 */
export const membersOf =
  (block: { readonly start: number; readonly end: number }) =>
  (text: string): ReadonlyArray<{ readonly start: number; readonly end: number }> => {
    const blanked = blankComments(text)
    const last = block.end - 1
    const cuts = A.unfold(block.start + 1, (start) => {
      let depth = 0
      let i = start
      while (i < last) {
        const c = blanked[i]
        if (c === '"') {
          i = quotedEnd(blanked, i, last)
          continue
        }
        if (c === "," && depth === 0) return O.some([i, i + 1] as const)
        depth += bracketDepth(c)
        i += 1
      }
      return O.none()
    })
    const ends = [block.start, ...cuts, last]
    return A.flatMap(ends, (cut, index) => {
      const from = ends[index - 1]
      if (from === undefined) return []
      const piece = Str.slice(from + 1, cut)(blanked)
      const trimmed = Str.trim(piece)
      const start = from + 1 + (piece.length - Str.trimStart(piece).length)
      return Str.isEmpty(trimmed) ? [] : [{ start, end: start + trimmed.length }]
    })
  }

// literal-case: JSON's own bracket characters, not words
const blockOf: {
  (close: "]" | "}"): (open: "[" | "{") => (key: string) => (text: string) => O.Option<FoundBlock>
  (open: "[" | "{", close: "]" | "}"): (key: string) => (text: string) => O.Option<FoundBlock>
} = dual(
  2,
  (open: "[" | "{", close: "]" | "}"): ((key: string) => (text: string) => O.Option<FoundBlock>) =>
    (key: string) =>
    (text: string): O.Option<FoundBlock> => {
      const blanked = blankComments(text)
      const opening = new RegExp(`"${literally(key)}"\\s*:\\s*\\${open}`).exec(blanked)
      if (opening === null) return O.none()
      const start = opening.index + opening[0].length - 1
      let depth = 0
      let i = start
      while (i < blanked.length) {
        const c = blanked[i]
        if (c === '"') {
          i = quotedEnd(blanked, i, blanked.length)
          continue
        }
        if (c === open) {
          depth += 1
        } else if (c === close) {
          depth -= 1
          if (depth === 0) return O.some(placed({ start, end: i + 1 })(text))
        }
        i += 1
      }
      return O.none()
    }
)

/**
 * The array a key holds, the first time the key is written.
 *
 * @category getters
 */
export const arrayOf = blockOf("[", "]")

/**
 * The object a key holds, the first time the key is written.
 *
 * @category getters
 */
export const objectOf = blockOf("{", "}")

/**
 * The strings written directly in a stretch of a file, in order.
 *
 * @category getters
 */
export const stringsIn =
  (span: { readonly start: number; readonly end: number }) =>
  (text: string): ReadonlyArray<Found> =>
    A.map(
      A.fromIterable(Str.matchAll(/"((?:[^"\\]|\\.)*)"/g)(Str.slice(span.start, span.end)(blankComments(text)))),
      (match) => {
        const value = match[1] ?? ""
        const from = span.start + (match.index ?? 0) + 1
        return Found.make({ value, start: from, end: from + value.length })
      }
    )

/**
 * An array as the formatter leaves it: on one line when that line stays within the print width, otherwise one item
 * a line, with no trailing comma. `items` are already JSON.
 *
 * **Example** (Keeping a short file list on one line)
 *
 * ```ts
 * import { renderArray } from "./Sync.rules.ts"
 *
 * renderArray({ indent: "  ", before: 12, after: 1 })(['"package.json"', '"settings.json"'])
 * // => '["package.json", "settings.json"]'
 * ```
 *
 * @category formatting
 */
export const renderArray =
  (at: { readonly indent: string; readonly before: number; readonly after: number }) =>
  (items: ReadonlyArray<string>): string => {
    const oneLine = `[${A.join(items, ", ")}]`
    if (at.before + oneLine.length + at.after <= printWidth) return oneLine
    return `[\n${A.join(
      A.map(items, (item) => `${at.indent}  ${item}`),
      ",\n"
    )}\n${at.indent}]`
  }

/**
 * The line an offset is on, from 1.
 *
 * @category getters
 */
export const lineAt =
  (text: string) =>
  (offset: number): number =>
    Str.split("\n")(Str.slice(0, offset)(text)).length

/**
 * Whether a path, or a package's name, fits a pattern: `*` is anything but a slash, `**` is anything.
 *
 * **Example** (Matching a package two folders below foundation)
 *
 * ```ts
 * import { fits } from "./Sync.rules.ts"
 *
 * fits("packages/foundation/*\/*")("packages/foundation/modeling/csv") // => true
 * fits("@alchemy.run/**")("@alchemy.run/cloudflare") // => true
 * ```
 *
 * @category predicates
 */
export const fits = (pattern: string): ((candidate: string) => boolean) => {
  const body = A.join(
    A.map(Str.split("**")(pattern), (part) => A.join(A.map(Str.split("*")(part), literally), "[^/]*")),
    ".*"
  )
  const expression = new RegExp(`^${body}$`)
  return (candidate) => expression.test(candidate)
}

/**
 * A relative path with the `./` and `../` it starts with taken off: what it names, whatever folder it was read from.
 *
 * @category converting
 */
export const anchorless = (path: string): string => Str.replace(/^(?:\.{1,2}\/)+/, "")(path)

/**
 * A value that is a path on this disk, not an address or a name
 *
 * **Details**
 *
 * A value that is a path on this disk, and not an address (no `scheme:` before it) or a package's name: one that
 * starts `.` or `node_modules/`.
 *
 * **Example** (A value that is a path on this disk, not an address or a name)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { LocalPath } from "./Sync.rules.ts"
 *
 * S.is(LocalPath)("./src/a.ts") // => true
 * S.is(LocalPath)("file:./a.tgz") // => false
 * ```
 *
 * @see {@link LocalPath.Encoded} for the local path supplied as a string
 * @category models
 */
export const LocalPath = S.String.check(
  S.makeFilter(
    (value: string) =>
      !/^[a-z][a-z0-9+.-]*:/i.test(value) && (Str.startsWith(".")(value) || Str.startsWith("node_modules/")(value)),
    { expected: "a path on this disk: starting . or node_modules/, with no scheme" }
  )
).pipe(
  $I.annotate("LocalPath", { description: "A value that is a path on this disk, not an address or a name" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type LocalPath = typeof LocalPath.Type

export declare namespace LocalPath {
  /**
   * The encoded value of `LocalPath`, written out.
   *
   * @see {@link LocalPath} for the schema that checks the local path supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Whether a value is a path on this disk, and not an address or a package's name (`LocalPath`).
 *
 * @category predicates
 */
export const isLocalPath = (value: string): boolean => LocalPath.is(value)

/**
 * The names and values of an object of strings (a `dependencies` block, a `scripts` block), in the order written:
 * inside such a block the strings alternate, a name and then its value.
 *
 * @category getters
 */
export const entriesOf =
  (block: { readonly start: number; readonly end: number }) =>
  (text: string): ReadonlyArray<readonly [Found, Found]> =>
    A.flatMap(A.chunksOf(stringsIn(block)(text), 2), (pair) => {
      const name = pair[0]
      const value = pair[1]
      return name === undefined || value === undefined ? [] : [[name, value] as const]
    })

/**
 * An object of strings as the formatter leaves it in a `package.json`: one entry a line, no trailing comma.
 *
 * @category formatting
 */
export const renderObject =
  (indent: string) =>
  (entries: ReadonlyArray<readonly [string, string]>): string =>
    A.isReadonlyArrayEmpty(entries)
      ? "{}"
      : `{\n${A.join(
          A.map(entries, ([name, value]) => `${indent}  "${name}": "${value}"`),
          ",\n"
        )}\n${indent}}`

/**
 * A file's text with where it is, from the root and on disk.
 *
 * @category models
 */
export interface SyncText {
  readonly file: string
  readonly absolute: string
  readonly text: string
}

/**
 * Build the required and optional file readers for a sync command.
 *
 * @category constructors
 */
export const syncTextReaders = (command: "ConfigSync" | "VersionSync") => (repo: RepoShape) => {
  const read = Effect.fn(`${command}.read`)(function* (absolute: string): Effect.fn.Return<SyncText, RepoError> {
    const text = yield* repo.text(absolute)
    return { file: repo.relative(absolute, repo.root), absolute, text }
  })
  const readIfThere = Effect.fn(`${command}.readIfThere`)(function* (
    absolute: string
  ): Effect.fn.Return<O.Option<SyncText>, RepoError> {
    if (!(yield* repo.exists(absolute))) return O.none()
    const at = yield* read(absolute)
    return O.some(at)
  })
  return { read, readIfThere }
}
