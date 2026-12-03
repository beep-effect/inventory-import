/**
 * `docs retype`: the `type:` line of every document of the corpus whose type is one of the names given, rewritten to
 * one of the fifteen types. It changes that one line of each file and nothing else, and prints each change; run again,
 * it finds nothing to change. It is how types fold into one, and how a folded one comes back: the files it changed are
 * the lines it printed.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { out } from "../../Report.schema.ts"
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
 * The line each finding prints, to standard output: the command refuses nothing.
 *
 * @category rendering
 */
export const retypeSentence: (finding: RetypeFinding) => Line = RetypeFinding.match({
  Retyped: ({ file, line, from, to }) => out(`docs retype  ${file}:${line}  ${from} -> ${to}`),
  Unchanged: ({ from, to }) =>
    out(`docs retype  no document names ${A.join(from, ", ")}; nothing changed (${to} stays as it is)`)
})

/**
 * The text of a file with its line `line` (from 1) made `type: <to>`, when that line is the `type` key; none otherwise.
 * A line ending in a carriage return keeps it.
 *
 * @category rules
 */
export const retyped = (input: {
  readonly text: string
  readonly line: number
  readonly to: DocumentTypeName
}): O.Option<string> => {
  const lines = Str.split("\n")(input.text)
  return O.flatMap(A.get(lines, input.line - 1), (written) =>
    Str.startsWith("type:")(written)
      ? O.map(
          A.replace(lines, input.line - 1, `type: ${input.to}${Str.endsWith("\r")(written) ? "\r" : ""}`),
          A.join("\n")
        )
      : O.none()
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
}): Effect.fn.Return<ReadonlyArray<RetypeFinding>, RepoError, Corpus | Repo> {
  const corpus = yield* Corpus
  const repo = yield* Repo
  const graph = yield* corpus.graph
  const targets = toRetype({ documents: HashMap.toValues(graph.documents), from: input.from, to: input.to })
  const done = yield* Effect.forEach(
    targets,
    Effect.fnUntraced(function* (target): Effect.fn.Return<O.Option<RetypeFinding>, RepoError> {
      const path = repo.join(repo.root, target.file)
      const text = yield* repo.text(path)
      return yield* O.match(retyped({ text, line: target.line, to: input.to }), {
        onNone: () => Effect.succeedNone,
        onSome: (next) =>
          Effect.as(
            repo.write(path, next),
            O.some(
              RetypeFinding.cases.Retyped.make({
                file: target.file,
                line: target.line,
                from: target.from,
                to: input.to
              })
            )
          )
      })
    }),
    { concurrency: 1 }
  )
  const changed = A.getSomes(done)
  return A.isReadonlyArrayNonEmpty(changed)
    ? changed
    : [RetypeFinding.cases.Unchanged.make({ from: input.from, to: input.to })]
})
