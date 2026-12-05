/**
 * `conflicts merge` on a plan: the cases the census found, each as a small plan. Status cells of rows next to each
 * other, rows both sides add at a table's end, a row both sides change in different cells, a row both change in one
 * cell, and a table only one side has.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { err } from "../src/Report.schema.ts"
import { mergeDriver } from "../src/commands/Conflicts/Driver.task.ts"
import { commonHeadings, cutPlan } from "../src/commands/Conflicts/PlanMerge.rules.ts"
import { inTree } from "./support/tree.ts"

const heading = "| # | Step | Status |"

/** A plan of one table under a heading, with the rows given. */
const plan = (rows: ReadonlyArray<string>): string =>
  A.join(["# Plan", "", heading, "| --- | --- | --- |", ...rows, "", "The end."], "\n")

const path = "goals/example/PLAN.md"

const merged = (sides: { readonly base: string; readonly ours: string; readonly theirs: string }) =>
  inTree(
    sides,
    Effect.gen(function* () {
      const repo = yield* Repo
      const report = yield* mergeDriver({ path, base: "base", ours: "ours", theirs: "theirs" })
      return { report, text: yield* repo.text(repo.join(repo.cwd, "ours")) }
    })
  )

describe("conflicts merge, a plan's tables", () => {
  it.effect(
    "takes two status cells of rows next to each other, one from each side",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const base = plan(["| 15 | Two workers | doing |", "| 16 | The fold | todo |"])
      const ours = plan(["| 15 | Two workers | doing |", "| 16 | The fold | doing |"])
      const theirs = plan(["| 15 | Two workers | done |", "| 16 | The fold | todo |"])
      const result = yield* merged({ base, ours, theirs })
      expect(result.report).toStrictEqual([])
      expect(result.text).toBe(plan(["| 15 | Two workers | done |", "| 16 | The fold | doing |"]))
    })
  )

  it.effect(
    "keeps both rows the two sides add at the table's end, in the order of their steps",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const base = plan(["| 17 | The search | todo |"])
      const ours = plan(["| 17 | The search | todo |", "| 18 | The longest laws first | doing |"])
      const theirs = plan(["| 17 | The search | todo |", "| 19 | The longest files first | doing |"])
      const expected = plan([
        "| 17 | The search | todo |",
        "| 18 | The longest laws first | doing |",
        "| 19 | The longest files first | doing |"
      ])
      const forward = yield* merged({ base, ours, theirs })
      expect(forward).toEqual({ report: [], text: expected })
      const reverse = yield* merged({ base, ours: theirs, theirs: ours })
      expect(reverse).toEqual({ report: [], text: expected })
    })
  )

  it.effect(
    "merges a row cell by cell when the two sides changed different cells",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const base = plan(["| 3 | Old words | todo |"])
      const ours = plan(["| 3 | New words | todo |"])
      const theirs = plan(["| 3 | Old words | done |"])
      const actual = yield* merged({ base, ours, theirs })
      expect(actual).toEqual({ report: [], text: plan(["| 3 | New words | done |"]) })
    })
  )

  it.effect(
    "leaves a row between git's markers when both sides changed the same cell differently",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const base = plan(["| 3 | Words | todo |"])
      const ours = plan(["| 3 | Words | doing |"])
      const theirs = plan(["| 3 | Words | done |"])
      const result = yield* merged({ base, ours, theirs })
      expect(result.report).toEqual([
        err(`conflicts merge FAIL  ${path}: rows both sides changed differently: 3; the prose merged`)
      ])
      expect(result.text).toStrictEqual(
        plan(["<<<<<<< ours", "| 3 | Words | doing |", "=======", "| 3 | Words | done |", ">>>>>>> theirs"])
      )
    })
  )

  it.effect(
    "writes Git's prose conflict and reports it without a row key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const result = yield* merged({ base: "Original.\n", ours: "First.\n", theirs: "Second.\n" })
      expect(result.text).toBe("<<<<<<< ours\nFirst.\n=======\nSecond.\n>>>>>>> theirs\n")
      expect(result.report).toEqual([err(`conflicts merge FAIL  ${path}: prose both sides changed`)])
    })
  )

  it.effect(
    "keeps both conflicts when a row and the surrounding prose each disagree",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const result = yield* merged({
        base: "Original.\n" + plan(["| 3 | Words | todo |"]),
        ours: "First.\n" + plan(["| 3 | Words | doing |"]),
        theirs: "Second.\n" + plan(["| 3 | Words | done |"])
      })
      expect(result.report).toEqual([
        err(`conflicts merge FAIL  ${path}: rows both sides changed differently: 3; prose both sides changed`)
      ])
      expect(result.text).toBe(
        "<<<<<<< ours\nFirst.\n=======\nSecond.\n>>>>>>> theirs\n" +
          plan(["<<<<<<< ours", "| 3 | Words | doing |", "=======", "| 3 | Words | done |", ">>>>>>> theirs"])
      )
    })
  )

  it("cuts only the tables all three sides have, so a table one side adds stays in the prose", () => {
    const added = A.join(["", "| Line | Owner |", "| --- | --- |", "| 1 | agent |"], "\n")
    const base = plan(["| 8 | Mutants | doing |"])
    const theirs = `${plan(["| 8 | Mutants | doing |"])}${added}`
    expect(commonHeadings({ base, ours: base, theirs })).toStrictEqual([heading])
    expect(cutPlan({ text: theirs, headings: [heading] }).skeleton).toContain("| 1 | agent |")
  })
})
