/**
 * Ported from commonmark.js@0.31.2 (https://github.com/commonmark/commonmark.js)
 *
 * **Details**
 *
 * Copyright (c) 2014-2023 John MacFarlane
 * License: BSD-2-Clause
 *
 * Port notes: upstream's `blocks` object and `blockStarts` array are module
 * globals. Here they are per-dialect tables, which is the whole point of the
 * restructuring — a dialect is a registry composition and nothing else, so
 * GFM and a future `obsidian` dialect land as new construct modules with
 * no change to any public API.
 *
 * THE ORDER OF `starts` IS THE ALGORITHM, and it is upstream's order exactly.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { BlockNode, BlockScanner } from "./blockTypes.ts"
import { BlockDialect, BlockType } from "./blockTypes.ts"
import { atxHeadingStart, headingConstruct } from "./blocks/atxHeading.ts"
import { blockquoteConstruct, blockquoteStart } from "./blocks/blockquote.ts"
import { codeConstruct } from "./blocks/code.ts"
import { documentConstruct } from "./blocks/document.ts"
import { fencedCodeStart } from "./blocks/fencedCode.ts"
import { footnoteDefinitionConstruct, footnoteDefinitionStart } from "./blocks/footnoteDefinition.ts"
import { htmlBlockConstruct, htmlBlockStart } from "./blocks/htmlBlock.ts"
import { indentedCodeStart } from "./blocks/indentedCode.ts"
import { definitionConstruct } from "./blocks/linkReferenceDefinition.ts"
import { listConstruct, listItemConstruct, listItemStart } from "./blocks/list.ts"
import { paragraphConstruct } from "./blocks/paragraph.ts"
import { setextHeadingStart } from "./blocks/setextHeading.ts"
import {
  tableCellConstruct,
  tableConstruct,
  tableHeaderStart,
  tableRowConstruct,
  tableRowStart
} from "./blocks/table.ts"
import { taskListItemStart } from "./blocks/taskListItem.ts"
import { thematicBreakConstruct, thematicBreakStart } from "./blocks/thematicBreak.ts"
import { $I } from "./identity.ts"
import { matchesAt } from "./preprocess.ts"

class UnknownBlockDialectError extends S.TaggedError<UnknownBlockDialectError, { readonly brand: unique symbol }>(
  $I.id("UnknownBlockDialectError")
)(
  "UnknownBlockDialectError",
  {
    message: S.String.pipe(
      S.annotateKey({
        description: "The unknown-dialect invariant failure message."
      })
    )
  },
  {
    description: "An unrecognized block registry dialect was requested."
  }
) {}

/**
 * The grammar names shared by the block and inline registries.
 *
 * **Details**
 *
 * The name doubles as the inline pass's dialect key (`InlineDialectName`), so
 * one string selects both registries.
 * **Example** (Validate MarkdownDialect)
 *
 * ```ts
 * import { MarkdownDialectRaw } from "./blockRegistry.ts"
 *
 * MarkdownDialectRaw.is("gfm") // => true
 * MarkdownDialectRaw.is("mdx") // => false
 * ```
 *
 * @see {@link MarkdownDialectRaw.Encoded} for the input alternatives `"commonmark"` and `"gfm"`
 * @category models
 */
// literal-case: CommonMark, GFM, and mdast specification spellings
export const MarkdownDialectRaw = LiteralKit(["commonmark", "gfm"]).pipe(
  $I.annotate("MarkdownDialectRaw", { description: "The grammar names shared by the block and inline registries." })
)

export type MarkdownDialectRaw = typeof MarkdownDialectRaw.Type

export declare namespace MarkdownDialectRaw {
  /**
   * The encoded form accepted by `MarkdownDialectRaw`.
   *
   * @see {@link MarkdownDialectRaw} for the schema that distinguishes the cases `"commonmark"` and `"gfm"`
   * @category models
   */
  export type Encoded = "commonmark" | "gfm"
}

/** A line the CommonMark fast path would hide from a GFM start: `[`, `|` or `:` first. */
const reGfmExtensionStart = /[[|:]/y

const commonmarkConstructs = [
  documentConstruct,
  blockquoteConstruct,
  listConstruct,
  listItemConstruct,
  paragraphConstruct,
  headingConstruct,
  thematicBreakConstruct,
  codeConstruct,
  htmlBlockConstruct,
  definitionConstruct
]

const commonmarkDialect = new BlockDialect(commonmarkConstructs, [
  blockquoteStart,
  atxHeadingStart,
  fencedCodeStart,
  htmlBlockStart,
  setextHeadingStart,
  thematicBreakStart,
  listItemStart,
  indentedCodeStart
])

// GFM's block grammar is CommonMark's plus tables, task-list items and
// footnote definitions.
//
// The extension starts sit LAST, after every CommonMark start, because that is
// where cmark-gfm runs its extensions: `open_new_blocks` tries the core
// constructs first and only reaches `try_opening_block` when none of them
// claimed the line. The ordering is load-bearing rather than cosmetic — it is
// what makes `---` under a paragraph a setext heading instead of a one-column
// table, and `> quoted` under a table a blockquote instead of a row.
//
// The footnote definition is the exception, and deliberately so: it is not an
// extension at all. cmark-gfm keeps footnotes in its core, gated by
// `CMARK_OPT_FOOTNOTES`, and its branch of `open_new_blocks` sits between the
// thematic break and the list marker. It is registered at that same core
// position rather than with the extensions, because a `[^a]: ...` line has to
// beat the list-item start that would otherwise claim what follows.
const gfmDialect = new BlockDialect(
  [...commonmarkConstructs, footnoteDefinitionConstruct, tableConstruct, tableRowConstruct, tableCellConstruct],
  [
    blockquoteStart,
    atxHeadingStart,
    fencedCodeStart,
    htmlBlockStart,
    setextHeadingStart,
    thematicBreakStart,
    footnoteDefinitionStart,
    listItemStart,
    indentedCodeStart,
    taskListItemStart,
    tableHeaderStart,
    tableRowStart
  ],
  // commonmark.js's `reMaybeSpecial` fast path knows nothing of tables, task
  // lists or footnotes: a delimiter row can begin with `|` or `:`, a table
  // row can begin with any character at all, and both a task-list checkbox
  // and a footnote definition begin with `[`. cmark-gfm has no such filter,
  // so this restores the lines it would hide — and only those.
  dual(
    2,
    (scanner: BlockScanner, container: BlockNode): boolean =>
      BlockType.is.table(container.type) || matchesAt(reGfmExtensionStart, scanner.currentLine, scanner.nextNonspace)
  )
)

const dialects = HashMap.fromIterable<MarkdownDialectRaw, BlockDialect>([
  ["commonmark", commonmarkDialect],
  ["gfm", gfmDialect]
])

/**
 * The block tables for `dialect`.
 *
 * **Gotchas**
 *
 * An unknown dialect cannot arrive through the schema-typed public surface,
 * so it is programmer error and dies as a defect.
 * **Example** (Inspect the CommonMark start order)
 *
 * ```ts
 * import { blockDialect } from "./blockRegistry.ts"
 *
 * void (blockDialect("commonmark").starts.length)
 * ```
 *
 * @category getters
 */
export const blockDialect = (dialect: MarkdownDialectRaw): BlockDialect =>
  dialects.pipe(
    HashMap.get(dialect),
    O.getOrThrowWith(() => UnknownBlockDialectError.make({ message: `unknown markdown dialect: ${String(dialect)}` }))
  )
