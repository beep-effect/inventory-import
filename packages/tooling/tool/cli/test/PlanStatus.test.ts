import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import type { RepoError } from "../src/Cli.errors.ts"
import { render } from "../src/Report.schema.ts"
import { planSteps } from "../src/commands/Docs/PlanChanges.check.ts"
import { holds, planStatus, statusCells, PlanStatusFinding } from "../src/commands/Docs/PlanStatus.check.ts"
import { inTree, printed } from "./support/tree.ts"

const plan = (rows: ReadonlyArray<string>) =>
  `---\ntype: Plan\n---\n\n# Plan\n\n| # | Step | Status |\n| --- | --- | --- |\n${A.join(rows, "\n")}\n\nA note.\n`

const checked = Effect.map(planStatus(), render(PlanStatusFinding.planStatusSentence))

describe("docs check, a plan's status cells", () => {
  it("holds each of the four words, alone or followed by one link", () => {
    expect(A.map(["todo", "doing", "done", "dropped"], holds)).toEqual([true, true, true, true])
    expect(holds("done [notes](history/2026-11-29-status-notes.md)")).toBe(true)
  })

  it("refuses a sentence, another word, a capital, two links and nothing", () => {
    expect(
      A.map(
        [
          'done ("Ten runs after" below)',
          "built",
          "Done",
          "his",
          "—",
          "",
          "done: 860",
          "done [a](a.md) [b](b.md)",
          "done [notes](history/a.md) and more",
          "[notes](history/a.md)"
        ],
        holds
      )
    ).toEqual([false, false, false, false, false, false, false, false, false, false])
  })

  it("reads the cell under Status in every table that has one, wherever the column is", () => {
    const text = A.join(
      [
        "| Step | Status | Owner |",
        "| --- | --- | --- |",
        "| a \\| b | done | agent |",
        "| c | doing: half |",
        "",
        "| File | Lines |",
        "| --- | --- |",
        "| x.ts | done: 860 |",
        "",
        "| File | status |",
        "| :-- | --: |",
        "| y.ts |",
        "| z.ts | todo"
      ],
      "\n"
    )
    expect(statusCells(text)).toEqual([
      { line: 3, cell: "done" },
      { line: 4, cell: "doing: half" },
      { line: 12, cell: "" },
      { line: 13, cell: "todo" }
    ])
  })

  it("finds the real table and its invalid status after Markdown examples", () => {
    const table = ["| # | Status |", "| --- | --- |", "| 99 | doing |"]
    const actual = ["| # | Status |", "| --- | --- |", "| 1 | invalid |"]
    for (const example of [
      ["~~~", ...table, "~~~"],
      ["- ~~~", ...A.map(table, (line) => "  " + line), "  ~~~"],
      ["1. ~~~", ...A.map(table, (line) => "   " + line)],
      A.map(table, (line) => "    " + line),
      ["    ~~~"],
      ["<!--", ...table, "-->"]
    ]) {
      for (const ending of ["\n", "\r\n"]) {
        const text = A.join([...example, "", ...actual], ending)
        const line = example.length + 4
        expect(planSteps({ text, first: 1 })).toEqual({ "1": [line] })
        expect(statusCells(text)).toEqual([{ line, cell: "invalid" }])
      }
    }
  })

  it.effect(
    "holds plans whose every status cell is one word, and counts them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "goals/a/PLAN.md": plan(["| 1 | One | done [notes](history/2026-11-29-one.md) |", "| 2 | Two | todo |"]),
          "goals/b/PLAN.md": plan(["| 1 | One | dropped |"]),
          "goals/b/history/PLAN.md": plan(["| 1 | Not a goal's plan | whatever it says |"]),
          "goals/README.md": "| Step | Status |\n| --- | --- |\n| 1 | not a plan |\n"
        },
        checked
      )
      expect(report.failed).toBe(false)
      expect(printed(report)).toEqual([
        "out: docs:check OK  the 3 status cells of 2 plans are each one word of todo, doing, done, dropped"
      ])
    })
  )

  it.effect(
    "refuses each longer cell with its plan and line, and says where the rest goes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "goals/a/PLAN.md": plan(["| 1 | One | done: merged 2026-11-26 |", "| 2 | Two | todo |", "| 3 | Three | |"])
        },
        checked
      )
      expect(report.failed).toBe(true)
      expect(printed(report)).toHaveLength(2)
      expect(printed(report)[0]).toMatch(
        /^err: docs:check FAIL {2}goals\/a\/PLAN\.md:9 has the status 'done: merged 2026-11-26'\. A status cell is one of todo, doing, done, dropped,/
      )
      expect(printed(report)[0]).toContain("history/ folder")
      expect(printed(report)[1]).toMatch(/^err: docs:check FAIL {2}goals\/a\/PLAN\.md:11 has an empty status\./)
    })
  )

  it.effect(
    "holds a repository with no goals",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree({}, checked)
      expect(printed(report)).toEqual([
        "out: docs:check OK  the 0 status cells of 0 plans are each one word of todo, doing, done, dropped"
      ])
    })
  )
})
