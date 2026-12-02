/**
 * The part of `docs check` that holds a plan's status cells: in every `goals/<goal>/PLAN.md`, each cell under a table's
 * `Status` heading is one of four words (`todo`, `doing`, `done`, `dropped`), and may be followed by one link.
 *
 * A status cell is the line of a plan two lanes most often both change. One word merges cleanly or conflicts on one
 * word; a sentence in the cell conflicts on every edit of it. What a step needs said beyond its word is a file of the
 * goal's `history/` folder, which a lane adds and no other lane edits
 * (explorations/merge-conflicts/decisions/2026-11-29-plan-status-four-words.md).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"

const $I = $RepoCliId.create("commands/Docs/PlanStatus.check")

const words = ["todo", "doing", "done", "dropped"] as const

/**
 * Where a step of a plan stands.
 *
 * @category schemas
 */
export const PlanStatus = LiteralKit(words).pipe(
  $I.annoteSchema("PlanStatus", { description: "Not started, under way, finished, or given up or moved elsewhere" })
)

/**
 * The decoded value of `PlanStatus`.
 *
 * @category models
 */
export type PlanStatus = typeof PlanStatus.Type

/**
 * `PlanStatus` as it is written.
 *
 * @category models
 */
export declare namespace PlanStatus {
  export type Encoded = "todo" | "doing" | "done" | "dropped"
}

/**
 * What `docs check` finds in the plans: a status cell that is more than its word, or that every cell holds.
 *
 * @category schemas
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
  $I.annoteSchema("PlanStatusFinding", {
    description: "A status cell that is more than its word, or that every cell holds"
  })
)

/**
 * The decoded value of `PlanStatusFinding`.
 *
 * @category models
 */
export type PlanStatusFinding = typeof PlanStatusFinding.Type
/** `PlanStatusFinding` on the wire. */
export declare namespace PlanStatusFinding {
  export type NotOneWord = Extract<PlanStatusFinding, { readonly _tag: "NotOneWord" }>
  export namespace NotOneWord {
    export interface Encoded {
      readonly _tag: "NotOneWord"
      readonly file: string
      readonly line: number
      readonly cell: string
    }
  }
  export type Held = Extract<PlanStatusFinding, { readonly _tag: "Held" }>
  export namespace Held {
    export interface Encoded {
      readonly _tag: "Held"
      readonly plans: number
      readonly rows: number
    }
  }
  export type Encoded = NotOneWord.Encoded | Held.Encoded
}

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const planStatusSentence: (finding: PlanStatusFinding) => Line = PlanStatusFinding.match({
  NotOneWord: ({ file, line, cell }) =>
    err(
      `docs:check FAIL  ${file}:${line} has ${Str.isEmpty(cell) ? "an empty status" : `the status '${cell}'`}. A status cell is one of ${A.join(words, ", ")},\n` +
        "    and may be followed by one link. What the step needs said beyond its word goes in a file of the goal's\n" +
        "    history/ folder, named <date>-<lane>.md, which the cell may link to (goals/README.md)."
    ),
  Held: ({ plans, rows }) =>
    out(`docs:check OK  the ${rows} status cells of ${plans} plans are each one word of ${A.join(words, ", ")}`)
})

/** The cells of a table's row, trimmed; nothing when the line is not a row. A `\|` is part of its cell. */
const cellsOf = (line: string): O.Option<ReadonlyArray<string>> => {
  const row = Str.trim(line)
  if (!Str.startsWith("|")(row)) return O.none()
  const parts = A.drop(Str.split(/(?<!\\)\|/)(row), 1)
  return O.some(A.map(Str.endsWith("|")(row) ? A.dropRight(parts, 1) : parts, Str.trim))
}

/** The line under a table's heading: `| --- | :-: |`. */
const isRule = (line: string): boolean => /^\|(\s*:?-+:?\s*\|)+$/.test(Str.trim(line))

/** A status cell's shape: one word, alone or followed by one link, read as its word. */
const StatusCell = S.String.check(S.isPattern(/^\S+(?: \[[^\]]+\]\([^)\s]+\))?$/)).pipe(
  S.decodeTo(
    S.String,
    SchemaTransformation.transform({
      decode: (cell: string) => A.headNonEmpty(Str.split(" ")(cell)),
      encode: (status: string) => status
    })
  )
)

/** A status cell holds when it is one of the four words, alone or followed by one link. */
export const holds = (cell: string): boolean => O.exists(S.decodeOption(StatusCell)(cell), S.is(PlanStatus))

/**
 * Every status cell of a plan's text with the line of its row: the cells under a heading named `Status`, whatever the
 * heading's letter case, in every table that has one. A row with fewer cells than its heading has an empty one.
 *
 * @category rules
 */
export const statusCells = (text: string): ReadonlyArray<{ readonly line: number; readonly cell: string }> => {
  const lines = Str.split("\n")(text)
  return A.flatMap(lines, (line, index) => {
    const heading = pipe(
      cellsOf(line),
      O.filter(() => pipe(A.get(lines, index + 1), O.exists(isRule))),
      O.flatMap(A.findFirstIndex((cell) => Str.toLowerCase(cell) === "status"))
    )
    if (O.isNone(heading)) return []
    const rows = A.takeWhile(A.drop(lines, index + 2), (row) => O.isSome(cellsOf(row)))
    return A.map(rows, (row, offset) => ({
      line: index + 3 + offset,
      cell: pipe(
        cellsOf(row),
        O.flatMap(A.get(heading.value)),
        O.getOrElse(() => "")
      )
    }))
  })
}

/**
 * Every plan's status cells against the four words.
 *
 * @category rules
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
