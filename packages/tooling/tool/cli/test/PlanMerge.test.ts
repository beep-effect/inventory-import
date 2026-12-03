/**
 * `conflicts merge` on a plan: the cases the census found, each as a small plan. Status cells of rows next to each
 * other, rows both sides add at a table's end, a row both sides change in different cells, a row both change in one
 * cell, and a table only one side has.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { commonHeadings, cutPlan, mergeRows, putBack } from "../src/commands/Conflicts/PlanMerge.rules.ts"

const heading = "| # | Step | Status |"

/** A plan of one table under a heading, with the rows given. */
const plan = (rows: ReadonlyArray<string>): string =>
  A.join(["# Plan", "", heading, "| --- | --- | --- |", ...rows, "", "The end."], "\n")

/** The three plans merged the way the driver merges them, with the rows left in conflict, or nothing on a fallback. */
const merged = (sides: { readonly base: string; readonly ours: string; readonly theirs: string }) => {
  const headings = commonHeadings(sides)
  const [base, ours, theirs] = A.map([sides.base, sides.ours, sides.theirs], (text) => cutPlan({ text, headings }))
  const tables = A.map(ours?.tables ?? [], (rows, index) =>
    mergeRows({
      base: O.getOrElse(A.get(base?.tables ?? [], index), A.empty<string>),
      ours: rows,
      theirs: O.getOrElse(A.get(theirs?.tables ?? [], index), A.empty<string>)
    })
  )
  return {
    text: putBack({ skeleton: ours?.skeleton ?? "", tables }),
    conflicted: A.flatMap(tables, (table) => table.conflicted)
  }
}

describe("conflicts merge, a plan's tables", () => {
  it("takes two status cells of rows next to each other, one from each side", () => {
    const base = plan(["| 15 | Two workers | doing |", "| 16 | The fold | todo |"])
    const ours = plan(["| 15 | Two workers | doing |", "| 16 | The fold | doing |"])
    const theirs = plan(["| 15 | Two workers | done |", "| 16 | The fold | todo |"])
    const result = merged({ base, ours, theirs })
    expect(result.conflicted).toStrictEqual([])
    expect(result.text).toStrictEqual(O.some(plan(["| 15 | Two workers | done |", "| 16 | The fold | doing |"])))
  })

  it("keeps both rows the two sides add at the table's end, in the order of their steps", () => {
    const base = plan(["| 17 | The search | todo |"])
    const ours = plan(["| 17 | The search | todo |", "| 18 | The longest laws first | doing |"])
    const theirs = plan(["| 17 | The search | todo |", "| 19 | The longest files first | doing |"])
    expect(merged({ base, ours, theirs }).text).toStrictEqual(
      O.some(
        plan([
          "| 17 | The search | todo |",
          "| 18 | The longest laws first | doing |",
          "| 19 | The longest files first | doing |"
        ])
      )
    )
    expect(merged({ base, ours: theirs, theirs: ours }).text).toStrictEqual(
      O.some(
        plan([
          "| 17 | The search | todo |",
          "| 18 | The longest laws first | doing |",
          "| 19 | The longest files first | doing |"
        ])
      )
    )
  })

  it("merges a row cell by cell when the two sides changed different cells", () => {
    const base = plan(["| 3 | Old words | todo |"])
    const ours = plan(["| 3 | New words | todo |"])
    const theirs = plan(["| 3 | Old words | done |"])
    expect(merged({ base, ours, theirs }).text).toStrictEqual(O.some(plan(["| 3 | New words | done |"])))
  })

  it("leaves a row between git's markers when both sides changed the same cell differently", () => {
    const base = plan(["| 3 | Words | todo |"])
    const ours = plan(["| 3 | Words | doing |"])
    const theirs = plan(["| 3 | Words | done |"])
    const result = merged({ base, ours, theirs })
    expect(result.conflicted).toStrictEqual(["3"])
    expect(result.text).toStrictEqual(
      O.some(plan(["<<<<<<< ours", "| 3 | Words | doing |", "=======", "| 3 | Words | done |", ">>>>>>> theirs"]))
    )
  })

  it("cuts only the tables all three sides have, so a table one side adds stays in the prose", () => {
    const added = A.join(["", "| Line | Owner |", "| --- | --- |", "| 1 | agent |"], "\n")
    const base = plan(["| 8 | Mutants | doing |"])
    const theirs = `${plan(["| 8 | Mutants | doing |"])}${added}`
    expect(commonHeadings({ base, ours: base, theirs })).toStrictEqual([heading])
    expect(cutPlan({ text: theirs, headings: [heading] }).skeleton).toContain("| 1 | agent |")
  })
})
