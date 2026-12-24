/**
 * The fluent GitHub-flavored Markdown writer for PR comments, check-run
 * summaries and job summaries. Subpath-only: this module is the package's
 * only importer of `@beep/markdown`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, flow } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as Str from "effect/String"

import { Markdown } from "@beep/markdown/Markdown"
import {
  Code,
  Html,
  InlineCode,
  Link,
  List,
  ListItem,
  Paragraph,
  Root,
  Table,
  TableCell,
  TableRow
} from "@beep/markdown/MarkdownNode"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { defect } from "@beep/utils/Defect"

import { admission } from "./internal/admission.ts"
import { $I } from "./internal/identity.ts"

/**
 * A heading level GitHub renders, 1 through 6.
 *
 * **Example** (Validate GitHubHeadingDepth input)
 *
 * ```ts
 * import { GitHubHeadingDepth } from "@beep/github-reporting/GitHubMarkdown"
 *
 * GitHubHeadingDepth.is(2) // => true
 * ```
 *
 * @see {@link GitHubHeadingDepth.Encoded} for heading levels 1 through 6
 * @category models
 */
export const GitHubHeadingDepth = LiteralKit([1, 2, 3, 4, 5, 6]).pipe(
  $I.annotate("GitHubHeadingDepth", { description: "A heading level GitHub renders, 1 through 6." })
)

export type GitHubHeadingDepth = typeof GitHubHeadingDepth.Type

export declare namespace GitHubHeadingDepth {
  /**
   * `GitHubHeadingDepth` as it is encoded.
   *
   * @see {@link GitHubHeadingDepth} for the schema that checks heading levels 1 through 6
   * @category models
   */
  export type Encoded = 1 | 2 | 3 | 4 | 5 | 6
}

/**
 * Options for rendering a GitHub Markdown list.
 *
 * **Example** (Validate GitHubListOptions input)
 *
 * ```ts
 * import { GitHubListOptions } from "@beep/github-reporting/GitHubMarkdown"
 *
 * GitHubListOptions.is({ ordered: true }) // => true
 * ```
 *
 * @see {@link GitHubListOptions.Encoded} for the `ordered` field
 * @category models
 */
export class GitHubListOptions extends S.Opaque<GitHubListOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    /**
     * Render `1.`-numbered items instead of bullets.
     */
    ordered: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Render numbered items instead of bullets." }))
  }).pipe($I.annotate("GitHubListOptions", { description: "Options for rendering a GitHub Markdown list." }))
) {
  /**
   * Guards whether an unknown value is a {@link GitHubListOptions}.
   *
   * @category predicates
   */
  static readonly is = S.is(GitHubListOptions)

  /**
   * Decodes a {@link GitHubListOptions} synchronously as a `Result`.
   *
   * @category converting
   */
  static readonly decodeResult = S.decodeResult(GitHubListOptions)

  /**
   * Encodes a {@link GitHubListOptions} synchronously as a `Result`.
   *
   * @category converting
   */
  static readonly encodeResult = S.encodeResult(GitHubListOptions)
}

export declare namespace GitHubListOptions {
  /**
   * The plain options shape {@link GitHubMarkdown.list} accepts, so a caller can pass an object literal.
   *
   * @see {@link GitHubListOptions} for the schema that checks the `ordered` field
   * @category models
   */
  export interface Encoded {
    readonly ordered?: boolean
  }
}

/**
 * The row-schema constraint {@link GitHubMarkdown.tableFor} accepts: a
 * schema exposing a struct field map — `S.Struct` and `S.Class`
 * both qualify.
 *
 * @category models
 */
export type GitHubRowSchema = S.Constraint & { readonly fields: S.Struct.Fields }

/**
 * The field keys of a row schema whose column REQUIRES an explicit
 * `format`: fields whose encoded side is not a string (their codec has no
 * string projection to borrow), and fields whose encoding needs services
 * (a sync cell render cannot provide them).
 *
 * @category models
 */
export type GitHubSchemaTableFormatRequiredKeys<Fields extends S.Struct.Fields> = {
  readonly [K in keyof Fields]: [Fields[K]["Encoded"]] extends [string | undefined]
    ? [Fields[K]["EncodingServices"]] extends [never]
      ? never
      : K
    : K
}[keyof Fields]

/**
 * Per-column configuration for {@link GitHubMarkdown.tableFor}.
 *
 * @category models
 */
export interface GitHubSchemaTableColumn<Value> {
  /**
   * Render a cell from the decoded field value instead of encoding it
   * through the field's codec. Required — by type — for a field whose
   * encoded side is not a string.
   */
  readonly format?: ((value: Value) => string) | undefined
  /**
   * The column header, overriding the field schema's `title` annotation
   * and the field-name fallback. Pre-rendered markdown, like every cell.
   */
  readonly header?: string | undefined
}

/**
 * {@link GitHubSchemaTableColumn} with the `format` obligation discharged —
 * the entry shape a non-string-encoded field demands.
 *
 * @category models
 */
export interface GitHubSchemaTableFormattedColumn<Value> extends GitHubSchemaTableColumn<Value> {
  readonly format: (value: Value) => string
}

/**
 * The per-field column map for {@link GitHubMarkdown.tableFor}: entries are
 * optional except where the field's encoded side is not a string, where the
 * entry — and its `format` — are required.
 *
 * @category models
 */
export type GitHubSchemaTableColumns<Fields extends S.Struct.Fields> = {
  readonly [K in GitHubSchemaTableFormatRequiredKeys<Fields>]: GitHubSchemaTableFormattedColumn<
    Exclude<Fields[K]["Type"], undefined>
  >
} & {
  readonly [K in Exclude<keyof Fields, GitHubSchemaTableFormatRequiredKeys<Fields>>]?: GitHubSchemaTableColumn<
    Exclude<Fields[K]["Type"], undefined>
  >
}

/**
 * Options for {@link GitHubMarkdown.tableFor}. The whole bag is optional
 * exactly when every field's encoded side is a string; one field without a
 * string projection makes `columns` — and the entry carrying its `format` —
 * required.
 *
 * @category models
 */
export type GitHubSchemaTableOptions<Fields extends S.Struct.Fields> = [
  GitHubSchemaTableFormatRequiredKeys<Fields>
] extends [never]
  ? { readonly columns?: GitHubSchemaTableColumns<Fields> | undefined }
  : { readonly columns: GitHubSchemaTableColumns<Fields> }

/**
 * A renderer minted by {@link GitHubMarkdown.tableFor}: columns are fixed by
 * the schema, rows are supplied at each render.
 *
 * @category models
 */
export interface GitHubSchemaTable<Row> {
  /**
   * Render the current rows as a GFM table. Pure and repeatable — identical
   * rows produce identical output, so re-rendering from changed state is
   * just calling it again.
   *
   * **Example** (Render rows repeatedly)
   *
   * ```ts
   * import * as S from "effect/Schema"
   *
   * import { GitHubMarkdown } from "@beep/github-reporting/GitHubMarkdown"
   *
   * const rows = GitHubMarkdown.tableFor(S.Struct({ name: S.String }))
   * rows.render([{ name: "build" }]) === rows.render([{ name: "build" }]) // => true
   * ```
   */
  render(rows: ReadonlyArray<Row>): string
}

/** The runtime view of a column after the type-level obligations are erased. */
interface ColumnRuntime {
  readonly cell: (value: unknown) => string
  readonly header: string
  readonly key: string
}

interface BracketScan {
  readonly openings: ReadonlyArray<number>
  readonly unmatchedClosings: ReadonlyArray<number>
}

const LINK_LABEL_TOKENS = /\\[\s\S]|(?<!`)(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)|[[\]]/g
const STRIP_TRAILING_WHITESPACE = Str.replace(/\s+$/u, "")
const INLINE_BREAKS = Str.replace(/\r\n|\r|\n/g, "<br>")

const passthrough = (value: string): Html => admission.admit({ schema: Html, input: { value } })

const stepBracketScan: {
  (token: RegExpMatchArray): (state: BracketScan) => BracketScan
  (state: BracketScan, token: RegExpMatchArray): BracketScan
} = dual(2, (state: BracketScan, token: RegExpMatchArray): BracketScan => {
  if (P.isUndefined(token.index)) {
    return state
  }
  const index = token.index
  if (token[0] === "[") {
    return { openings: A.append(state.openings, index), unmatchedClosings: state.unmatchedClosings }
  }
  if (token[0] !== "]") {
    return state
  }
  return A.matchRight(state.openings, {
    onEmpty: () => ({
      openings: state.openings,
      unmatchedClosings: A.append(state.unmatchedClosings, index)
    }),
    onNonEmpty: (init) => ({ openings: init, unmatchedClosings: state.unmatchedClosings })
  })
})

const escapeLinkLabel = (text: string): string => {
  const { openings, unmatchedClosings } = A.reduce(
    A.fromIterable(Str.matchAll(LINK_LABEL_TOKENS)(text)),
    { openings: A.empty<number>(), unmatchedClosings: A.empty<number>() },
    stepBracketScan
  )
  const openingSet = HashSet.fromIterable(openings)
  const closingSet = HashSet.fromIterable(unmatchedClosings)
  const escaped = A.join(
    A.map(Str.split("")(text), (char, index) =>
      HashSet.has(openingSet, index) ? "\\[" : HashSet.has(closingSet, index) ? "\\]" : char
    ),
    ""
  )
  return Str.replace(/(?<!\\)(?:\\\\)*\\$/u, "$&\\")(escaped)
}

/**
 * Serialize a tree the writer built itself.
 *
 * **Details**
 *
 * `Markdown.stringifyResult` is total over every tree this module can
 * construct — its only failure is the hardening nesting-depth guard (cap
 * 256) — so the impossible arm is a defect, **not** a silent fallback to
 * unescaped string joining. Every fragment handed to a member becomes a leaf,
 * never a parsed subtree, so tree depth is bounded by the construct rather
 * than the input.
 */
const render = (root: Root): string =>
  Result.match(Markdown.stringifyResult(root), {
    onFailure: defect,
    onSuccess: STRIP_TRAILING_WHITESPACE
  })

const block = (node: Root["children"][number]): string =>
  render(admission.admit({ schema: Root, input: { children: [node] } }))

const resolveHeader: {
  (key: string, field: S.Constraint): (column: O.Option<unknown>) => string
  (column: O.Option<unknown>, key: string, field: S.Constraint): string
} = dual(3, (column: O.Option<unknown>, key: string, field: S.Constraint): string => {
  if (O.isSome(column) && P.hasProperty(column.value, "header") && P.isString(column.value.header)) {
    return column.value.header
  }
  const title = SchemaAST.resolveTitle(field.ast)
  return P.isString(title) ? title : key
})

const buildColumn: {
  (key: string, field: S.Constraint): (overrides: O.Option<unknown>) => ColumnRuntime
  (overrides: O.Option<unknown>, key: string, field: S.Constraint): ColumnRuntime
} = dual(3, (overrides: O.Option<unknown>, key: string, field: S.Constraint): ColumnRuntime => {
  const column = O.flatMap(overrides, (map) => (P.hasProperty(map, key) ? O.some(map[key]) : O.none()))
  const format = O.flatMap(column, (entry) =>
    P.hasProperty(entry, "format") && P.isFunction(entry.format) ? O.some(entry.format) : O.none()
  )
  const encodeUnknown = S.encodeUnknownResult(S.make<S.Codec<unknown, unknown>>(field.ast))
  const decodeString = S.decodeUnknownResult(S.String)
  const project = (value: unknown): string => {
    const rendered: unknown = O.match(format, {
      onNone: () =>
        Result.match(encodeUnknown(value), {
          onFailure: defect,
          onSuccess: (encoded) => (P.isUndefined(encoded) ? "" : encoded)
        }),
      onSome: (formatter) => formatter(value)
    })
    return Result.match(decodeString(rendered), {
      onFailure: defect,
      onSuccess: (text) => text
    })
  }
  return {
    key,
    header: resolveHeader(column, key, field),
    cell: (value: unknown): string => (P.isUndefined(value) ? "" : project(value))
  }
})

/**
 * The fluent markdown writer for GitHub surfaces — PR comments, check-run
 * summaries, job summaries.
 *
 * **Details**
 *
 * Every member takes **pre-rendered markdown** (links, emphasis, emoji — the
 * caller's fragments pass through verbatim) and returns a `string`, so
 * compositions read as plain string assembly. What the writer owns is the
 * *structure*: wherever a fragment could break the construct around it, the
 * output goes through `@beep/markdown`'s `S.Opaque` node schemas and serializer
 * rather than string joining. A table cell carrying `>=1 || <2` renders with
 * its pipes escaped instead of shifting every column after it; a code block
 * whose content contains a fence gets a longer fence; inline code containing
 * a backtick gets a wider delimiter; a URL containing spaces or parentheses
 * is angle-bracketed.
 *
 * This module is the package's **only** importer of `@beep/markdown`, so
 * an action that never renders markdown never links the engine.
 *
 * **Renders cannot fail, so do not `Effect.try`-wrap them.** The serializer's
 * single failure mode is a nesting-depth guard, and no input can reach it: a
 * fragment handed to a member becomes a leaf — a passthrough node or a node's
 * `value` string — never a parsed subtree, so a composition nests strings
 * rather than nodes and the tree's depth is fixed by the construct, not by
 * what it is handed.
 *
 * Two exceptions, both in {@link GitHubMarkdown.tableFor} and neither in the
 * serializer. Cells encode through the row schema, so a value smuggled past
 * the types throws its `SchemaError`; and a column's own `format` function is
 * called directly, so its totality is the caller's to guarantee. Well-typed
 * rows through the default codec are total.
 *
 * **Example** (Compose a release validation report)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as Str from "effect/String"
 *
 * import { GitHubMarkdown } from "@beep/github-reporting/GitHubMarkdown"
 *
 * const body = A.join(
 *   [
 *     GitHubMarkdown.heading("Release Validation"),
 *     GitHubMarkdown.table(["Check", "Outcome"], [["build", "passed"]]),
 *     GitHubMarkdown.details("Logs", GitHubMarkdown.codeBlock("build passed", { language: "text" }))
 *   ],
 *   "\n\n"
 * )
 * Str.includes("Release Validation")(body) // => true
 * ```
 *
 * @category formatting
 */
export abstract class GitHubMarkdown {
  /**
   * A GFM table.
   *
   * **Details**
   *
   * Cells are pre-rendered markdown; the serializer escapes the pipes GFM
   * would otherwise read as column breaks. Rows shorter than the header are
   * padded with empty cells rather than shifting.
   *
   * @category formatting
   */
  static readonly table: {
    /**
     * Data-first: pass headers and rows together.
     *
     * **Example** (Escape pipes in table cells)
     *
     * ```ts
     * import * as Str from "effect/String"
     *
     * import { GitHubMarkdown } from "@beep/github-reporting/GitHubMarkdown"
     *
     * const table = GitHubMarkdown.table(["Range"], [[">=1 || <2"]])
     * Str.includes("\\|")(table) // => true
     * ```
     */
    (headers: ReadonlyArray<string>, rows: ReadonlyArray<ReadonlyArray<string>>): string
    /**
     * Data-last: supply the rows first for use in a pipe.
     *
     * **Example** (Pipe headers into a table)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import { GitHubMarkdown } from "@beep/github-reporting/GitHubMarkdown"
     *
     * pipe(["Check"], GitHubMarkdown.table([["build"]])) // => "| Check |\n| --- |\n| build |"
     * ```
     */
    (rows: ReadonlyArray<ReadonlyArray<string>>): (headers: ReadonlyArray<string>) => string
  } = dual(2, (headers: ReadonlyArray<string>, rows: ReadonlyArray<ReadonlyArray<string>>): string => {
    const cells = (values: ReadonlyArray<string>): TableRow =>
      admission.admit({
        schema: TableRow,
        input: {
          children: A.map(headers, (_, index) =>
            admission.admit({
              schema: TableCell,
              input: {
                children: [
                  O.match(A.get(values, index), {
                    onNone: () => passthrough(""),
                    onSome: flow(INLINE_BREAKS, passthrough)
                  })
                ]
              }
            })
          )
        }
      })
    return block(admission.admit({ schema: Table, input: { children: [cells(headers), ...A.map(rows, cells)] } }))
  })

  /**
   * A GFM table whose columns are defined ONCE by a row schema.
   *
   * **Details**
   *
   * The schema is the single authority for the table's shape: column order
   * is field declaration order, each header is the field's `title`
   * annotation (fall back: the property name, overridable per column), and
   * each cell is the field value's **encoded** string form — a branded or
   * typed field projects through its own codec, so the vocabulary lives
   * with the schema instead of being respelled at every call site, and a
   * row cannot transpose columns because it is a typed object, not a
   * positional array.
   *
   * A field whose encoded side is not a string has no string projection to
   * borrow; the type of `options` makes its column's `format` — and
   * therefore `columns` and `options` themselves — required. An absent or
   * `undefined` optional field renders as an empty cell without consulting
   * codec or formatter.
   *
   * The renderer is a pure value: `render` maps current rows through
   * {@link GitHubMarkdown.table}, so escaping is inherited and identical
   * rows produce identical output. Only string-keyed fields become columns;
   * symbol keys are not enumerable table columns.
   *
   * @category formatting
   */
  static readonly tableFor: {
    /**
     * Data-first: pass the row schema and optional column overrides.
     *
     * **Example** (Render check rows using schema-defined columns)
     *
     * ```ts
     * import * as S from "effect/Schema"
     * import * as Str from "effect/String"
     *
     * import { GitHubMarkdown } from "@beep/github-reporting/GitHubMarkdown"
     *
     * const checks = GitHubMarkdown.tableFor(
     *   S.Struct({
     *     name: S.String.annotate({ title: "Check" }),
     *     outcome: S.Literals(["Passed", "Failed"])
     *   }),
     *   { columns: { name: { header: "Step" } } }
     * )
     * Str.includes("build")(checks.render([{ name: "build", outcome: "Passed" }])) // => true
     * ```
     */
    <RowSchema extends GitHubRowSchema>(
      schema: RowSchema,
      ...options: [GitHubSchemaTableFormatRequiredKeys<RowSchema["fields"]>] extends [never]
        ? readonly [options?: GitHubSchemaTableOptions<RowSchema["fields"]>]
        : readonly [options: GitHubSchemaTableOptions<RowSchema["fields"]>]
    ): GitHubSchemaTable<RowSchema["Type"]>
    /**
     * Data-last: supply column overrides first for use in a pipe.
     *
     * **Example** (Pipe a row schema into tableFor)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as S from "effect/Schema"
     * import * as Str from "effect/String"
     *
     * import { GitHubMarkdown } from "@beep/github-reporting/GitHubMarkdown"
     *
     * const Row = S.Struct({
     *   name: S.String.annotate({ title: "Check" }),
     *   outcome: S.Literals(["Passed", "Failed"])
     * })
     * const checks = pipe(Row, GitHubMarkdown.tableFor({ columns: { name: { header: "Step" } } }))
     * Str.includes("Step")(checks.render([{ name: "build", outcome: "Passed" }])) // => true
     * ```
     */
    <RowSchema extends GitHubRowSchema>(options: {
      readonly columns: GitHubSchemaTableColumns<RowSchema["fields"]>
    }): (schema: RowSchema) => GitHubSchemaTable<RowSchema["Type"]>
  } = dual(
    (args) => S.isSchema(args[0]),
    <RowSchema extends GitHubRowSchema>(
      schema: RowSchema,
      options?: GitHubSchemaTableOptions<RowSchema["fields"]>
    ): GitHubSchemaTable<RowSchema["Type"]> => {
      const overrides: O.Option<unknown> = O.flatMap(O.fromUndefinedOr(options), (defined) =>
        O.fromUndefinedOr(defined.columns)
      )
      const columns: ReadonlyArray<ColumnRuntime> = A.map(R.toEntries(schema.fields), ([key, field]) =>
        buildColumn(overrides, key, field)
      )
      const headers = A.map(columns, (column) => column.header)
      return {
        render: (rows: ReadonlyArray<RowSchema["Type"]>): string =>
          GitHubMarkdown.table(
            headers,
            A.map(rows, (row) =>
              A.map(columns, (column) => column.cell(P.hasProperty(row, column.key) ? row[column.key] : undefined))
            )
          )
      }
    }
  )

  /**
   * An ATX heading; the level defaults to `2`.
   *
   * @category formatting
   */
  static readonly heading: {
    /**
     * Data-first: pass the heading text and an optional level.
     *
     * **Example** (Render the default heading level)
     *
     * ```ts
     * import { GitHubMarkdown } from "@beep/github-reporting/GitHubMarkdown"
     *
     * GitHubMarkdown.heading("Checks", 2) // => "## Checks"
     * ```
     */
    (text: string, level?: GitHubHeadingDepth): string
    /**
     * Data-last: fix the heading level first for use in a pipe.
     *
     * **Example** (Pipe text into a level-3 heading)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import { GitHubMarkdown } from "@beep/github-reporting/GitHubMarkdown"
     *
     * pipe("Details", GitHubMarkdown.heading(3)) // => "### Details"
     * ```
     */
    (level?: GitHubHeadingDepth): (text: string) => string
  } = dual(
    (args) => P.isString(args[0]),
    (text: string, level?: GitHubHeadingDepth): string => {
      const depth = P.isUndefined(level) ? 2 : level
      return `${Str.repeat(depth)("#")} ${INLINE_BREAKS(text)}`
    }
  )

  /**
   * A link. URLs the destination cannot carry raw are angle-bracketed.
   *
   * @category formatting
   */
  static readonly link: {
    /**
     * Data-first: pass the link text and destination URL together.
     *
     * **Example** (Render a repository link)
     *
     * ```ts
     * import { GitHubMarkdown } from "@beep/github-reporting/GitHubMarkdown"
     *
     * GitHubMarkdown.link("Repo", "https://github.com/acme/repo") // => "[Repo](https://github.com/acme/repo)"
     * ```
     */
    (text: string, url: string): string
    /**
     * Data-last: supply the destination URL first for use in a pipe.
     *
     * **Example** (Pipe link text to a URL)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import { GitHubMarkdown } from "@beep/github-reporting/GitHubMarkdown"
     *
     * pipe("Repo", GitHubMarkdown.link("https://github.com/acme/repo")) // => "[Repo](https://github.com/acme/repo)"
     * ```
     */
    (url: string): (text: string) => string
  } = dual(2, (text: string, url: string): string =>
    block(
      admission.admit({
        schema: Paragraph,
        input: {
          children: [admission.admit({ schema: Link, input: { url, children: [passthrough(escapeLinkLabel(text))] } })]
        }
      })
    )
  )

  /**
   * Inline code. Content containing backticks widens the delimiter.
   *
   * **Example** (Render inline command text)
   *
   * ```ts
   * import { GitHubMarkdown } from "@beep/github-reporting/GitHubMarkdown"
   *
   * GitHubMarkdown.code("bun test") // => "`bun test`"
   * ```
   *
   * @category formatting
   */
  static code(text: string): string {
    return block(
      admission.admit({
        schema: Paragraph,
        input: { children: [admission.admit({ schema: InlineCode, input: { value: text } })] }
      })
    )
  }

  /**
   * A fenced code block. Content containing a fence lengthens the fence.
   *
   * @category formatting
   */
  static readonly codeBlock: {
    /**
     * Data-first: pass the code block content and optional language options.
     *
     * **Example** (Fence a text log)
     *
     * ```ts
     * import * as Str from "effect/String"
     *
     * import { GitHubMarkdown } from "@beep/github-reporting/GitHubMarkdown"
     *
     * Str.includes("build passed")(GitHubMarkdown.codeBlock("build passed", { language: "text" })) // => true
     * ```
     */
    (content: string, options?: { readonly language?: string | undefined }): string
    /**
     * Data-last: configure the code block options first for use in a pipe.
     *
     * **Example** (Pipe a log into a fenced code block)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as Str from "effect/String"
     *
     * import { GitHubMarkdown } from "@beep/github-reporting/GitHubMarkdown"
     *
     * Str.includes("build passed")(pipe("build passed", GitHubMarkdown.codeBlock({ language: "text" }))) // => true
     * ```
     */
    (options: { readonly language?: string | undefined }): (content: string) => string
  } = dual(
    (args) => P.isString(args[0]),
    (content: string, options?: { readonly language?: string | undefined }): string => {
      const language = options?.language
      return block(
        admission.admit({
          schema: Code,
          input:
            P.isString(language) && Str.isNonEmpty(language)
              ? { value: content, fenceChar: "`", lang: language }
              : { value: content, fenceChar: "`" }
        })
      )
    }
  )

  /**
   * A list of pre-rendered markdown items.
   *
   * **Details**
   *
   * A multi-line item is indented onto continuation lines, so it stays part
   * of its bullet instead of terminating the list.
   *
   * @category formatting
   */
  static readonly list: {
    /**
     * Data-first: pass the list items and optional rendering options.
     *
     * **Example** (Render numbered checks)
     *
     * ```ts
     * import * as Str from "effect/String"
     *
     * import { GitHubMarkdown } from "@beep/github-reporting/GitHubMarkdown"
     *
     * Str.startsWith("1.")(GitHubMarkdown.list(["build", "test"], { ordered: true })) // => true
     * ```
     */
    (items: ReadonlyArray<string>, options?: GitHubListOptions.Encoded): string
    /**
     * Data-last: configure list options first for use in a pipe.
     *
     * **Example** (Pipe items into an ordered list)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import { GitHubMarkdown } from "@beep/github-reporting/GitHubMarkdown"
     *
     * pipe(["build", "test"], GitHubMarkdown.list({ ordered: true })) // => "1. build\n2. test"
     * ```
     */
    (options?: GitHubListOptions.Encoded): (items: ReadonlyArray<string>) => string
  } = dual(
    (args) => A.isArray(args[0]),
    (items: ReadonlyArray<string>, options?: GitHubListOptions.Encoded): string => {
      const ordered = options?.ordered === true
      const children = A.map(items, (item) =>
        admission.admit({ schema: ListItem, input: { children: [passthrough(Str.replace(/\r\n|\r/g, "\n")(item))] } })
      )
      return block(
        admission.admit({
          schema: List,
          input: ordered ? { ordered: true, start: 1, children } : { ordered: false, children }
        })
      )
    }
  )

  /**
   * A collapsible `<details>` block.
   *
   * **Gotchas**
   *
   * mdast has no details node, so this is the one construct the writer emits
   * as raw HTML. The blank lines around `body` are what make GitHub render
   * the markdown inside it; `summary` is HTML context — markdown is **not**
   * rendered there, so bold a summary with `<strong>`, not `**`.
   *
   * @category formatting
   */
  static readonly details: {
    /**
     * Data-first: pass the summary line and markdown body together.
     *
     * **Example** (Wrap logs in a collapsible block)
     *
     * ```ts
     * import * as Str from "effect/String"
     *
     * import { GitHubMarkdown } from "@beep/github-reporting/GitHubMarkdown"
     *
     * Str.startsWith("<details>")(GitHubMarkdown.details("Logs", GitHubMarkdown.code("build passed"))) // => true
     * ```
     */
    (summary: string, body: string): string
    /**
     * Data-last: supply the body first for use in a pipe.
     *
     * **Example** (Pipe a summary onto a body)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as Str from "effect/String"
     *
     * import { GitHubMarkdown } from "@beep/github-reporting/GitHubMarkdown"
     *
     * Str.startsWith("<details>")(pipe("Logs", GitHubMarkdown.details("ok"))) // => true
     * ```
     */
    (body: string): (summary: string) => string
  } = dual(
    2,
    (summary: string, body: string): string => `<details>\n<summary>${summary}</summary>\n\n${body}\n\n</details>`
  )

  /**
   * Pre-rendered markdown, passed through by name.
   *
   * **Details**
   *
   * The identity function, deliberately: every writer member already treats
   * its fragments as markdown, so `raw` adds no behavior — it adds the
   * *statement* that a value is already rendered. Use it where a fragment
   * from elsewhere enters a composition and a reader would otherwise wonder
   * whether it still needs escaping. Prefer it to `Html.make`, which passes
   * markdown through correctly but announces the wrong intent.
   *
   * **Example** (Mark an existing markdown fragment)
   *
   * ```ts
   * import { GitHubMarkdown } from "@beep/github-reporting/GitHubMarkdown"
   *
   * GitHubMarkdown.raw("**passed**") // => "**passed**"
   * ```
   *
   * @category formatting
   */
  static raw(markdown: string): string {
    return markdown
  }
}
