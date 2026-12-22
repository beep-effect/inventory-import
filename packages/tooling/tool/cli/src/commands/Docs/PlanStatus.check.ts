/**
 * Checks the Status column in each goal plan. Each cell must contain `todo`, `doing`, `done` or `dropped`,
 * optionally followed by one link.
 *
 * **Details**
 *
 * A status cell is the line of a plan two lanes most often both change. One word merges cleanly or conflicts on one
 * word; a sentence in the cell conflicts on every edit of it. What a step needs said beyond its word is a file of the
 * goal's `history/` folder, which a lane adds and no other lane edits.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { MarkdownTableRow } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { tableLines } from "./Markdown.rules.ts"

const words = ["todo", "doing", "done", "dropped"] as const

/**
 * Not started, under way, finished, or given up or moved elsewhere
 *
 * **Details**
 *
 * Where a step of a plan stands.
 *
 * @see {@link PlanStatus.Encoded} for the input alternatives including `"todo"` and `"doing"`
 * @category models
 */
// literal-case: the status words people write in a plan's table
export const PlanStatus = LiteralKit(words).pipe(
  $I.annotate("PlanStatus", { description: "Not started, under way, finished, or given up or moved elsewhere" })
)

export type PlanStatus = typeof PlanStatus.Type

export declare namespace PlanStatus {
  /**
   * `PlanStatus` encodes as `"todo"`, `"doing"`, `"done"`, or `"dropped"`.
   *
   * @see {@link PlanStatus} for the schema that distinguishes the cases including `"todo"` and `"doing"`
   * @category models
   */
  export type Encoded = "todo" | "doing" | "done" | "dropped"
}

/**
 * A status cell that is more than its word, or that every cell holds
 *
 * **Details**
 *
 * What `docs check` finds in the plans: a status cell that is more than its word, or that every cell holds.
 *
 * @see {@link PlanStatusFinding.Encoded} for the input alternatives `NotOneWord.Encoded` and `Held.Encoded`
 * @see {@link PlanStatus} for the rule the status must satisfy
 * @category models
 */
export const PlanStatusFinding = S.TaggedUnion({
  NotOneWord: {
    file: S.String.pipe(S.annotateKey({ description: "The plan, from the repository's root" })),
    line: S.Int.pipe(S.annotateKey({ description: "The line of the row, counted from 1" })),
    cell: S.String.pipe(S.annotateKey({ description: "What the status cell holds; empty when it holds nothing" }))
  },
  Held: {
    plans: S.Int.pipe(S.annotateKey({ description: "How many plans there are" })),
    rows: S.Int.pipe(S.annotateKey({ description: "How many rows of them have a status cell" }))
  }
}).pipe(
  $I.annotate("PlanStatusFinding", {
    description: "A status cell that is more than its word, or that every cell holds"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    planStatusSentence: schema.match({
      NotOneWord: ({ file, line, cell }) =>
        err(
          `docs:check FAIL  ${file}:${line} has ${Str.isEmpty(cell) ? "an empty status" : `the status '${cell}'`}. A status cell is one of ${A.join(words, ", ")},\n` +
            "    and may be followed by one link. What the step needs said beyond its word goes in a file of the goal's\n" +
            "    history/ folder, named <date>-<lane>.md, which the cell may link to (goals/README.md)."
        ),
      Held: ({ plans, rows }) =>
        out(`docs:check OK  the ${rows} status cells of ${plans} plans are each one word of ${A.join(words, ", ")}`)
    })
  }))
)

export type PlanStatusFinding = typeof PlanStatusFinding.Type
export declare namespace PlanStatusFinding {
  /**
   * Narrows `PlanStatusFinding` to records whose `_tag` is `"NotOneWord"`.
   *
   * @category models
   */
  export type NotOneWord = Extract<PlanStatusFinding, { readonly _tag: "NotOneWord" }>
  /**
   * The wire representation of the `NotOneWord` case of `PlanStatusFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotOneWord {
    /**
     * The `NotOneWord` case of `PlanStatusFinding` in its serialized form, with `file`, `line`, `cell`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotOneWord"
      readonly file: string
      readonly line: number
      readonly cell: string
    }
  }
  /**
   * Narrows `PlanStatusFinding` to records whose `_tag` is `"Held"`.
   *
   * @category models
   */
  export type Held = Extract<PlanStatusFinding, { readonly _tag: "Held" }>
  /**
   * The wire representation of the `Held` case of `PlanStatusFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Held {
    /**
     * The `Held` case of `PlanStatusFinding` in its serialized form, with `plans`, `rows`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Held"
      readonly plans: number
      readonly rows: number
    }
  }
  /**
   * The encoded form accepted by the `PlanStatusFinding` schema.
   *
   * @see {@link PlanStatusFinding} for the schema that distinguishes the cases `NotOneWord.Encoded` and `Held.Encoded`
   * @category models
   */
  export type Encoded = NotOneWord.Encoded | Held.Encoded
}

/** The cells of a table's row (`MarkdownTableRow`); nothing when the line is not a row. */

/**
 * The line under a table's heading: `| --- | :-: |`.
 *
 * @category predicates
 */
export const isRule = S.is(S.String.check(S.isPattern(/^\s*\|(\s*:?-+:?\s*\|)+\s*$/)))

/**
 * The heading of the status column, in any letter case.
 *
 * @category predicates
 */
export const isStatusHeading = S.is(S.String.check(S.isPattern(/^status$/i)))

/** A status cell's shape: one word, alone or followed by one link, read as its word. */
const StatusCell = S.String.check(S.isPattern(/^\S+(?: \[[^\]]+\]\([^)\s]+\))?$/)).pipe(
  S.decodeTo(
    S.String,
    SchemaTransformation.transform({
      decode: (cell: string) => A.headNonEmpty(Str.split(" ")(cell)),
      encode: (status: string) => status
    })
  ),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/**
 * A status cell holds when it is one of the four words, alone or followed by one link.
 *
 * @category predicates
 */
export const holds = (cell: string): boolean => O.exists(StatusCell.decodeOption(cell), PlanStatus.is)

/**
 * Every status cell of a plan's text with the line of its row: the cells under a heading named `Status`, whatever the
 * heading's letter case, in every table that has one. A row with fewer cells than its heading has an empty one.
 *
 * @category getters
 */
export const statusCells = (text: string): ReadonlyArray<{ readonly line: number; readonly cell: string }> =>
  A.flatMap(A.fromIterable(planTables({ text, first: 1 })), (table) =>
    O.match(table.status, {
      onNone: () => [],
      onSome: (column) => A.map(table.rows, (row) => ({ line: row.line, cell: row.cells[column] ?? "" }))
    })
  )

/**
 * The tables outside fenced examples, with their physical line numbers.
 *
 * @category getters
 */
export function* planTables({ text, first }: { readonly text: string; readonly first: number }) {
  const lines = tableLines(text)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? ""
    if (!isRule(lines[i + 1] ?? "")) continue
    const heading = MarkdownTableRow.decodeOption(line)
    if (O.isNone(heading)) continue
    const start = i + first
    const rows = A.unfold(i + 2, (index) =>
      index < lines.length
        ? O.map(MarkdownTableRow.decodeOption(lines[index] ?? ""), (cells) => [
            { line: index + first, cells },
            index + 1
          ])
        : O.none()
    )
    i += 1 + rows.length
    yield { line: start, heading: heading.value, status: A.findFirstIndex(heading.value, isStatusHeading), rows }
  }
}

/**
 * Every plan's status cells against the four words.
 *
 * @category programs
 */
export const planStatus = Effect.fn("PlanStatus.check")(function* (): Effect.fn.Return<
  ReadonlyArray<PlanStatusFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const under = yield* repo.files(repo.join(repo.root, "goals"))
  const plans = A.sort(
    A.filter(
      A.map(under, (file) => repo.relative(file, repo.root)),
      (file) => /^goals\/[^/]+\/PLAN\.md$/.test(file)
    ),
    Order.String
  )
  const read = yield* Effect.forEach(
    plans,
    (file) =>
      Effect.map(repo.text(repo.join(repo.root, file)), (text) =>
        A.map(statusCells(text), ({ line, cell }) => ({ file, line, cell }))
      ),
    { concurrency: 1 }
  )
  const cells = A.flatten(read)
  const refused = A.filter(cells, ({ cell }) => !holds(cell))
  return A.isReadonlyArrayNonEmpty(refused)
    ? A.map(refused, (found) => PlanStatusFinding.cases.NotOneWord.make(found))
    : A.of<PlanStatusFinding>(PlanStatusFinding.cases.Held.make({ plans: A.length(plans), rows: A.length(cells) }))
})
