/**
 * How the knowledge model reads a goal's files and a decision as GitHub returns them: a SPEC's status and unchecked
 * Acceptance boxes, a plan's step table, and a file's frontmatter. Each is a schema over the file's text, so a reader
 * decodes the text once and trusts the fields after that line.
 *
 * **Details**
 *
 * The rules are `bun run beep goals done`'s: a plan's step table is the first table outside a code fence whose first
 * column is `#` or `Step` and which has a `Status` column, a step is open unless its status cell starts `done` or
 * `dropped`, and the Acceptance section runs from its heading to the next heading of the same level or higher.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { $I } from "./identity.ts"

/**
 * The name of a goal's folder.
 *
 * **Details**
 *
 * It is lowercase words joined by `-`.
 *
 * @see {@link GoalSlug.Encoded} for the form it is read from.
 * @category models
 */
export const GoalSlug = S.String.check(S.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)).pipe(
  $I.annotate("GoalSlug", { description: "The name of a goal's folder." })
)
export type GoalSlug = typeof GoalSlug.Type
export declare namespace GoalSlug {
  /**
   * The folder name as GitHub lists it.
   *
   * @see {@link GoalSlug} for how the schema reads it.
   * @category models
   */
  export type Encoded = string
}

const isFence = S.is(S.String.check(S.isPattern(/^\s*(?:```|~~~)/)))
const isRow = S.is(S.String.check(S.isPattern(/^\s*\|/)))
const isStepHeading = S.is(S.String.check(S.isPattern(/^(?:#|step)$/i)))
const isStatusHeading = S.is(S.String.check(S.isPattern(/^status$/i)))
const isSettled = S.is(S.String.check(S.isPattern(/^(?:done|dropped)(?:\s|$)/)))
const isStepNumber = S.is(S.String.check(S.isPattern(/^[1-9][0-9]*$/)))
const isUnchecked = S.is(S.String.check(S.isPattern(/^\s*(?:[-*+]|\d+[.)])\s+\[ \]/)))
const isFrontmatterEdge = S.is(S.String.check(S.isPattern(/^---\s*$/)))

/** The lines of a text, each with a flag saying whether it sits inside a code fence (a fence's own line counts). */
const linesOf = (text: string): ReadonlyArray<{ readonly line: string; readonly fenced: boolean }> =>
  A.mapAccum(A.fromIterable(Str.linesIterator(text)), false, (inside, line) => {
    const fence = isFence(line)
    return [fence ? !inside : inside, { line, fenced: inside || fence }]
  })[1]

/** The cells of a table row: a `\|` stays in its cell, the spaces around each pipe and the edge pipes are no cells. */
const cellsOf = (line: string): ReadonlyArray<string> => {
  const parts = A.drop(Str.split(/\s*(?<!\\)\|\s*/)(line), 1)
  return Str.match(/\|\s*$/)(line).pipe(O.isSome) ? A.dropRight(parts, 1) : parts
}

/** A heading's level and text, none for a line that is no heading. */
const headingOf = (line: string): O.Option<{ readonly level: number; readonly text: string }> =>
  O.flatMap(Str.match(/^(#{1,6})\s+(.*?)\s*$/)(line), (found) =>
    O.zipWith(A.get(found, 1), A.get(found, 2), (hashes, text) => ({ level: Str.length(hashes), text }))
  )

/** A frontmatter line's name and value, the value without its quotes; none for any other line. */
const fieldOf = (line: string): O.Option<readonly [string, string]> =>
  O.flatMap(Str.match(/^([A-Za-z_][\w-]*):\s*(?:"(.*)"|'(.*)'|(.*?))\s*$/)(line), (found) =>
    O.zipWith(
      O.fromUndefinedOr(found[1]),
      O.firstSomeOf([O.fromUndefinedOr(found[2]), O.fromUndefinedOr(found[3]), O.fromUndefinedOr(found[4])]),
      (name, value) => [name, value] as const
    )
  )

const fieldsOf = (text: string): R.ReadonlyRecord<string, string> => {
  const lines = A.fromIterable(Str.linesIterator(text))
  const block = A.head(lines).pipe(O.exists(isFrontmatterEdge))
    ? A.takeWhile(A.drop(lines, 1), (line) => !isFrontmatterEdge(line))
    : A.empty<string>()
  return R.fromEntries(A.getSomes(A.map(block, fieldOf)))
}

/**
 * A Markdown file's frontmatter fields.
 *
 * **Details**
 *
 * Each value is unquoted; there are no fields when the file opens with no `---`
 * block.
 *
 * @see {@link Frontmatter.Encoded} for the form it is read from.
 * @category models
 */
export const Frontmatter = S.String.pipe(
  S.decodeTo(S.Record(S.String, S.String), {
    decode: SchemaGetter.transform(fieldsOf),
    encode: SchemaGetter.forbidden(() => "a frontmatter is read, never written")
  }),
  $I.annotate("Frontmatter", { description: "A Markdown file's frontmatter fields." })
)
export type Frontmatter = typeof Frontmatter.Type
export declare namespace Frontmatter {
  /**
   * The file's text.
   *
   * @see {@link Frontmatter} for how the schema reads it.
   * @category models
   */
  export type Encoded = string
}

/**
 * One row of a plan's step table.
 *
 * **Details**
 *
 * It holds its step number, its status cell and the row as written.
 *
 * @see {@link PlanStepRow.Encoded} for the form it is read from.
 * @category models
 */
export class PlanStepRow extends S.Opaque<PlanStepRow, { readonly brand: unique symbol }>()(
  S.Struct({
    step: S.Int.check(S.isGreaterThan(0)).annotateKey({ description: "The step's number." }),
    status: S.String.annotateKey({ description: "The step's status cell." }),
    line: S.String.annotateKey({ description: "The row as the plan writes it." })
  }).pipe($I.annotate("PlanStepRow", { description: "One row of a plan's step table." }))
) {
  /** Whether the step is still to do: its status cell does not start `done` or `dropped`. */
  static readonly isOpen = (row: PlanStepRow): boolean => !isSettled(row.status)
}
export declare namespace PlanStepRow {
  /**
   * The row's fields.
   *
   * @see {@link PlanStepRow} for how the schema reads it.
   * @category models
   */
  export interface Encoded {
    readonly step: number
    readonly status: string
    readonly line: string
  }
}

const stepRowsOf = (text: string): ReadonlyArray<PlanStepRow.Encoded> => {
  const lines = A.filter(linesOf(text), (entry) => !entry.fenced)
  const start = A.findFirstIndex(lines, (entry, index) => {
    const cells = cellsOf(entry.line)
    return (
      isRow(entry.line) &&
      A.head(cells).pipe(O.exists(isStepHeading)) &&
      A.some(cells, isStatusHeading) &&
      A.get(lines, index + 1).pipe(O.exists((next) => isRow(next.line)))
    )
  })
  return O.match(start, {
    onNone: A.empty,
    onSome: (header) => {
      const column = O.flatMap(A.get(lines, header), (entry) => A.findFirstIndex(cellsOf(entry.line), isStatusHeading))
      const rows = A.takeWhile(A.drop(lines, header + 2), (entry) => isRow(entry.line))
      return A.getSomes(
        A.map(rows, (entry) => {
          const cells = cellsOf(entry.line)
          const step = A.head(cells).pipe(O.filter(isStepNumber))
          const status = O.flatMap(column, (index) => A.get(cells, index))
          return O.zipWith(step, status, (number, cell) => ({ step: Number(number), status: cell, line: entry.line }))
        })
      )
    }
  })
}

/**
 * The rows of a plan's step table.
 *
 * **Details**
 *
 * There are none when the plan has no step table.
 *
 * @see {@link PlanTable.Encoded} for the form it is read from.
 * @category models
 */
export const PlanTable = S.String.pipe(
  S.decodeTo(S.Array(PlanStepRow), {
    decode: SchemaGetter.transform(stepRowsOf),
    encode: SchemaGetter.forbidden(() => "a plan is read, never written")
  }),
  $I.annotate("PlanTable", { description: "The rows of a plan's step table." })
)
export type PlanTable = typeof PlanTable.Type
export declare namespace PlanTable {
  /**
   * The plan's text.
   *
   * @see {@link PlanTable} for how the schema reads it.
   * @category models
   */
  export type Encoded = string
}

/**
 * What a goal's SPEC says of its completion.
 *
 * **Details**
 *
 * It holds its status and how many Acceptance boxes are left unchecked.
 *
 * @see {@link SpecStanding.Encoded} for the form it is read from.
 * @category models
 */
export class SpecStanding extends S.Opaque<SpecStanding, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.Option(S.String).annotateKey({ description: "The SPEC's status, none when it has none." }),
    unchecked: S.Int.check(S.isGreaterThanOrEqualTo(0)).annotateKey({
      description: "How many boxes of its Acceptance section are unchecked."
    })
  }).pipe($I.annotate("SpecStanding", { description: "What a goal's SPEC says of its completion." }))
) {
  /** Whether the SPEC says the goal is active. */
  static readonly isActive = (spec: SpecStanding): boolean => O.contains(spec.status, "active")

  /** Whether the SPEC says the goal is done, with no Acceptance box left unchecked. */
  static readonly isDone = (spec: SpecStanding): boolean => O.contains(spec.status, "done") && spec.unchecked === 0
}
export declare namespace SpecStanding {
  /**
   * The standing's fields.
   *
   * @see {@link SpecStanding} for how the schema reads it.
   * @category models
   */
  export interface Encoded {
    readonly status: O.Option<string>
    readonly unchecked: number
  }
}

const standingOf = (text: string): SpecStanding.Encoded => {
  const lines = A.filter(linesOf(text), (entry) => !entry.fenced)
  const unchecked = A.reduce(lines, { inside: O.none<number>(), count: 0 }, (state, entry) => {
    const heading = headingOf(entry.line)
    const inside = O.match(heading, {
      onNone: () => state.inside,
      onSome: (found) =>
        Str.match(/^acceptance\b/i)(found.text).pipe(O.isSome)
          ? O.some(found.level)
          : O.filter(state.inside, (level) => found.level > level)
    })
    const counted = O.isSome(inside) && O.isNone(heading) && isUnchecked(entry.line)
    return { inside, count: counted ? state.count + 1 : state.count }
  }).count
  return { status: R.get(fieldsOf(text), "status"), unchecked }
}

/**
 * A goal's SPEC read for its standing.
 *
 * **Details**
 *
 * The standing is its status and its unchecked Acceptance boxes.
 *
 * @see {@link SpecText.Encoded} for the form it is read from.
 * @category models
 */
export const SpecText = S.String.pipe(
  S.decodeTo(SpecStanding, {
    decode: SchemaGetter.transform(standingOf),
    encode: SchemaGetter.forbidden(() => "a SPEC is read, never written")
  }),
  $I.annotate("SpecText", { description: "A goal's SPEC read for its standing." })
)
export type SpecText = typeof SpecText.Type
export declare namespace SpecText {
  /**
   * The SPEC's text.
   *
   * @see {@link SpecText} for how the schema reads it.
   * @category models
   */
  export type Encoded = string
}
