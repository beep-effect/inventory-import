/**
 * `docs graph`: what the corpus reader finds in the documents of `docs/`, `goals/`, `explorations/` and the root
 * `decisions/`, read as one. It counts the documents, their types and their links, and
 * lists each frontmatter block that is no YAML mapping and each link whose target is not there.
 *
 * **Details**
 *
 * The one thing not to break: it fails nothing. Every line goes to standard output and the command exits 0 whatever it
 * finds; `docs check` refuses the two lists (`corpusCheck`), from this same function, so the two say the same.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import type { RepoError } from "../../Cli.errors.ts"
import type { Line } from "../../Report.schema.ts"
import { out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import type { Document, DocumentGraph } from "./Corpus.schema.ts"
import { CorpusFolder, Edge, FileLine, Frontmatter, FrontmatterHolds, LinkTarget, RootPath } from "./Corpus.schema.ts"
import { Corpus } from "./Corpus.service.ts"
import { DocumentTypeName } from "./DocumentType.schema.ts"

const countKey = (description: string) => S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(S.annotateKey({ description }))
const fileKey = RootPath.pipe(S.annotateKey({ description: "The document, from the repository's root" }))
const lineKey = FileLine.pipe(S.annotateKey({ description: "The line, counted from 1 at the top of the file" }))

/**
 * How many documents name one type
 *
 * **Details**
 *
 * How many documents name one `type`.
 *
 * @category models
 */
export class TypeCount extends S.Opaque<TypeCount, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.NonEmptyString.pipe(S.annotateKey({ description: "The value of `type`" })),
    documents: countKey("How many documents name it"),
    declared: S.Boolean.pipe(S.annotateKey({ description: "Whether it is one of the sixteen types a schema declares" }))
  }).pipe($I.annotate("TypeCount", { description: "How many documents name one type" }))
) {}

export declare namespace TypeCount {
  /**
   * The encoded value of `TypeCount`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly type: string
    readonly documents: number
    readonly declared: boolean
  }
}

/**
 * What the corpus reader finds in the documents
 *
 * **Details**
 *
 * What `docs graph` reports: the counts of the corpus, a document git lists that could not be read, a frontmatter block
 * that is no YAML mapping, and a link whose target is not there.
 *
 * @category models
 */
export const GraphFinding = S.TaggedUnion({
  Counted: {
    documents: countKey("How many documents the four folders hold"),
    types: S.Array(TypeCount).pipe(S.annotateKey({ description: "Each type with its documents, the most first" })),
    untyped: countKey("How many documents name no type in words"),
    internal: countKey("How many links point at a file or folder that is there"),
    edges: countKey("How many of those point at a document of the corpus"),
    missing: countKey("How many links point at a path where nothing is"),
    external: countKey("How many links point outside the repository"),
    unparsed: countKey("How many frontmatter blocks are no YAML mapping")
  },
  Unparsed: {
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
  }
}).pipe($I.annotate("GraphFinding", { description: "What the corpus reader finds in the documents" }))

export type GraphFinding = typeof GraphFinding.Type

export declare namespace GraphFinding {
  /**
   * Narrows `GraphFinding` to records whose `_tag` is `"Counted"`.
   *
   * @category models
   */
  export type Counted = Extract<GraphFinding, { readonly _tag: "Counted" }>
  /**
   * The wire representation of the `Counted` case of `GraphFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Counted {
    /**
     * The `Counted` case of `GraphFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Counted"
      readonly documents: number
      readonly types: ReadonlyArray<TypeCount.Encoded>
      readonly untyped: number
      readonly internal: number
      readonly edges: number
      readonly missing: number
      readonly external: number
      readonly unparsed: number
    }
  }
  /**
   * Narrows `GraphFinding` to records whose `_tag` is `"Unparsed"`.
   *
   * @category models
   */
  export type Unparsed = Extract<GraphFinding, { readonly _tag: "Unparsed" }>
  /**
   * The wire representation of the `Unparsed` case of `GraphFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unparsed {
    /**
     * The `Unparsed` case of `GraphFinding` in its serialized form, with `file`, `line`, `reason`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unparsed"
      readonly file: string
      readonly line: number
      readonly reason: string
    }
  }
  /**
   * Narrows `GraphFinding` to records whose `_tag` is `"Missing"`.
   *
   * @category models
   */
  export type Missing = Extract<GraphFinding, { readonly _tag: "Missing" }>
  /**
   * The wire representation of the `Missing` case of `GraphFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Missing {
    /**
     * The `Missing` case of `GraphFinding` in its serialized form, with `file`, `line`, `written`.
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
   * Narrows `GraphFinding` to records whose `_tag` is `"Unread"`.
   *
   * @category models
   */
  export type Unread = Extract<GraphFinding, { readonly _tag: "Unread" }>
  /**
   * The wire representation of the `Unread` case of `GraphFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unread {
    /**
     * The `Unread` case of `GraphFinding` in its serialized form, with `file`, `reason`.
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
   * The encoded form accepted by the `GraphFinding` schema.
   *
   * @category models
   */
  export type Encoded = Counted.Encoded | Unparsed.Encoded | Missing.Encoded | Unread.Encoded
}

/** What a frontmatter block that is no mapping holds, said. */
const holdsSentence: (holds: FrontmatterHolds) => string = FrontmatterHolds.match({
  Empty: () => "it is empty",
  Scalar: () => "YAML reads it as one value",
  List: () => "YAML reads it as a list"
})

/** Why a document's frontmatter is no YAML mapping; none when it has none or it is one. */
const unparsedOf = (document: Document): O.Option<GraphFinding> =>
  Frontmatter.match(document.frontmatter, {
    Absent: () => O.none(),
    Mapping: () => O.none(),
    NotMapping: ({ line, holds }) =>
      O.some(
        GraphFinding.cases.Unparsed.make({
          file: document.path,
          line,
          reason: `not a mapping: ${holdsSentence(holds)}`
        })
      ),
    Unparsed: ({ line, reason }) => O.some(GraphFinding.cases.Unparsed.make({ file: document.path, line, reason }))
  })

/**
 * What the graph holds, counted, and the lists: each document that could not be read, each frontmatter block that is
 * no YAML mapping and each link whose target is not there, in the order of the documents' paths and then of their
 * lines.
 *
 * @category getters
 */
export const graphFindings = (graph: DocumentGraph): ReadonlyArray<GraphFinding> => {
  const documents = graph.documents.pipe(
    HashMap.toValues,
    A.sort(Order.mapInput(Order.String, (document: Document) => document.path))
  )
  const links = A.flatMap(documents, (document) => A.map(document.links, (link) => ({ document, link })))
  const count = (holds: (target: LinkTarget) => boolean): number =>
    A.length(A.filter(links, ({ link }) => holds(link.target)))
  const types = pipe(
    A.groupBy(
      A.filterMap(
        documents,
        Filter.fromPredicateOption((document) => document.type)
      ),
      (type) => type
    ),
    R.toEntries,
    A.map(([type, named]) =>
      TypeCount.make({ type, documents: A.length(named), declared: S.is(DocumentTypeName)(type) })
    ),
    A.sort(
      Order.combine(
        Order.mapInput(Order.flip(Order.Number), (count: TypeCount) => count.documents),
        Order.mapInput(Order.String, (count: TypeCount) => count.type)
      )
    )
  )
  const unparsed: ReadonlyArray<GraphFinding> = A.filterMap(documents, Filter.fromPredicateOption(unparsedOf))
  const missing: ReadonlyArray<GraphFinding> = A.filterMap(links, ({ document, link }) =>
    LinkTarget.guards.Missing(link.target)
      ? Result.succeed(GraphFinding.cases.Missing.make({ file: document.path, line: link.line, written: link.written }))
      : Result.failVoid
  )
  const counted: GraphFinding = GraphFinding.cases.Counted.make({
    documents: A.length(documents),
    types,
    untyped: A.length(A.filter(documents, (document) => O.isNone(document.type))),
    internal: count(LinkTarget.isAnyOf(["Document", "File"])),
    edges: A.length(A.filter(graph.edges, Edge.guards.Body)),
    missing: A.length(missing),
    external: count(LinkTarget.guards.External),
    unparsed: A.length(unparsed)
  })
  const unread: ReadonlyArray<GraphFinding> = A.map(graph.unread, (document) =>
    GraphFinding.cases.Unread.make({ file: document.path, reason: document.reason })
  )
  return A.prepend(A.flatten([unread, unparsed, missing]), counted)
}

/** The folders of the corpus, as the counts name them. */
const foldersSaid = A.join(
  A.map(CorpusFolder.literals, (folder) => `${folder}/`),
  ", "
)

/** A count with its noun, the noun as one or as many by the count: "1 link", "2 links". */
const counted = (input: { readonly count: number; readonly one: string; readonly many: string }): string =>
  `${input.count} ${input.count === 1 ? input.one : input.many}`

/**
 * The line each finding prints, every one to standard output: the command fails nothing.
 *
 * @category formatting
 */
export const graphSentence: (finding: GraphFinding) => Line = GraphFinding.match({
  Counted: ({ documents, types, untyped, internal, edges, missing, external, unparsed }) =>
    out(
      A.join(
        [
          `docs graph  ${counted({ count: documents, one: "document", many: "documents" })} in ${foldersSaid} read as one corpus`,
          `docs graph  ${counted({ count: A.length(types), one: "type", many: "types" })}, ${A.length(A.filter(types, (count) => count.declared))} of them of the sixteen a schema declares; ${counted({ count: untyped, one: "document names", many: "documents name" })} none`,
          ...A.map(
            types,
            (count) => `    ${count.type}: ${count.documents}${count.declared ? "" : " (no schema declares it)"}`
          ),
          `docs graph  ${counted({ count: internal + missing + external, one: "link", many: "links" })} outside code: ${internal} to a file or folder that is there (${edges} of them to a document), ${missing} to a path where nothing is, ${external} outside the repository`,
          `docs graph  ${counted({ count: unparsed, one: "frontmatter block is", many: "frontmatter blocks are" })} no YAML mapping; ${counted({ count: missing, one: "link names", many: "links name" })} a path where nothing is`
        ],
        "\n"
      )
    ),
  Unparsed: ({ file, line, reason }) => out(`  frontmatter is no YAML mapping  ${file}:${line}  ${reason}`),
  Missing: ({ file, line, written }) => out(`  link to a path where nothing is  ${file}:${line}  ${written}`),
  Unread: ({ file, reason }) => out(`  document could not be read  ${file}  ${reason}`)
})

/**
 * Reads the corpus and reports on it.
 *
 * @category programs
 */
export const docsGraph = Effect.fn("Docs.graph")(function* (): Effect.fn.Return<
  ReadonlyArray<GraphFinding>,
  RepoError,
  Corpus
> {
  const corpus = yield* Corpus
  const graph = yield* corpus.graph
  return graphFindings(graph)
})
