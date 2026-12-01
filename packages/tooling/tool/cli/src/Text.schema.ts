/**
 * The texts the repository CLI reads, each read once by its schema (goals/schema-and-unions, step 7: clusters C01,
 * C04, C09 and C29). The CLI's laws and commands split a tool's answer into its lines or its NUL-ended entries, trim
 * one line, collapse a quoted line, take a path apart, read JSON with comments, a file's frontmatter and a row of a
 * Markdown table. Each of those is a codec here, so a caller decodes and trusts the type after that line.
 *
 * The one thing not to break: each codec reads exactly what the hand code it replaces read (the same entries, the
 * same trimmed cells, the same ending), so a caller moved onto it says the same as before.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { Undecodable } from "./Cli.errors.ts"
import { blankComments, dropTrailingCommas } from "./Sync.rules.ts"

const $I = $RepoCliId.create("Text.schema")

/** The entries of a text, split on `separator`, with the empty ones dropped. */
const entriesOf =
  (separator: string) =>
  (text: string): ReadonlyArray<string> =>
    A.filter(Str.split(separator)(text), Str.isNonEmpty)

/** Entries written back, each ended by `separator`, as a tool writes them. */
const endedBy =
  (separator: string) =>
  (entries: ReadonlyArray<string>): string =>
    A.join(
      A.map(entries, (entry) => `${entry}${separator}`),
      ""
    )

/**
 * One line a tool printed, trimmed at both ends: a commit, a path, the reason it gave.
 *
 * @category schemas
 */
export const ToolLine = S.Trim.pipe(
  $I.annoteSchema("ToolLine", { description: "One line a tool printed, without the white space around it" })
)

/** The decoded value of `ToolLine`. */
export type ToolLine = typeof ToolLine.Type

/** The encoded value of `ToolLine`, written out. */
export declare namespace ToolLine {
  export type Encoded = string
}

/**
 * The entries of a tool's answer written with `-z`: each ended by a NUL, the empty ones dropped (`git ls-files -z`,
 * `git diff -z`, `git grep -l -z`). Encoded, each entry is ended by a NUL again.
 *
 * @category schemas
 */
export const NulEntries = S.String.pipe(
  S.decodeTo(S.Array(S.NonEmptyString), {
    decode: SchemaGetter.transform(entriesOf("\0")),
    encode: SchemaGetter.transform(endedBy("\0"))
  }),
  $I.annoteSchema("NulEntries", { description: "The entries of a tool's answer, each ended by a NUL" })
)

/** The decoded value of `NulEntries`. */
export type NulEntries = typeof NulEntries.Type

/** The encoded value of `NulEntries`, written out. */
export declare namespace NulEntries {
  export type Encoded = string
}

/**
 * The lines of a tool's answer, the empty ones dropped (`git log`, `git ls-files` without `-z`, `git grep -n`).
 * Encoded, each line is ended by a line break again.
 *
 * @category schemas
 */
export const ToolLines = S.String.pipe(
  S.decodeTo(S.Array(S.NonEmptyString), {
    decode: SchemaGetter.transform(entriesOf("\n")),
    encode: SchemaGetter.transform(endedBy("\n"))
  }),
  $I.annoteSchema("ToolLines", { description: "The lines of a tool's answer that hold something" })
)

/** The decoded value of `ToolLines`. */
export type ToolLines = typeof ToolLines.Type

/** The encoded value of `ToolLines`, written out. */
export declare namespace ToolLines {
  export type Encoded = string
}

/** A total codec's impossible refusal, named as the defect it would be. */
const unread = (codec: string) => () =>
  Effect.die(Undecodable.make({ message: `${codec} did not read a tool's answer, though it reads every text` }))

/**
 * A reader for one of the CLI's total codecs from a tool's text (git's records in `GitAnswer.schema.ts`): it decodes
 * once and names the impossible refusal as the `Undecodable` defect, as `readEntries` does.
 *
 * @category readers
 */
export const readerOf = <A>(reader: {
  readonly codec: S.Codec<A, string>
  readonly name: string
}): ((text: string) => Effect.Effect<A>) =>
  Effect.fn(`Text.read${reader.name}`)(function* (text: string): Effect.fn.Return<A> {
    return yield* S.decodeEffect(reader.codec)(text).pipe(Effect.catchTag("SchemaError", unread(reader.name)))
  })

/**
 * A tool's answer written with `-z`, read through `NulEntries`: its entries, the empty ones dropped.
 *
 * @category readers
 */
export const readEntries = Effect.fn("Text.readEntries")(function* (text: string): Effect.fn.Return<NulEntries> {
  return yield* S.decodeEffect(NulEntries)(text).pipe(Effect.catchTag("SchemaError", unread("NulEntries")))
})

/**
 * A tool's answer read through `ToolLines`: its lines that hold something.
 *
 * @category readers
 */
export const readLines = Effect.fn("Text.readLines")(function* (text: string): Effect.fn.Return<ToolLines> {
  return yield* S.decodeEffect(ToolLines)(text).pipe(Effect.catchTag("SchemaError", unread("ToolLines")))
})

/**
 * One line a tool printed, or the reason it gave on standard error, read through `ToolLine`: trimmed at both ends.
 *
 * @category readers
 */
export const readLine = Effect.fn("Text.readLine")(function* (text: string): Effect.fn.Return<ToolLine> {
  return yield* S.decodeEffect(ToolLine)(text).pipe(Effect.catchTag("SchemaError", unread("ToolLine")))
})

/**
 * A text quoted on one line: every run of white space, line breaks too, one space, and none at either end. A law
 * quotes a place of source this way; a cut to a length is the sentence's, not the schema's.
 *
 * @category schemas
 */
export const CollapsedLine = S.String.pipe(
  S.decodeTo(S.Trimmed, {
    decode: SchemaGetter.transform((text: string) => Str.trim(Str.replace(/\s+/g, " ")(text))),
    encode: SchemaGetter.passthrough()
  }),
  $I.annoteSchema("CollapsedLine", { description: "A text on one line, each run of white space one space" })
)

/** The decoded value of `CollapsedLine`. */
export type CollapsedLine = typeof CollapsedLine.Type

/** The encoded value of `CollapsedLine`, written out. */
export declare namespace CollapsedLine {
  export type Encoded = string
}

/**
 * The extensions of a code file the laws read.
 *
 * @category schemas
 */
export const CodeExtension = LiteralKit(["ts", "tsx", "mts", "cts", "js", "jsx", "mjs", "cjs"]).pipe(
  $I.annoteSchema("CodeExtension", { description: "The extension of a TypeScript or JavaScript file" })
)

/** The decoded value of `CodeExtension`. */
export type CodeExtension = typeof CodeExtension.Type

/** The encoded value of `CodeExtension`, written out. */
export declare namespace CodeExtension {
  export type Encoded = "ts" | "tsx" | "mts" | "cts" | "js" | "jsx" | "mjs" | "cjs"
}

/**
 * A path from the repository's root, taken apart: its folder, its name, the stem before its ending and extension,
 * its ending (`view` of `Thing.view.ts`, read before a TypeScript extension only, as `Kinds.endingOf` reads it), its
 * code extension, and whether it is a test.
 *
 * @category schemas
 */
export class RepoPathParts extends S.Opaque<RepoPathParts, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.String.pipe(S.annotateKey({ description: "The path as written, from the repository's root" })),
    folder: S.String.pipe(
      S.annotateKey({ description: "The folder it is in, without a closing slash; empty at the root" })
    ),
    name: S.String.pipe(S.annotateKey({ description: "Its last segment" })),
    stem: S.String.pipe(S.annotateKey({ description: "Its name before its ending and its code extension" })),
    ending: S.Option(S.String).pipe(S.annotateKey({ description: "The word before a TypeScript extension, if any" })),
    extension: S.Option(CodeExtension).pipe(S.annotateKey({ description: "Its code extension, when it is code" })),
    test: S.Boolean.pipe(
      S.annotateKey({ description: "Whether it is a test: in a test folder, or a .test or .spec file" })
    )
  }).pipe($I.annoteSchema("RepoPathParts", { description: "A repository path taken apart" }))
) {}

/** The encoded value of `RepoPathParts`, written out. */
export declare namespace RepoPathParts {
  export interface Encoded {
    readonly path: string
    readonly folder: string
    readonly name: string
    readonly stem: string
    readonly ending: O.Option<string>
    readonly extension: O.Option<CodeExtension.Encoded>
    readonly test: boolean
  }
}

/** A path's parts, read as the laws read them (`idiomsCode.isTest`, `Kinds.endingOf`). */
const partsOf = (path: string): RepoPathParts.Encoded => {
  const segments = Str.split("/")(path)
  const name = A.lastNonEmpty(segments)
  const extension = pipe(
    Str.match(/\.([a-z]+)$/)(name),
    O.flatMap((found) => A.get(found, 1)),
    O.filter(S.is(CodeExtension))
  )
  const ending = pipe(
    Str.match(/\.([a-z-]+)\.(?:m|c)?tsx?$/)(name),
    O.flatMap((found) => A.get(found, 1))
  )
  const cut = O.match(extension, {
    onNone: () => 0,
    onSome: (ext) => O.match(ending, { onNone: () => ext.length + 1, onSome: (word) => word.length + ext.length + 2 })
  })
  return {
    path,
    folder: A.join(A.dropRight(segments, 1), "/"),
    name,
    stem: Str.slice(0, name.length - cut)(name),
    ending,
    extension,
    test: /(?:^|\/)(?:test|tests|__tests__)\//.test(path) || /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(path)
  }
}

/**
 * A repository path decoded into its parts; encoded, the path as written.
 *
 * @category schemas
 */
export const RepoPath = S.String.pipe(
  S.decodeTo(RepoPathParts, {
    decode: SchemaGetter.transform(partsOf),
    encode: SchemaGetter.transform(({ path }: RepoPathParts.Encoded) => path)
  }),
  $I.annoteSchema("RepoPath", { description: "A path from the repository's root, taken apart" })
)

/** The decoded value of `RepoPath`. */
export type RepoPath = typeof RepoPath.Type

/** The encoded value of `RepoPath`, written out. */
export declare namespace RepoPath {
  export type Encoded = string
}

/**
 * Reads a path through `RepoPath`, into its parts.
 *
 * @category readers
 */
export const readRepoPath = readerOf({ codec: RepoPath, name: "RepoPath" })

/**
 * JSON with comments and trailing commas (`tsconfig.json`, `.oxlintrc.*.jsonc`), read as JSON: each comment blanked
 * and each trailing comma dropped (`Sync.rules.ts`), then parsed. Plain JSON is JSON with comments, so encoding writes
 * JSON.
 *
 * @category schemas
 */
export const JsoncText = S.String.pipe(
  S.decodeTo(S.String, {
    decode: SchemaGetter.transform((text: string) => dropTrailingCommas(blankComments(text))),
    encode: SchemaGetter.passthrough()
  }),
  S.decodeTo(S.fromJsonString(S.Unknown)),
  $I.annoteSchema("JsoncText", { description: "JSON that may hold comments and trailing commas" })
)

/** The decoded value of `JsoncText`. */
export type JsoncText = typeof JsoncText.Type

/** The encoded value of `JsoncText`, written out. */
export declare namespace JsoncText {
  export type Encoded = string
}

/** A frontmatter value without the quotes it may be written in, as `Decisions.rules.ts` read it. */
const unquoted = (value: string): string => {
  const trimmed = Str.trim(value)
  return /^".*"$/.test(trimmed)
    ? pipe(trimmed, Str.slice(1, -1), Str.replaceAll('\\"', '"'), Str.replaceAll("\\\\", "\\"))
    : trimmed
}

/** A value quoted for frontmatter: a backslash and a quote escaped. */
const quoted = (value: string): string => `"${pipe(value, Str.replaceAll("\\", "\\\\"), Str.replaceAll('"', '\\"'))}"`

/** The fields of a text's frontmatter, the first of each name kept and the empty ones dropped. */
const fieldsOf = (text: string): Readonly<Record<string, string>> => {
  const lines = Str.split("\n")(text)
  if (!O.exists(A.head(lines), (line) => Str.trim(line) === "---")) return {}
  const block = A.takeWhile(A.drop(lines, 1), (line) => Str.trim(line) !== "---")
  const pairs = A.filterMap(block, (line) =>
    pipe(
      Str.match(/^([A-Za-z_][\w-]*):(.*)$/)(line),
      O.flatMap((found) => O.all([A.get(found, 1), O.map(A.get(found, 2), unquoted)])),
      O.filter(([, value]) => Str.isNonEmpty(value)),
      O.match({ onNone: () => Result.failVoid, onSome: Result.succeed })
    )
  )
  return A.reduce(pairs, R.empty<string, string>(), (fields, [name, value]) =>
    R.has(fields, name) ? fields : R.set(fields, name, value)
  )
}

/**
 * The frontmatter of a Markdown file, as the decisions and the documents write it: a block between two `---` lines
 * at the top, one `name: value` a line, a value maybe in quotes. A text with no block has no fields. Encoded, the
 * block alone, each value in quotes: the body is not the schema's.
 *
 * @category schemas
 */
export const Frontmatter = S.String.pipe(
  S.decodeTo(S.Record(S.String, S.String), {
    decode: SchemaGetter.transform(fieldsOf),
    encode: SchemaGetter.transform(
      (fields: Readonly<Record<string, string>>) =>
        `---\n${A.join(
          A.map(R.toEntries(fields), ([name, value]) => `${name}: ${quoted(value)}\n`),
          ""
        )}---\n`
    )
  }),
  $I.annoteSchema("Frontmatter", { description: "The fields of a Markdown file's frontmatter" })
)

/** The decoded value of `Frontmatter`. */
export type Frontmatter = typeof Frontmatter.Type

/** The encoded value of `Frontmatter`, written out. */
export declare namespace Frontmatter {
  export type Encoded = string
}

/** The cells of a row, trimmed: a `\|` is part of its cell, and the edge pipes are no cells. */
const cellsOf = (line: string): ReadonlyArray<string> => {
  const row = Str.trim(line)
  const parts = A.drop(Str.split(/(?<!\\)\|/)(row), 1)
  return A.map(Str.endsWith("|")(row) ? A.dropRight(parts, 1) : parts, Str.trim)
}

/**
 * A row of a Markdown table: a line that starts with `|`, decoded into its cells, each trimmed, a `\|` kept in its
 * cell (`PlanStatus.check.ts`). A line that is no row is refused. Encoded, `| a | b |`.
 *
 * @category schemas
 */
export const MarkdownTableRow = S.String.check(
  S.isPattern(/^\s*\|/, { expected: "a row of a Markdown table, which starts with |" })
).pipe(
  S.decodeTo(S.Array(S.String), {
    decode: SchemaGetter.transform(cellsOf),
    encode: SchemaGetter.transform((cells: ReadonlyArray<string>) => `| ${A.join(cells, " | ")} |`)
  }),
  $I.annoteSchema("MarkdownTableRow", { description: "The cells of one row of a Markdown table" })
)

/** The decoded value of `MarkdownTableRow`. */
export type MarkdownTableRow = typeof MarkdownTableRow.Type

/** The encoded value of `MarkdownTableRow`, written out. */
export declare namespace MarkdownTableRow {
  export type Encoded = string
}
