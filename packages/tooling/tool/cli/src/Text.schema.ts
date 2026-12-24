/**
 * Decodes the formats consumed by CLI commands and laws. The codecs distinguish line-delimited text from
 * NUL-delimited entries, normalize individual lines and paths, and parse JSON with comments, frontmatter
 * and Markdown table rows. Each caller gets the same entries, cell trimming and endings for a given input.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError, Undecodable } from "./Cli.errors.ts"
import { blankComments, dropTrailingCommas } from "./Sync.rules.ts"
import { $I } from "./internal/identity.ts"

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
 * One line a tool printed, without the white space around it
 *
 * **Details**
 *
 * One line a tool printed, trimmed at both ends: a commit, a path, the reason it gave.
 *
 * @see {@link ToolLine.Encoded} for the tool line supplied as a string
 * @category models
 */
export const ToolLine = S.Trim.pipe(
  $I.annotate("ToolLine", { description: "One line a tool printed, without the white space around it" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

export type ToolLine = typeof ToolLine.Type

export declare namespace ToolLine {
  /**
   * The encoded value of `ToolLine`, written out.
   *
   * @see {@link ToolLine} for the schema that checks the tool line supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The entries of a tool's answer, each ended by a NUL
 *
 * **Details**
 *
 * The entries of a tool's answer written with `-z`: each ended by a NUL, the empty ones dropped (`git ls-files -z`,
 * `git diff -z`, `git grep -l -z`). Encoded, each entry is ended by a NUL again.
 *
 * @see {@link NulEntries.Encoded} for the nul entries supplied as a string
 * @category models
 */
export const NulEntries = S.String.pipe(
  S.decodeTo(S.Array(S.NonEmptyString), {
    decode: SchemaGetter.transform(entriesOf("\0")),
    encode: SchemaGetter.transform(endedBy("\0"))
  }),
  $I.annotate("NulEntries", { description: "The entries of a tool's answer, each ended by a NUL" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

export type NulEntries = typeof NulEntries.Type

export declare namespace NulEntries {
  /**
   * The encoded value of `NulEntries`, written out.
   *
   * @see {@link NulEntries} for the schema that checks the nul entries supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The lines of a tool's answer that hold something
 *
 * **Details**
 *
 * The lines of a tool's answer, the empty ones dropped (`git log`, `git ls-files` without `-z`, `git grep -n`).
 * Encoded, each line is ended by a line break again.
 *
 * @see {@link ToolLines.Encoded} for the tool lines supplied as a string
 * @category models
 */
export const ToolLines = S.String.pipe(
  S.decodeTo(S.Array(S.NonEmptyString), {
    decode: SchemaGetter.transform(entriesOf("\n")),
    encode: SchemaGetter.transform(endedBy("\n"))
  }),
  $I.annotate("ToolLines", { description: "The lines of a tool's answer that hold something" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

export type ToolLines = typeof ToolLines.Type

export declare namespace ToolLines {
  /**
   * The encoded value of `ToolLines`, written out.
   *
   * @see {@link ToolLines} for the schema that checks the tool lines supplied as a string
   * @category models
   */
  export type Encoded = string
}

/** A total codec's impossible refusal, named as the defect it would be. */
const unread = (codec: string) => () =>
  Effect.die(Undecodable.make({ message: `${codec} did not read a tool's answer, though it reads every text` }))

/**
 * A reader for one of the CLI's total codecs from a tool's text (git's records in `GitAnswer.schema.ts`): it decodes
 * once and names the impossible refusal as the `Undecodable` defect, as `readEntries` does.
 *
 * @category converting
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
 * @category programs
 */
export const readEntries = Effect.fn("Text.readEntries")(function* (text: string): Effect.fn.Return<NulEntries> {
  return yield* NulEntries.decodeEffect(text).pipe(Effect.catchTag("SchemaError", unread("NulEntries")))
})

/**
 * A tool's answer read through `ToolLines`: its lines that hold something.
 *
 * @category programs
 */
export const readLines = Effect.fn("Text.readLines")(function* (text: string): Effect.fn.Return<ToolLines> {
  return yield* ToolLines.decodeEffect(text).pipe(Effect.catchTag("SchemaError", unread("ToolLines")))
})

/**
 * One line a tool printed, or the reason it gave on standard error, read through `ToolLine`: trimmed at both ends.
 *
 * @category programs
 */
export const readLine = Effect.fn("Text.readLine")(function* (text: string): Effect.fn.Return<ToolLine> {
  return yield* ToolLine.decodeEffect(text).pipe(Effect.catchTag("SchemaError", unread("ToolLine")))
})

/**
 * A text on one line: every run of white space, line breaks too, one space, and none at either end. The one home of
 * the rule: `CollapsedLine` decodes through it, and a law that quotes a place of source in pure code calls it.
 *
 * **Example** (Collapsing wrapped prose to a single line)
 *
 * ```ts
 * import { collapsedLine } from "./Text.schema.ts"
 *
 * collapsedLine("  a\n  b ") // => "a b"
 * ```
 *
 * @category combinators
 */
export const collapsedLine = (text: string): string => Str.trim(Str.replace(/\s+/g, " ")(text))

/**
 * A text on one line, each run of white space one space
 *
 * **Details**
 *
 * A text quoted on one line, through `collapsedLine`: every run of white space, line breaks too, one space, and none
 * at either end. A law quotes a place of source this way; a cut to a length is the sentence's, not the schema's.
 *
 * @see {@link CollapsedLine.Encoded} for the collapsed line supplied as a string
 * @category models
 */
export const CollapsedLine = S.String.pipe(
  S.decodeTo(S.Trimmed, {
    decode: SchemaGetter.transform(collapsedLine),
    encode: SchemaGetter.passthrough()
  }),
  $I.annotate("CollapsedLine", { description: "A text on one line, each run of white space one space" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

export type CollapsedLine = typeof CollapsedLine.Type

export declare namespace CollapsedLine {
  /**
   * The encoded value of `CollapsedLine`, written out.
   *
   * @see {@link CollapsedLine} for the schema that checks the collapsed line supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The extension of a TypeScript or JavaScript file
 *
 * **Details**
 *
 * The extensions of a code file the laws read.
 *
 * @see {@link CodeExtension.Encoded} for the input alternatives including `"ts"` and `"tsx"`
 * @category models
 */
// literal-case: file endings, as file names write them
export const CodeExtension = LiteralKit(["ts", "tsx", "mts", "cts", "js", "jsx", "mjs", "cjs"]).pipe(
  $I.annotate("CodeExtension", { description: "The extension of a TypeScript or JavaScript file" })
)

export type CodeExtension = typeof CodeExtension.Type

export declare namespace CodeExtension {
  /**
   * The encoded form accepted by the `CodeExtension` schema.
   *
   * @see {@link CodeExtension} for the schema that distinguishes the cases including `"ts"` and `"tsx"`
   * @category models
   */
  export type Encoded = "ts" | "tsx" | "mts" | "cts" | "js" | "jsx" | "mjs" | "cjs"
}

/**
 * A repository path taken apart
 *
 * **Details**
 *
 * A path from the repository's root, taken apart: its folder, its name, the stem before its ending and extension,
 * its ending (`view` of `Thing.view.ts`, read before a TypeScript extension only, as `Kinds.endingOf` reads it), its
 * code extension, and whether it is a test.
 *
 * @see {@link RepoPathParts.Encoded} for fields such as `path` and `folder`
 * @category models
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
  }).pipe($I.annotate("RepoPathParts", { description: "A repository path taken apart" }))
) {}

export declare namespace RepoPathParts {
  /**
   * The encoded value of `RepoPathParts`, written out.
   *
   * @see {@link RepoPathParts} for the schema that checks fields such as `path` and `folder`
   * @category models
   */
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

/** Whether a path is a test's: in a `test`, `tests` or `__tests__` folder, or a `.test` or `.spec` code file. */
const inATest = (path: string): boolean =>
  /(?:^|\/)(?:test|tests|__tests__)\//.test(path) || /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(path)

/** A path's parts, read as the laws read them (`idiomsCode.isTest`, `Kinds.endingOf`). */
const partsOf = (path: string): RepoPathParts.Encoded => {
  const segments = Str.split("/")(path)
  const name = A.lastNonEmpty(segments)
  const extension = pipe(
    Str.match(/\.([a-z]+)$/)(name),
    O.flatMap((found) => A.get(found, 1)),
    O.filter(CodeExtension.is)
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
    test: inATest(path)
  }
}

/**
 * A path from the repository's root, taken apart
 *
 * **Details**
 *
 * A repository path decoded into its parts; encoded, the path as written.
 *
 * @see {@link RepoPath.Encoded} for the repo path supplied as a string
 * @see {@link RepoPathParts} for the components decoded from the path
 * @category models
 */
export const RepoPath = S.String.pipe(
  S.decodeTo(RepoPathParts, {
    decode: SchemaGetter.transform(partsOf),
    encode: SchemaGetter.transform(({ path }: RepoPathParts.Encoded) => path)
  }),
  $I.annotate("RepoPath", { description: "A path from the repository's root, taken apart" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type RepoPath = typeof RepoPath.Type

export declare namespace RepoPath {
  /**
   * The encoded value of `RepoPath`, written out.
   *
   * @see {@link RepoPath} for the schema that checks the repo path supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Reads a path through `RepoPath`, into its parts.
 *
 * @category converting
 */
export const readRepoPath = readerOf({ codec: RepoPath, name: "RepoPath" })

/**
 * A folder from the repository's root, with its closing slash
 *
 * **Details**
 *
 * A folder from the repository's root, written with its closing slash, so it is used as a prefix of the paths in it:
 * an existing trailing slash is preserved, and a missing one is added.
 *
 * @see {@link FolderPath.Encoded} for the folder path supplied as a string
 * @category models
 */
export const FolderPath = S.String.pipe(
  S.decodeTo(S.String, {
    decode: SchemaGetter.transform((folder: string) => (Str.endsWith("/")(folder) ? folder : `${folder}/`)),
    encode: SchemaGetter.passthrough()
  }),
  $I.annotate("FolderPath", { description: "A folder from the repository's root, with its closing slash" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type FolderPath = typeof FolderPath.Type

export declare namespace FolderPath {
  /**
   * The encoded value of `FolderPath`, written out.
   *
   * @see {@link FolderPath} for the schema that checks the folder path supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Reads a folder through `FolderPath`, with its closing slash.
 *
 * @category converting
 */
export const readFolderPath = readerOf({ codec: FolderPath, name: "FolderPath" })

/**
 * A TypeScript or JavaScript file, by its name
 *
 * **Details**
 *
 * A TypeScript or JavaScript file, by its name (`.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`, `.cjs`), wherever
 * it is: the files the laws that read code read. Asked with `S.is(CodeFile)`.
 *
 * @see {@link CodeFile.Encoded} for the code file supplied as a string
 * @category models
 */
export const CodeFile = S.String.check(
  S.isPattern(/\.[cm]?[jt]sx?$/, { expected: "a TypeScript or JavaScript file" })
).pipe(
  $I.annotate("CodeFile", { description: "A TypeScript or JavaScript file, by its name" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type CodeFile = typeof CodeFile.Type

export declare namespace CodeFile {
  /**
   * The encoded value of `CodeFile`, written out.
   *
   * @see {@link CodeFile} for the schema that checks the code file supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A TypeScript file, by its name
 *
 * **Details**
 *
 * A TypeScript file, by its name (`.ts`, `.tsx`, `.mts`, `.cts`). Asked with `S.is(TypeScriptFile)`.
 *
 * @see {@link TypeScriptFile.Encoded} for the type script file supplied as a string
 * @category models
 */
export const TypeScriptFile = S.String.check(S.isPattern(/\.[cm]?tsx?$/, { expected: "a TypeScript file" })).pipe(
  $I.annotate("TypeScriptFile", { description: "A TypeScript file, by its name" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type TypeScriptFile = typeof TypeScriptFile.Type

export declare namespace TypeScriptFile {
  /**
   * The encoded value of `TypeScriptFile`, written out.
   *
   * @see {@link TypeScriptFile} for the schema that checks the type script file supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A test's file: in a test folder, or a .test or .spec code file
 *
 * **Details**
 *
 * A test's file, as `RepoPath` reads `test`: in a `test`, `tests` or `__tests__` folder at any depth, or a `.test` or
 * `.spec` code file. Two other laws retain narrower definitions for their own checks.
 *
 * decision: 2026-12-01-each-cli-law-keeps-its-own-reading-of-a-test-file
 *
 * @see {@link TestFile.Encoded} for the test file supplied as a string
 * @category models
 */
export const TestFile = S.String.check(S.makeFilter(inATest, { expected: "a test's file" })).pipe(
  $I.annotate("TestFile", { description: "A test's file: in a test folder, or a .test or .spec code file" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type TestFile = typeof TestFile.Type

export declare namespace TestFile {
  /**
   * The encoded value of `TestFile`, written out.
   *
   * @see {@link TestFile} for the schema that checks the test file supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A tool's configuration file, by its name
 *
 * **Details**
 *
 * A tool's configuration file: `vite.config.ts`, `vitest.config.ts`, `oxlint.config.ts` and the like.
 *
 * @see {@link ConfigFile.Encoded} for the config file supplied as a string
 * @category models
 */
export const ConfigFile = S.String.check(
  S.isPattern(/(?:^|\/)[^/]+\.config\.[cm]?[jt]s$/, { expected: "a tool's configuration file" })
).pipe(
  $I.annotate("ConfigFile", { description: "A tool's configuration file, by its name" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type ConfigFile = typeof ConfigFile.Type

export declare namespace ConfigFile {
  /**
   * The encoded value of `ConfigFile`, written out.
   *
   * @see {@link ConfigFile} for the schema that checks the config file supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A path relative to a checkout that stays inside it
 *
 * **Details**
 *
 * A path relative to a checkout that stays inside it: one that neither climbs out (`..`) nor is absolute (`/`).
 *
 * **Example** (A path relative to a checkout that stays inside it)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { InsideCheckout } from "./Text.schema.ts"
 *
 * S.is(InsideCheckout)("src/a.ts") // => true
 * S.is(InsideCheckout)("../other/a.ts") // => false
 * ```
 *
 * @see {@link InsideCheckout.Encoded} for the inside checkout supplied as a string
 * @category models
 */
export const InsideCheckout = S.String.check(
  S.makeFilter((path: string) => !Str.startsWith("..")(path) && !Str.startsWith("/")(path), {
    expected: "a path inside the checkout"
  })
).pipe(
  $I.annotate("InsideCheckout", { description: "A path relative to a checkout that stays inside it" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type InsideCheckout = typeof InsideCheckout.Type

export declare namespace InsideCheckout {
  /**
   * The encoded value of `InsideCheckout`, written out.
   *
   * @see {@link InsideCheckout} for the schema that checks the inside checkout supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A folder with every file under it, or one file
 *
 * **Details**
 *
 * What one written path of a list covers (the paths a law leaves out, the paths that keep a pattern on purpose): a
 * folder, with every file under it, or one file.
 *
 * @see {@link PathCover.Encoded} for the input alternatives `Folder.Encoded` and `File.Encoded`
 * @see {@link CoverPath} for how the written path distinguishes a folder from a file
 * @category models
 */
export const PathCover = S.TaggedUnion({
  Folder: {
    prefix: S.String.pipe(S.annotateKey({ description: "The folder, from the root, with its closing slash" }))
  },
  File: {
    path: S.String.pipe(S.annotateKey({ description: "The file's whole path, from the root" }))
  }
}).pipe($I.annotate("PathCover", { description: "A folder with every file under it, or one file" }))

export type PathCover = typeof PathCover.Type

export declare namespace PathCover {
  /**
   * Narrows `PathCover` to records whose `_tag` is `"Folder"`. Read the decoded payload from `prefix`.
   *
   * @category models
   */
  export type Folder = Extract<PathCover, { readonly _tag: "Folder" }>
  /**
   * The wire representation of the `Folder` case of `PathCover` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Folder {
    /**
     * The `Folder` case of `PathCover` in its serialized form, with `prefix`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Folder"
      readonly prefix: string
    }
  }
  /**
   * Narrows `PathCover` to records whose `_tag` is `"File"`. Read the decoded payload from `path`.
   *
   * @category models
   */
  export type File = Extract<PathCover, { readonly _tag: "File" }>
  /**
   * The wire representation of the `File` case of `PathCover` is available as `Encoded`.
   *
   * @category models
   */
  export namespace File {
    /**
     * The `File` case of `PathCover` in its serialized form, with `path`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "File"
      readonly path: string
    }
  }
  /**
   * The encoded form accepted by the `PathCover` schema.
   *
   * @see {@link PathCover} for the schema that distinguishes the cases `Folder.Encoded` and `File.Encoded`
   * @category models
   */
  export type Encoded = Folder.Encoded | File.Encoded
}

/**
 * A written path, read for the folder or file it covers
 *
 * **Details**
 *
 * A path as a list writes it, read for what it covers: a folder by its closing slash, a file by its whole path.
 *
 * **Example** (Distinguishing a folder prefix from a single file)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { CoverPath } from "./Text.schema.ts"
 *
 * const cover = await Effect.runPromise(S.decodeEffect(CoverPath)(".agents/"))
 * cover._tag === "Folder" && cover.prefix
 * // => ".agents/"
 * ```
 *
 * @see {@link CoverPath.Encoded} for the cover path supplied as a string
 * @see {@link PathCover} for the decoded file or folder
 * @category models
 */
export const CoverPath = S.String.pipe(
  S.decodeTo(PathCover, {
    decode: SchemaGetter.transform((written: string): PathCover =>
      Str.endsWith("/")(written)
        ? PathCover.cases.Folder.make({ prefix: written })
        : PathCover.cases.File.make({ path: written })
    ),
    encode: SchemaGetter.transform(PathCover.match({ Folder: ({ prefix }) => prefix, File: ({ path }) => path }))
  }),
  $I.annotate("CoverPath", { description: "A written path, read for the folder or file it covers" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type CoverPath = typeof CoverPath.Type

export declare namespace CoverPath {
  /**
   * The encoded value of `CoverPath`, written out.
   *
   * @see {@link CoverPath} for the schema that checks the cover path supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Whether `file`, from the root, is covered by the path `written`: under it when it is a folder (its closing slash),
 * the same path when it is a file.
 *
 * **Example** (Recognizing a file beneath an included directory)
 *
 * ```ts
 * import { isCoveredBy } from "./Text.schema.ts"
 *
 * isCoveredBy(".agents/")(".agents/skills/a.md") // => true
 * isCoveredBy("a/b.ts")("a/b.ts.bak") // => false
 * ```
 *
 * @category predicates
 */
export const isCoveredBy =
  (written: string) =>
  (file: string): boolean =>
    O.exists(
      CoverPath.decodeOption(written),
      PathCover.match({ Folder: ({ prefix }) => Str.startsWith(prefix)(file), File: ({ path }) => file === path })
    )

/**
 * The files a law reads and the exceptions that are stale: `files` with every file an exception's path covers taken
 * out, and each exception's path that covers none of them, so the law can say to take it off.
 *
 * @category getters
 */
export const splitByExceptions: {
  /**
   * Data-last: the exceptions first, for a pipe over the files.
   *
   * **Example** (Leaving out an excepted folder in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { splitByExceptions } from "./Text.schema.ts"
   *
   * pipe(["a/x.ts", "b.ts"], splitByExceptions([{ path: "a/" }]))
   * // => { read: ["b.ts"], stale: [] }
   * ```
   */
  (
    exceptions: ReadonlyArray<{ readonly path: string }>
  ): (files: ReadonlyArray<string>) => { readonly read: ReadonlyArray<string>; readonly stale: ReadonlyArray<string> }
  /**
   * Data-first: the files, then the exceptions.
   *
   * **Example** (Naming an exception that covers no file)
   *
   * ```ts
   * import { splitByExceptions } from "./Text.schema.ts"
   *
   * splitByExceptions(["a/x.ts", "b.ts"], [{ path: "a/" }, { path: "c.ts" }])
   * // => { read: ["b.ts"], stale: ["c.ts"] }
   * ```
   */
  (
    files: ReadonlyArray<string>,
    exceptions: ReadonlyArray<{ readonly path: string }>
  ): { readonly read: ReadonlyArray<string>; readonly stale: ReadonlyArray<string> }
} = dual(
  2,
  (
    files: ReadonlyArray<string>,
    exceptions: ReadonlyArray<{ readonly path: string }>
  ): { readonly read: ReadonlyArray<string>; readonly stale: ReadonlyArray<string> } => ({
    read: A.filter(files, (file) => !A.some(exceptions, ({ path }) => isCoveredBy(path)(file))),
    stale: A.filterMap(exceptions, ({ path }) =>
      A.some(files, (file) => isCoveredBy(path)(file)) ? Result.failVoid : Result.succeed(path)
    )
  })
)

/**
 * A schema read from JSON with comments and trailing commas (`tsconfig.json`, `turbo.json`, `.oxlintrc.*.jsonc`):
 * each comment blanked and each trailing comma dropped (`Sync.rules.ts`), then parsed and decoded through the
 * schema. Plain JSON is JSON with comments, so encoding writes JSON.
 *
 * @category combinators
 */
export const jsoncOf = <Sch extends S.Constraint>(schema: Sch) =>
  S.String.pipe(
    S.decodeTo(S.String, {
      decode: SchemaGetter.transform((text: string) => dropTrailingCommas(blankComments(text))),
      encode: SchemaGetter.passthrough()
    }),
    S.decodeTo(S.fromJsonString(schema))
  )

/**
 * JSON that may hold comments and trailing commas
 *
 * **Details**
 *
 * `decodeOption` gives the value the text holds, or none when the text cannot be read.
 *
 * @see {@link JsoncText.Encoded} for the jsonc text supplied as a string
 * @category models
 */
export const JsoncText = jsoncOf(S.Unknown).pipe(
  $I.annotate("JsoncText", { description: "JSON that may hold comments and trailing commas" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/**
 * Text containing a positive integer
 *
 * @see {@link PositiveIntegerText.Encoded} for the positive integer text supplied as a string
 * @category models
 */
export const PositiveIntegerText = S.NumberFromString.check(S.isInt(), S.isGreaterThanOrEqualTo(1)).pipe(
  $I.annotate("PositiveIntegerText", { description: "Text containing a positive integer" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema),
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

export type PositiveIntegerText = typeof PositiveIntegerText.Type

export declare namespace PositiveIntegerText {
  /**
   * The text holding the number.
   *
   * @see {@link PositiveIntegerText} for the schema that checks the positive integer text supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Decodes JSON, or JSON with comments and trailing commas, through a schema. What does not decode is a sentence
 * naming the file.
 *
 * @category converting
 */
export const decodeJsonc =
  <Sch extends S.Constraint>(schema: Sch) =>
  (file: string, text: string): Effect.Effect<Sch["Type"], RepoError, Sch["DecodingServices"]> =>
    S.decodeEffect(jsoncOf(schema))(text).pipe(
      Effect.mapError((cause) =>
        RepoError.make({ path: file, message: `${file} is not what was expected: ${cause.message}` })
      )
    )

export type JsoncText = typeof JsoncText.Type

export declare namespace JsoncText {
  /**
   * The encoded value of `JsoncText`, written out.
   *
   * @see {@link JsoncText} for the schema that checks the jsonc text supplied as a string
   * @category models
   */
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
const fieldsOf = (text: string): R.ReadonlyRecord<string, string> => {
  const lines = Str.split("\n")(text)
  if (!O.exists(A.head(lines), (line) => Str.trim(line) === "---")) return R.empty<string, string>()
  const block = A.takeWhile(A.drop(lines, 1), (line) => Str.trim(line) !== "---")
  // A block never closed by `---` is no frontmatter, so no line of the body is read as a field.
  if (!O.exists(A.get(lines, block.length + 1), (line) => Str.trim(line) === "---")) return R.empty<string, string>()
  const pairs = A.filterMap(block, (line) =>
    pipe(
      Str.match(/^([A-Za-z_][\w-]*):(.*)$/)(line),
      O.flatMap((found) => O.all([A.get(found, 1), O.map(A.get(found, 2), unquoted)])),
      O.filter(([, value]) => Str.isNonEmpty(value)),
      O.match({ onNone: () => Result.failVoid, onSome: Result.succeed })
    )
  )
  return R.map(
    A.groupBy(pairs, ([name]) => name),
    (group) => A.headNonEmpty(group)[1]
  )
}

/**
 * The fields of a Markdown file's frontmatter
 *
 * **Details**
 *
 * The frontmatter of a Markdown file, as the decisions and the documents write it: a block between two `---` lines
 * at the top, one `name: value` a line, a value maybe in quotes. A text with no block, or one never closed, has no
 * fields. Encoded, the block alone, each value in quotes: the body is not the schema's.
 *
 * @see {@link Frontmatter.Encoded} for the frontmatter supplied as a string
 * @category models
 */
export const Frontmatter = S.String.pipe(
  S.decodeTo(S.Record(S.String, S.String), {
    decode: SchemaGetter.transform(fieldsOf),
    encode: SchemaGetter.transform(
      (fields: R.ReadonlyRecord<string, string>) =>
        `---\n${A.join(
          R.collect(fields, (name, value) => `${name}: ${quoted(value)}\n`),
          ""
        )}---\n`
    )
  }),
  $I.annotate("Frontmatter", { description: "The fields of a Markdown file's frontmatter" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type Frontmatter = typeof Frontmatter.Type

export declare namespace Frontmatter {
  /**
   * The encoded value of `Frontmatter`, written out.
   *
   * @see {@link Frontmatter} for the schema that checks the frontmatter supplied as a string
   * @category models
   */
  export type Encoded = string
}

/** The cells of a row, trimmed: a `\|` is part of its cell, and the edge pipes are no cells. */
const cellsOf = (line: string): ReadonlyArray<string> => {
  const row = Str.trim(line)
  const parts = A.drop(Str.split(/(?<!\\)\|/)(row), 1)
  return A.map(Str.endsWith("|")(row) ? A.dropRight(parts, 1) : parts, Str.trim)
}

/**
 * The cells of one row of a Markdown table
 *
 * **Details**
 *
 * A row of a Markdown table: a line that starts with `|`, decoded into its cells, each trimmed, a `\|` kept in its
 * cell (`PlanStatus.check.ts`). A line that is no row is refused. Encoded, `| a | b |`.
 *
 * @see {@link MarkdownTableRow.Encoded} for the markdown table row supplied as a string
 * @category models
 */
export const MarkdownTableRow = S.String.check(
  S.isPattern(/^\s*\|/, { expected: "a row of a Markdown table, which starts with |" })
).pipe(
  S.decodeTo(S.Array(S.String), {
    decode: SchemaGetter.transform(cellsOf),
    encode: SchemaGetter.transform((cells: ReadonlyArray<string>) => `| ${A.join(cells, " | ")} |`)
  }),
  $I.annotate("MarkdownTableRow", { description: "The cells of one row of a Markdown table" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type MarkdownTableRow = typeof MarkdownTableRow.Type

export declare namespace MarkdownTableRow {
  /**
   * The encoded value of `MarkdownTableRow`, written out.
   *
   * @see {@link MarkdownTableRow} for the schema that checks the markdown table row supplied as a string
   * @category models
   */
  export type Encoded = string
}
