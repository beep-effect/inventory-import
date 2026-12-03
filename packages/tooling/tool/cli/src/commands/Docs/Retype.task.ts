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
import * as Str from "effect/String"

import { CST, isMap, isScalar, parseDocument } from "yaml"

import { $RepoCliId } from "@beep/identity/packages"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { out } from "../../Report.schema.ts"
import { frontmatterOf } from "./Corpus.rules.ts"
import type { Document } from "./Corpus.schema.ts"
import { FileLine, Frontmatter, RootPath } from "./Corpus.schema.ts"
import { Corpus } from "./Corpus.service.ts"
import { DocumentTypeName } from "./DocumentType.schema.ts"

const $I = $RepoCliId.create("commands/Docs/Retype.task")

const typeKey = S.NonEmptyString.pipe(S.annotateKey({ description: "A type a document names" }))

/**
 * What `docs retype` did: one document's `type:` line rewritten, or nothing found to rewrite.
 *
 * @category schemas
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
}).pipe($I.annoteSchema("RetypeFinding", { description: "What docs retype did to the documents" }))

/** The decoded value of `RetypeFinding`. */
export type RetypeFinding = typeof RetypeFinding.Type

/** `RetypeFinding` and each case, written out. */
export declare namespace RetypeFinding {
  export type Retyped = Extract<RetypeFinding, { readonly _tag: "Retyped" }>
  export namespace Retyped {
    export interface Encoded {
      readonly _tag: "Retyped"
      readonly file: string
      readonly line: number
      readonly from: string
      readonly to: DocumentTypeName.Encoded
    }
  }
  export type Unchanged = Extract<RetypeFinding, { readonly _tag: "Unchanged" }>
  export namespace Unchanged {
    export interface Encoded {
      readonly _tag: "Unchanged"
      readonly from: ReadonlyArray<string>
      readonly to: DocumentTypeName.Encoded
    }
  }
  export type Encoded = Retyped.Encoded | Unchanged.Encoded
}

/**
 * The line printed for a successful edit or a run with no matches.
 *
 * @category rendering
 */
export const retypeSentence: (finding: RetypeFinding) => Line = RetypeFinding.match({
  Retyped: ({ file, line, from, to }) => out(`docs retype  ${file}:${line}  ${from} -> ${to}`),
  Unchanged: ({ from, to }) =>
    out(`docs retype  no document names ${A.join(from, ", ")}; nothing changed (${to} stays as it is)`)
})

/** Replaces only the selected YAML scalar, preserving comments and the original line endings. */
export const retyped = (input: {
  readonly text: string
  readonly line: number
  readonly from: string
  readonly to: DocumentTypeName
}): O.Option<string> => {
  const before = frontmatterOf(input.text)
  if (!Frontmatter.guards.Mapping(before) || before.keys.type !== input.line || before.fields.type !== input.from)
    return O.none()
  const start = O.getOrElse(Str.indexOf("\n")(input.text), () => -1) + 1
  const remainder = Str.slice(start)(input.text)
  const end = Str.search(/^---\r?$/m)(remainder)
  if (O.isNone(end)) return O.none()
  const parsed = parseDocument(Str.slice(0, end.value)(remainder), { keepSourceTokens: true })
  if (!isMap(parsed.contents)) return O.none()
  const value = parsed.contents.get("type", true)
  if (!isScalar(value) || value.range == null || value.anchor !== undefined) return O.none()
  const token = value.srcToken
  const suffix = token?.type === "block-scalar" ? A.join(A.map(A.drop(token.props, 1), CST.stringify), "") : ""
  const next =
    Str.slice(0, start + value.range[0])(input.text) + input.to + suffix + Str.slice(start + value.range[1])(input.text)
  const after = frontmatterOf(next)
  return Frontmatter.guards.Mapping(after) && after.fields.type === input.to ? O.some(next) : O.none()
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
          O.match(
            O.filter(document.type, (type) => type !== input.to && A.contains(input.from, type)),
            {
              onNone: () => Result.failVoid,
              onSome: (from) =>
                O.match(R.get(keys, "type"), {
                  onNone: () => Result.failVoid,
                  onSome: (line) => Result.succeed({ file: document.path, line, from })
                })
            }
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
 * @category tasks
 */
export const docsRetype = Effect.fn("Docs.retype")(function* (input: {
  readonly from: ReadonlyArray<string>
  readonly to: DocumentTypeName
}): Effect.fn.Return<ReadonlyArray<RetypeFinding>, RepoError, Corpus | Repo | FileSystem.FileSystem> {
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
      { readonly path: string; readonly text: string; readonly finding: RetypeFinding },
      RepoError
    > {
      const path = repo.join(root, target.file)
      if ((yield* realPath(path)) !== path)
        return yield* RepoError.make({ path, message: `${target.file}: cannot retype through a symbolic link` })
      const text = yield* repo.text(path)
      const next = retyped({ ...target, text, to: input.to })
      if (O.isNone(next))
        return yield* RepoError.make({
          path,
          message: `${target.file}: could not replace the selected YAML type value`
        })
      return { path, text: next.value, finding: RetypeFinding.cases.Retyped.make({ ...target, to: input.to }) }
    }),
    { concurrency: 1 }
  )
  const encoder = new TextEncoder()
  yield* Effect.forEach(
    edits,
    (edit) =>
      fs.open(edit.path, { flag: "r+", noFollow: true }).pipe(
        Effect.flatMap((file) => {
          const bytes = encoder.encode(edit.text)
          return file.writeAll(bytes).pipe(Effect.andThen(file.truncate(bytes.length)))
        }),
        Effect.scoped,
        Effect.mapError((cause) => RepoError.make({ path: edit.path, message: cause.message }))
      ),
    { concurrency: 1, discard: true }
  )
  return A.isReadonlyArrayNonEmpty(edits)
    ? A.map(edits, (edit) => edit.finding)
    : [RetypeFinding.cases.Unchanged.make({ from: input.from, to: input.to })]
})
