/**
 * Folds document types and prints the path and line of each changed YAML value.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { Range, Scalar } from "yaml"
import { CST, isMap, isScalar, parseDocument } from "yaml"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { frontmatterOf } from "./Corpus.rules.ts"
import type { Document } from "./Corpus.schema.ts"
import { FileLine, Frontmatter, RootPath } from "./Corpus.schema.ts"
import { Corpus } from "./Corpus.service.ts"
import { DocumentTypeName } from "./DocumentType.schema.ts"

const typeKey = S.NonEmptyString.pipe(S.annotateKey({ description: "A type a document names" }))

/**
 * What docs retype did to the documents
 *
 * **Details**
 *
 * What `docs retype` did: one document's `type:` line rewritten, or nothing found to rewrite.
 *
 * @see {@link RetypeFinding.Encoded} for the input alternatives `Retyped.Encoded` and `Unchanged.Encoded`
 * @category models
 */
export const RetypeFinding = S.TaggedUnion({
  Retyped: {
    file: RootPath.pipe(S.annotateKey({ description: "The document, from the repository's root" })),
    line: FileLine.pipe(S.annotateKey({ description: "The line of its `type` key" })),
    from: typeKey,
    to: DocumentTypeName.pipe(S.annotateKey({ description: "The type it names now" }))
  },
  Unchanged: {
    from: S.Array(typeKey).pipe(S.annotateKey({ description: "The types looked for" })),
    to: DocumentTypeName.pipe(S.annotateKey({ description: "The type they would have become" }))
  }
}).pipe(
  $I.annotate("RetypeFinding", { description: "What docs retype did to the documents" }),
  withStatics((schema) => ({
    /**
     * The line printed for a successful edit or a run with no matches.
     *
     * @category rendering
     */
    retypeSentence: schema.match({
      Retyped: ({ file, line, from, to }) => out(`docs retype  ${file}:${line}  ${from} -> ${to}`),
      Unchanged: ({ from, to }) =>
        out(`docs retype  no document needs retyping from ${A.join(from, ", ")} to ${to}; nothing changed`)
    })
  }))
)

export type RetypeFinding = typeof RetypeFinding.Type

export declare namespace RetypeFinding {
  /**
   * Narrows `RetypeFinding` to records whose `_tag` is `"Retyped"`.
   *
   * @category models
   */
  export type Retyped = Extract<RetypeFinding, { readonly _tag: "Retyped" }>
  /**
   * The wire representation of the `Retyped` case of `RetypeFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Retyped {
    /**
     * The `Retyped` case of `RetypeFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Retyped"
      readonly file: string
      readonly line: number
      readonly from: string
      readonly to: DocumentTypeName.Encoded
    }
  }
  /**
   * Narrows `RetypeFinding` to records whose `_tag` is `"Unchanged"`.
   *
   * @category models
   */
  export type Unchanged = Extract<RetypeFinding, { readonly _tag: "Unchanged" }>
  /**
   * The wire representation of the `Unchanged` case of `RetypeFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unchanged {
    /**
     * The `Unchanged` case of `RetypeFinding` in its serialized form, with `from`, `to`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unchanged"
      readonly from: ReadonlyArray<string>
      readonly to: DocumentTypeName.Encoded
    }
  }
  /**
   * The encoded form accepted by the `RetypeFinding` schema.
   *
   * @see {@link RetypeFinding} for the schema that distinguishes the cases `Retyped.Encoded` and `Unchanged.Encoded`
   * @category models
   */
  export type Encoded = Retyped.Encoded | Unchanged.Encoded
}

/** Whether the frontmatter reads this `type` on this line. */
const readsType = (input: { readonly text: string; readonly line: number; readonly from: string }): boolean => {
  const before = frontmatterOf(input.text)
  return Frontmatter.guards.Mapping(before) && before.keys.type === input.line && before.fields.type === input.from
}

/** The `type` scalar of the frontmatter, with its range and the offset of the frontmatter's body, when it is a plain value. */
const typeScalar = (
  text: string
): O.Option<{ readonly start: number; readonly value: Scalar; readonly range: Range }> => {
  const start = O.getOrElse(Str.indexOf("\n")(text), () => -1) + 1
  const remainder = Str.slice(start)(text)
  const end = Str.search(/^---\r?$/m)(remainder)
  if (O.isNone(end)) return O.none()
  const parsed = parseDocument(Str.slice(0, end.value)(remainder), { keepSourceTokens: true })
  if (!isMap(parsed.contents)) return O.none()
  const value = parsed.contents.get("type", true)
  return isScalar(value) && value.range != null && value.anchor === undefined
    ? O.some({ start, value, range: value.range })
    : O.none()
}

/** What a block scalar keeps after its value: its comments and line ends. */
const suffixOf = (value: Scalar): string => {
  const token = value.srcToken
  return token?.type === "block-scalar" ? A.join(A.map(A.drop(token.props, 1), CST.stringify), "") : ""
}

/**
 * Replaces only the selected YAML scalar, preserving comments and the original line endings.
 *
 * @category converting
 */
export const retyped = (input: {
  readonly text: string
  readonly line: number
  readonly from: string
  readonly to: DocumentTypeName
}): O.Option<string> => {
  if (!readsType(input)) return O.none()
  return typeScalar(input.text).pipe(
    O.flatMap(({ start, value, range }) => {
      const [begin, end] = range
      const next =
        Str.slice(0, start + begin)(input.text) + input.to + suffixOf(value) + Str.slice(start + end)(input.text)
      const after = frontmatterOf(next)
      return Frontmatter.guards.Mapping(after) && after.fields.type === input.to ? O.some(next) : O.none()
    })
  )
}

/** The documents to retype: those whose `type` is one of `from`, with the line of their `type` key, by path. */
const toRetype = (input: {
  readonly documents: ReadonlyArray<Document>
  readonly from: ReadonlyArray<string>
  readonly to: DocumentTypeName
}): ReadonlyArray<{ readonly file: string; readonly line: number; readonly from: string }> =>
  A.filterMap(
    A.sort(
      input.documents,
      Order.mapInput(Order.String, (document: Document) => document.path)
    ),
    (document) =>
      Frontmatter.match(document.frontmatter, {
        Mapping: ({ keys }) =>
          document.type.pipe(
            O.filter((type) => type !== input.to && A.contains(input.from, type)),
            O.match({
              onNone: () => Result.failVoid,
              onSome: (from) =>
                O.match(R.get(keys, "type"), {
                  onNone: () => Result.failVoid,
                  onSome: (line) => Result.succeed({ file: document.path, line, from })
                })
            })
          ),
        Absent: () => Result.failVoid,
        NotMapping: () => Result.failVoid,
        Unparsed: () => Result.failVoid
      })
  )

/**
 * Rewrites the `type:` line of each document of the corpus whose type is one of `from` to `to`, and says what it
 * changed; with nothing to change, it says so.
 *
 * @category programs
 */
export const docsRetype = Effect.fn("Docs.retype")(function* (input: {
  readonly from: ReadonlyArray<string>
  readonly to: DocumentTypeName
}): Effect.fn.Return<ReadonlyArray<RetypeFinding>, RepoError, Corpus | Repo | FileSystem.FileSystem | Scope.Scope> {
  const corpus = yield* Corpus
  const repo = yield* Repo
  const graph = yield* corpus.graph
  const targets = toRetype({ documents: HashMap.toValues(graph.documents), from: input.from, to: input.to })
  const fs = yield* FileSystem.FileSystem
  const realPath = (path: string) =>
    fs.realPath(path).pipe(Effect.mapError((cause) => RepoError.make({ path, message: cause.message })))
  const root = yield* realPath(repo.root)
  const edits = yield* Effect.forEach(
    targets,
    Effect.fnUntraced(function* (target): Effect.fn.Return<
      {
        readonly path: string
        readonly file: FileSystem.File
        readonly bytes: Uint8Array
        readonly finding: RetypeFinding.Retyped
      },
      RepoError,
      Scope.Scope
    > {
      const path = repo.join(root, target.file)
      if ((yield* realPath(path)) !== path)
        return yield* RepoError.make({ path, message: `${target.file}: cannot retype through a symbolic link` })
      const file = yield* fs
        .open(path, { flag: "r+", noFollow: true })
        .pipe(Effect.mapError(RepoError.fromPathError(path)))
      const bytes = yield* fs.readFile(path).pipe(Effect.mapError(RepoError.fromPathError(path)))
      const text = yield* Effect.try({
        try: () => new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes),
        catch: () => RepoError.make({ path, message: `${target.file}: invalid UTF-8` })
      })
      const next = retyped({ ...target, text, to: input.to })
      if (O.isNone(next))
        return yield* RepoError.make({
          path,
          message: `${target.file}: could not replace the selected YAML type value`
        })
      return {
        path,
        file,
        bytes: new TextEncoder().encode(next.value),
        finding: RetypeFinding.cases.Retyped.make({ ...target, to: input.to })
      }
    }),
    { concurrency: 1 }
  ).pipe(
    Effect.mapError((error) => RepoError.make({ path: error.path, message: `${error.message}; no files written` }))
  )
  yield* Effect.forEach(
    edits,
    (edit, index) =>
      edit.file.writeAll(edit.bytes).pipe(
        Effect.andThen(edit.file.truncate(edit.bytes.length)),
        Effect.mapError((cause) =>
          RepoError.make({
            path: edit.path,
            message: `${edit.finding.file}: write failed; this file may be partially written: ${cause.message}. Completed edits:\n${
              A.join(
                A.map(A.take(edits, index), (one) => RetypeFinding.retypeSentence(one.finding).text),
                "\n"
              ) || "none"
            }`
          })
        )
      ),
    { concurrency: 1, discard: true }
  )
  return A.isReadonlyArrayNonEmpty(edits)
    ? A.map(edits, (edit) => edit.finding)
    : [RetypeFinding.cases.Unchanged.make({ from: input.from, to: input.to })]
}, Effect.scoped)
