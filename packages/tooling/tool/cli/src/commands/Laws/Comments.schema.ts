/**
 * What the comment laws read besides a comment's words: the `governs:` list of a decision a comment points at, one
 * entry a line, each a file from the repository's root and maybe one declaration in it (`file#name`). A pointer in
 * code is listed when the decision governs its file, or the declaration the pointer sits in.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * One entry of a decision's governs list: a file and a declaration
 *
 * **Details**
 *
 * One entry of a decision's `governs:` list: the file it governs, from the root, and the declaration in it when the
 * entry names one.
 *
 * @see {@link GovernsEntry.Encoded} for the `file` and `declaration` fields
 * @category models
 */
export class GovernsEntry extends S.Opaque<GovernsEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The file the decision governs, from the root" })),
    declaration: S.OptionFromOptionalKey(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The declaration in the file it governs, when the entry names one" })
    )
  }).pipe(
    $I.annotate("GovernsEntry", { description: "One entry of a decision's governs list: a file and a declaration" })
  )
) {}
export declare namespace GovernsEntry {
  /**
   * The encoded form accepted by the `GovernsEntry` schema, with `file`, `declaration`.
   *
   * @see {@link GovernsEntry} for the schema that checks the `file` and `declaration` fields
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly declaration?: string
  }
}

/** An entry as the list writes it, split at its `#`. */
const entryOf = (written: string): GovernsEntry.Encoded =>
  pipe(Str.split("#")(written), (parts) => {
    const file = O.getOrElse(A.head(parts), () => written)
    return A.get(parts, 1).pipe(
      O.filter(Str.isNonEmpty),
      O.match({
        onNone: (): GovernsEntry.Encoded => ({ file }),
        onSome: (declaration): GovernsEntry.Encoded => ({ file, declaration })
      })
    )
  })

/** An entry written back: its file, and `#` with its declaration when it names one. */
const writtenOf = (entry: GovernsEntry.Encoded): string =>
  entry.declaration === undefined ? entry.file : `${entry.file}#${entry.declaration}`

/**
 * A governs entry as written: a file, maybe with #declaration
 *
 * **Details**
 *
 * An entry of a `governs:` list as it is written, `file` or `file#declaration`, decoded into a {@link GovernsEntry}.
 *
 * **Example** (A governs entry as written: a file, maybe with #declaration)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { GovernsLine } from "./Comments.schema.ts"
 *
 * const entry = S.decodeOption(GovernsLine)("src/a.ts#make")
 * O.flatMap(entry, (line) => line.declaration) // => O.some("make")
 * ```
 *
 * @see {@link GovernsLine.Encoded} for the text before the entry is parsed
 * @category models
 */
export const GovernsLine = S.String.pipe(
  S.decodeTo(S.toEncoded(GovernsEntry), {
    decode: SchemaGetter.transform(entryOf),
    encode: SchemaGetter.transform(writtenOf)
  }),
  S.decodeTo(GovernsEntry),
  $I.annotate("GovernsLine", { description: "A governs entry as written: a file, maybe with #declaration" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type GovernsLine = typeof GovernsLine.Type

export declare namespace GovernsLine {
  /**
   * The encoded value of `GovernsLine`, written out.
   *
   * @see {@link GovernsLine} for the schema that checks the governs line supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The lines of a text's frontmatter that its `governs:` list holds, each with its line from 1: the `- ` items under
 * a `governs:` line, up to the first line that is not one. A text with no frontmatter, or no such list, holds none.
 *
 * **Example** (Locating governed source paths in frontmatter)
 *
 * ```ts
 * import { governsLines } from "./Comments.schema.ts"
 *
 * governsLines("---\ngoverns:\n  - src/a.ts\n---\n") // => [{ line: 3, written: "src/a.ts" }]
 * ```
 *
 * @category getters
 */
export const governsLines = (text: string): ReadonlyArray<{ readonly line: number; readonly written: string }> => {
  const lines = Str.split("\n")(text)
  if (!O.exists(A.head(lines), (line) => /^---\s*$/.test(line))) return []
  const block = A.takeWhile(A.drop(lines, 1), (line) => !/^---\s*$/.test(line))
  return pipe(
    A.findFirstIndex(block, (line) => /^governs:\s*$/.test(line)),
    O.match({
      onNone: () => [],
      onSome: (at) =>
        pipe(
          A.drop(block, at + 1),
          A.takeWhile((line) => /^\s+-\s+\S/.test(line)),
          A.map((line, index) => ({
            // The first line of the file is the opening `---`, then the block from its line 2.
            line: at + index + 3,
            written: Str.replace(/^\s+-\s+(\S+).*$/, "$1")(line)
          }))
        )
    })
  )
}
