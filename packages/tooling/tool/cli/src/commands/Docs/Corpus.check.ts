/**
 * The part of `docs check` that holds the corpus: every document of `docs/`, `goals/`,
 * `explorations/` and the root `decisions/` has frontmatter that is a YAML mapping, or none, and no link of its body
 * outside code names a path where nothing is. Each refusal names the file and the line.
 *
 * **Details**
 *
 * The lists are `docs graph`'s, taken from the same function (`graphFindings`), so what the check refuses is what the
 * graph prints, word for word. A document with no frontmatter block at all is not refused here: whether it must carry
 * one is a question for a check of its own. A document git lists that cannot be read is printed and refused nothing: its frontmatter and links
 * are unknown, not wrong, and the reason (a link to nothing, say) is the file system's.
 *
 * The corpus is the `Corpus` service's: the files git would commit, tracked or new and not ignored, read once and
 * shared with any other check that asks. A new document is held before it is added, as `planAgainstMain` holds a
 * plan; CI has no such file, so there the corpus is what the pull request holds.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import type { DocumentGraph } from "./Corpus.schema.ts"
import { FileLine, RootPath } from "./Corpus.schema.ts"
import { Corpus } from "./Corpus.service.ts"
import { GraphFinding, graphFindings } from "./Graph.task.ts"

const countKey = (description: string) => S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(S.annotateKey({ description }))
const fileKey = RootPath.pipe(S.annotateKey({ description: "The document, from the repository's root" }))
const lineKey = FileLine.pipe(S.annotateKey({ description: "The line, counted from 1 at the top of the file" }))

/**
 * Frontmatter that is no YAML mapping or a link to nothing, refused; an unread document; or all held
 *
 * **Details**
 *
 * What `docs check` finds in the corpus: a frontmatter block that is no YAML mapping and a link to a path where nothing
 * is, each refused; a document that could not be read, printed; or that every document holds.
 *
 * @category models
 */
export const CorpusFinding = S.TaggedUnion({
  NoMapping: {
    file: fileKey,
    line: lineKey,
    reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why the block is no YAML mapping" }))
  },
  Missing: {
    file: fileKey,
    line: lineKey,
    written: S.NonEmptyString.pipe(S.annotateKey({ description: "The link's destination as written" }))
  },
  Unread: {
    file: fileKey,
    reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why it could not be read" }))
  },
  Held: {
    documents: countKey("How many documents were read"),
    links: countKey("How many of their links name a path in the repository")
  }
}).pipe(
  $I.annotate("CorpusFinding", {
    description: "Frontmatter that is no YAML mapping or a link to nothing, refused; an unread document; or all held"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints: a refusal to standard error, the rest to standard output.
     *
     * @category rendering
     */
    corpusSentence: schema.match({
      NoMapping: ({ file, line, reason }) =>
        fail(
          `${file}:${line}, frontmatter refused: ${reason}.\n` +
            "    A document's frontmatter opens with --- on its first line and closes at the next line that is ---;\n" +
            "    between them it is one YAML mapping, one `key: value` a line, each key text and once. A value that holds\n" +
            '    ": " or opens with [, { or # goes in quotes (goals/documents-graph, step 2).'
        ),
      Missing: ({ file, line, written }) =>
        fail(
          `${file}:${line} links to ${written}, where git holds nothing (a file it ignores is nothing, as on CI). Point\n` +
            "    the link at the file where it is now, from the document's own folder (from the repository's root for a\n" +
            "    link that starts with /), or take it out (goals/documents-graph, step 2)."
        ),
      Unread: ({ file, reason }) =>
        out(`docs:check  ${file} could not be read, so its frontmatter and links were not checked: ${reason}`),
      Held: ({ documents, links }) =>
        out(
          `docs:check OK  the frontmatter of ${documents} documents is a YAML mapping or absent, and their ${links} links into the repository each name a path that is there`
        )
    })
  }))
)

export type CorpusFinding = typeof CorpusFinding.Type

export declare namespace CorpusFinding {
  /**
   * Narrows `CorpusFinding` to records whose `_tag` is `"NoMapping"`.
   *
   * @category models
   */
  export type NoMapping = Extract<CorpusFinding, { readonly _tag: "NoMapping" }>
  /**
   * The wire representation of the `NoMapping` case of `CorpusFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoMapping {
    /**
     * The `NoMapping` case of `CorpusFinding` in its serialized form, with `file`, `line`, `reason`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoMapping"
      readonly file: string
      readonly line: number
      readonly reason: string
    }
  }
  /**
   * Narrows `CorpusFinding` to records whose `_tag` is `"Missing"`.
   *
   * @category models
   */
  export type Missing = Extract<CorpusFinding, { readonly _tag: "Missing" }>
  /**
   * The wire representation of the `Missing` case of `CorpusFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Missing {
    /**
     * The `Missing` case of `CorpusFinding` in its serialized form, with `file`, `line`, `written`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Missing"
      readonly file: string
      readonly line: number
      readonly written: string
    }
  }
  /**
   * Narrows `CorpusFinding` to records whose `_tag` is `"Unread"`.
   *
   * @category models
   */
  export type Unread = Extract<CorpusFinding, { readonly _tag: "Unread" }>
  /**
   * The wire representation of the `Unread` case of `CorpusFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unread {
    /**
     * The `Unread` case of `CorpusFinding` in its serialized form, with `file`, `reason`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unread"
      readonly file: string
      readonly reason: string
    }
  }
  /**
   * Narrows `CorpusFinding` to records whose `_tag` is `"Held"`.
   *
   * @category models
   */
  export type Held = Extract<CorpusFinding, { readonly _tag: "Held" }>
  /**
   * The wire representation of the `Held` case of `CorpusFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Held {
    /**
     * The `Held` case of `CorpusFinding` in its serialized form, with `documents`, `links`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Held"
      readonly documents: number
      readonly links: number
    }
  }
  /**
   * The encoded form accepted by the `CorpusFinding` schema.
   *
   * @category models
   */
  export type Encoded = NoMapping.Encoded | Missing.Encoded | Unread.Encoded | Held.Encoded
}

const fail = (text: string): Line => err(`docs:check FAIL  ${text}`)

/**
 * The corpus held: each frontmatter block that is no YAML mapping and each link to a path where nothing is, refused, in
 * the order `docs graph` lists them; each document that could not be read, printed; and when nothing is refused, that
 * the corpus holds.
 *
 * @category getters
 */
export const corpusFindings = (graph: DocumentGraph): ReadonlyArray<CorpusFinding> => {
  const listed = graphFindings(graph)
  const found = A.filterMap(
    listed,
    GraphFinding.match({
      Counted: () => Result.failVoid,
      Unparsed: ({ file, line, reason }) => Result.succeed(CorpusFinding.cases.NoMapping.make({ file, line, reason })),
      Missing: ({ file, line, written }) => Result.succeed(CorpusFinding.cases.Missing.make({ file, line, written })),
      Unread: ({ file, reason }) => Result.succeed(CorpusFinding.cases.Unread.make({ file, reason }))
    })
  )
  if (A.some(found, CorpusFinding.isAnyOf(["NoMapping", "Missing"]))) return found
  const held = A.filterMap(
    listed,
    GraphFinding.match({
      Counted: ({ documents, internal }) =>
        Result.succeed(CorpusFinding.cases.Held.make({ documents, links: internal })),
      Unparsed: () => Result.failVoid,
      Missing: () => Result.failVoid,
      Unread: () => Result.failVoid
    })
  )
  return A.appendAll(found, held)
}

/**
 * Reads the corpus and holds it.
 *
 * @category programs
 */
export const corpusCheck = Effect.fn("Corpus.check")(function* (): Effect.fn.Return<
  ReadonlyArray<CorpusFinding>,
  RepoError,
  Corpus
> {
  const corpus = yield* Corpus
  const graph = yield* corpus.graph
  return corpusFindings(graph)
})
