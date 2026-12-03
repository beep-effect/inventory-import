import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import {
  PlanChangesFinding,
  planAgainstMain,
  planChanges,
  planChangesSentence
} from "../src/commands/Docs/PlanChanges.check.ts"
import { inTree, mergedTwice, onMain, printed } from "./support/tree.ts"

const plan = (input: { readonly rows: ReadonlyArray<string>; readonly after?: ReadonlyArray<string> }) =>
  A.join(
    [
      "---",
      "type: Plan",
      "---",
      "",
      "# Plan",
      "",
      "| # | Step | Waits on | Status |",
      "| --- | --- | --- | --- |",
      ...input.rows,
      "",
      "A note.",
      ...(input.after ?? [])
    ],
    "\n"
  )

const main = plan({ rows: ["| 1 | One | nothing | done |", "| 2 | Two | 1 | doing |"] })

const file = "goals/a/PLAN.md"
const found = PlanChangesFinding.cases

describe("docs check, a plan against main", () => {
  it("holds a status cell changed, a link added to it, and a row added", () => {
    const after = plan({
      rows: [
        "| 1 | One | nothing | done |",
        "| 2 | Two | 1 | done [notes](history/2026-12-03-two.md) |",
        "| 3 | Three | 2 | todo |"
      ]
    })
    expect(planAgainstMain({ file: "goals/a/PLAN.md", before: main, after })).toEqual([])
  })

  it("refuses a row changed outside its status cell, and names its line and first cell", () => {
    const after = plan({ rows: ["| 1 | One | nothing | done |", "| 2 | Two: 14 moved, 3 kept | 1 | doing |"] })
    expect(planAgainstMain({ file: "goals/a/PLAN.md", before: main, after })).toEqual([
      found.RowChanged.make({ file, line: 10, key: "2" })
    ])
  })

  it("refuses every cell of a table with no status column changed, as schema-and-unions' lanes table was", () => {
    const lanes = (open: string) =>
      `| Lane | Places | Open |\n| --- | --- | --- |\n| a | 20 | ${open} |\n| b | 40 | 40 |\n`
    expect(planAgainstMain({ file, before: lanes("20"), after: lanes("0") })).toEqual([
      found.RowChanged.make({ file, line: 3, key: "a" })
    ])
  })

  it("refuses a paragraph added and a running total changed, as reference-grade's step 6 was", () => {
    const before = plan({
      rows: ["| 1 | One | nothing | doing |"],
      after: ["", "What is left, 143 places in 49 files."]
    })
    const after = plan({
      rows: ["| 1 | One | nothing | doing |"],
      after: ["", "- `drivers/openrouter`, 1 place.", "", "What is left, 142 places in 48 files."]
    })
    expect(planAgainstMain({ file: "goals/a/PLAN.md", before, after })).toEqual([
      found.ProseAdded.make({ file, line: 13 }),
      found.ProseAdded.make({ file, line: 15 }),
      found.ProseRemoved.make({ file, text: "What is left, 143 places in 49 files." })
    ])
  })

  it("refuses a row removed, a table reheaded and a table added, and takes a blank line for nothing", () => {
    const before = "| # | Status |\n| --- | --- |\n| 1 | done |\n| 2 | todo |\n"
    const after = "| # | Status |\n| --- | --- |\n| 1 | done |\n\n\n| Lane | Status |\n| --- | --- |\n| a | doing |\n"
    expect(planAgainstMain({ file, before, after })).toEqual([
      found.RowRemoved.make({ file, key: "2" }),
      found.TableAdded.make({ file, line: 6 })
    ])
    const reheaded = "| # | State |\n| --- | --- |\n| 1 | done |\n| 2 | todo |\n"
    expect(planAgainstMain({ file, before, after: reheaded })).toEqual([
      found.TableRemoved.make({ file, heading: "| # | Status |" }),
      found.TableAdded.make({ file, line: 1 })
    ])
  })

  it("holds a line of prose moved, unchanged", () => {
    const before = "First.\n\nSecond.\n"
    expect(planAgainstMain({ file: "goals/a/PLAN.md", before, after: "Second.\n\nFirst.\n" })).toEqual([])
  })

  it.effect(
    "on a branch that changes code, refuses a plan's row changed and holds a new goal's plan",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        { "goals/a/PLAN.md": main },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.write(
            repo.join(repo.root, "goals/a/PLAN.md"),
            plan({ rows: ["| 1 | One | nothing | done |", "| 2 | Two, 12 moved | 1 | done |"] })
          )
          yield* repo.write(repo.join(repo.root, "goals/b/PLAN.md"), plan({ rows: ["| 1 | New | nothing | todo |"] }))
          yield* repo.write(repo.join(repo.root, "src/a.ts"), "export const a = 1\n")
          return yield* Effect.map(planChanges(), render(planChangesSentence))
        })
      )
      expect(report.failed).toBe(true)
      expect(printed(report)[0]).toContain("goals/a/PLAN.md:10, the row '2', differs from main outside its status cell")
      expect(printed(report)[0]).toContain("goals/<goal>/history/<date>-<lane>.md")
      expect(printed(report)[0]).toContain("branch whose changed files are all Markdown")
    })
  )

  it.effect(
    "does not compare a branch whose changed files are all Markdown, so a plan's owner reshapes it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        { "goals/a/PLAN.md": main },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.write(
            repo.join(repo.root, "goals/a/PLAN.md"),
            plan({ rows: ["| 1 | One | nothing | done |", "| 2 | Two | 1 | done |"], after: ["", "## Closing note"] })
          )
          return yield* Effect.map(planChanges(), render(planChangesSentence))
        })
      )
      expect(report.failed).toBe(false)
      expect(printed(report)).toEqual([
        "out: docs:check OK  the plans were not compared with main: every file this branch changes is Markdown, so a plan may be reshaped"
      ])
    })
  )

  it.effect.each([{ branchOlder: false }, { branchOlder: true }])(
    "takes the main a pull request's merge was made on as its base, once main has merged the branch too, the branch's commit older: $branchOlder",
    Effect.fnUntraced(function* ({ branchOlder }): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        { "goals/a/PLAN.md": main, "src/a.ts": "export const a = 1\n" },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* mergedTwice({
            // Main moves on: another goal's step lands, with code and its plan's prose.
            mainMovesOn: Effect.andThen(
              repo.write(repo.join(repo.root, "src/a.ts"), "export const a = 2\n"),
              repo.write(repo.join(repo.root, "goals/a/PLAN.md"), plan({ rows: [], after: ["", "Step 1 landed."] }))
            ),
            // The branch, cut before that step, is Markdown only: a goal's closing note, committed after it.
            branchWrites: repo.write(repo.join(repo.root, "docs/note.md"), "A closing note.\n"),
            branchOlder
          })
          return yield* Effect.map(planChanges(), render(planChangesSentence))
        })
      )
      expect(printed(report)).toEqual([
        "out: docs:check OK  the plans were not compared with main: every file this branch changes is Markdown, so a plan may be reshaped"
      ])
    })
  )

  it.effect(
    "compares nothing outside a git checkout",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree({ "goals/a/PLAN.md": main }, Effect.map(planChanges(), render(planChangesSentence)))
      expect(report.failed).toBe(false)
    })
  )
})
