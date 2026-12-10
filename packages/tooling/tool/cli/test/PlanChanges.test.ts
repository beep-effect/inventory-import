import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { mergeGroupBase } from "../src/commands/Docs/AgainstMain.task.ts"
import { PlanChangesFinding, planAgainstMain, planChanges } from "../src/commands/Docs/PlanChanges.check.ts"
import { committed, inTree, mergedTwice, onMain, printed, queuedBehind } from "./support/tree.ts"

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
          return yield* Effect.map(planChanges(), render(PlanChangesFinding.planChangesSentence))
        })
      )
      expect(report.failed).toBe(true)
      expect(printed(report)[0]).toContain("goals/a/PLAN.md:10, the row '2', differs from main outside its status cell")
      expect(printed(report)[0]).toContain("goals/<goal>/history/<date>-<lane>.md")
      expect(printed(report)[0]).toContain("branch whose changed files are all Markdown")
    })
  )

  it.effect(
    "holds a plan whose only change is taking out a link to a file the branch deleted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const linked = plan({
        rows: ["| 1 | One | nothing | done |", "| 2 | Two | 1 | doing |"],
        after: ["", "[the README](../../vendor/alchemy/README.md) says so."]
      })
      const unlinked = plan({
        rows: ["| 1 | One | nothing | done |", "| 2 | Two | 1 | doing |"],
        after: ["", "the README says so."]
      })
      const report = yield* inTree(
        { "goals/a/PLAN.md": linked, "vendor/alchemy/README.md": "The pin.\n" },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.remove(repo.join(repo.root, "vendor/alchemy/README.md"))
          yield* repo.write(repo.join(repo.root, "goals/a/PLAN.md"), unlinked)
          yield* repo.write(repo.join(repo.root, "src/a.ts"), "export const a = 1\n")
          return yield* planChanges()
        })
      )
      expect(report).toEqual([found.Held.make({ plans: 1 })])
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
          return yield* Effect.map(planChanges(), render(PlanChangesFinding.planChangesSentence))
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
          return yield* Effect.map(planChanges(), render(PlanChangesFinding.planChangesSentence))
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
      const report = yield* inTree(
        { "goals/a/PLAN.md": main },
        Effect.map(planChanges(), render(PlanChangesFinding.planChangesSentence))
      )
      expect(report.failed).toBe(false)
    })
  )
})

describe("a merge group's branch, read into the commit the group was built on", () => {
  // Forty lower-case hex digits, as a commit's hash is written.
  const sha = Str.repeat(20)("5e")

  it("reads the commit at the end of a group's branch, whatever the base branch", () => {
    expect(mergeGroupBase(`gh-readonly-queue/main/pr-12-${sha}`)).toEqual(O.some(sha))
    expect(mergeGroupBase(`gh-readonly-queue/release/next/pr-7-${sha}`)).toEqual(O.some(sha))
  })

  it("reads nothing from a name that only looks like a group's", () => {
    expect(mergeGroupBase(`feature/gh-readonly-queue/main/pr-7-${sha}`)).toEqual(O.none())
    expect(mergeGroupBase(`gh-readonly-queue/main/pr-7-${sha}-again`)).toEqual(O.none())
    expect(mergeGroupBase(`gh-readonly-queue/main/pr-seven-${sha}`)).toEqual(O.none())
    expect(mergeGroupBase(`gh-readonly-queue/pr-7-${sha}`)).toEqual(O.none())
  })

  it("reads nothing from a short or upper-case hash", () => {
    expect(mergeGroupBase(`gh-readonly-queue/main/pr-7-${Str.takeLeft(7)(sha)}`)).toEqual(O.none())
    expect(mergeGroupBase(`gh-readonly-queue/main/pr-7-${Str.toUpperCase(sha)}`)).toEqual(O.none())
  })

  it("reads nothing from another branch", () => {
    expect(mergeGroupBase("work")).toEqual(O.none())
    expect(mergeGroupBase("main")).toEqual(O.none())
  })
})

describe("docs check, a plan in a merge group", () => {
  const rows = ["| 1 | One | nothing | done |", "| 2 | Two | 1 | doing |"]
  const landed = ["", "Step 1 landed, 12 places."]
  // The group queued ahead: code, and a line of prose in the plan, which a branch of Markdown alone may write.
  const earlier = (repo: Repo["Service"]) =>
    Effect.andThen(
      repo.write(repo.join(repo.root, "src/a.ts"), "export const a = 2\n"),
      repo.write(repo.join(repo.root, file), plan({ rows, after: landed }))
    )
  const group = (earlierSha: string) => `gh-readonly-queue/main/pr-7-${earlierSha}`
  const statusCell = plan({ rows: ["| 1 | One | nothing | done |", "| 2 | Two | 1 | done |"], after: landed })
  const ownProse = plan({ rows, after: [...landed, "", "Step 2 landed, 3 places."] })
  const code = "export const b = 1\n"

  const cases: ReadonlyArray<{
    readonly name: string
    readonly ours: ReadonlyArray<{ readonly path: string; readonly text: string }>
    readonly findings: ReadonlyArray<PlanChangesFinding>
  }> = [
    {
      name: "a change of Markdown alone is not compared, as on its own run",
      ours: [{ path: "docs/note.md", text: "A closing note.\n" }],
      findings: [
        found.NotCompared.make({ why: "every file this branch changes is Markdown, so a plan may be reshaped" })
      ]
    },
    {
      name: "code and a status cell pass, the earlier group's prose not held against them",
      ours: [
        { path: "src/b.ts", text: code },
        { path: file, text: statusCell }
      ],
      findings: [found.Held.make({ plans: 1 })]
    },
    {
      name: "code and a line of its own prose are refused, at its own line",
      ours: [
        { path: "src/b.ts", text: code },
        { path: file, text: ownProse }
      ],
      findings: [found.ProseAdded.make({ file, line: 16 })]
    }
  ]

  it.effect.each(cases)(
    "compares with the commit the group was built on: $name",
    Effect.fnUntraced(function* ({ ours, findings }): Effect.fn.Return<void, RepoError> {
      const answer = yield* inTree(
        { [file]: main, "src/a.ts": "export const a = 1\n" },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          const before = yield* repo.run("git", ["rev-parse", "main"])
          yield* queuedBehind({
            earlier: earlier(repo),
            ours: Effect.forEach(ours, ({ path, text }) => repo.write(repo.join(repo.root, path), text), {
              concurrency: 1,
              discard: true
            }),
            branch: group
          })
          const after = yield* repo.run("git", ["rev-parse", "main"])
          const compared = yield* planChanges()
          return { moved: Str.trim(before.stdout) !== Str.trim(after.stdout), compared }
        })
      )
      // Main does not hold the earlier group: the group's branch is the only thing that names its commit.
      expect(answer.moved).toBe(false)
      expect(answer.compared).toEqual(findings)
    })
  )

  it.effect(
    "compares the same tree on a branch with an ordinary name with main, the earlier group's prose with it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const findings = yield* inTree(
        { [file]: main, "src/a.ts": "export const a = 1\n" },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* queuedBehind({
            earlier: earlier(repo),
            ours: Effect.andThen(
              repo.write(repo.join(repo.root, "src/b.ts"), code),
              repo.write(repo.join(repo.root, file), statusCell)
            ),
            branch: () => "queued-work"
          })
          return yield* planChanges()
        })
      )
      expect(findings).toEqual([found.ProseAdded.make({ file, line: 14 })])
    })
  )

  it.effect.each([{ commit: "is not an ancestor of HEAD" }, { commit: "is not here" }])(
    "compares with main when the group's commit $commit",
    Effect.fnUntraced(function* ({ commit }): Effect.fn.Return<void, RepoError> {
      const findings = yield* inTree(
        { [file]: main, "src/a.ts": "export const a = 1\n" },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          // A commit beside the branch, off main, which HEAD will not descend from.
          yield* repo.run("git", ["checkout", "-q", "-b", "beside"])
          yield* repo.write(repo.join(repo.root, "src/c.ts"), "export const c = 1\n")
          yield* committed("beside")
          const beside = yield* repo.run("git", ["rev-parse", "HEAD"])
          yield* repo.run("git", ["checkout", "-q", "work"])
          // The hash of a text git never stored: a commit that is not here.
          yield* repo.write(repo.join(repo.root, "unstored.txt"), "never stored\n")
          const unwritten = yield* repo.run("git", ["hash-object", "unstored.txt"])
          yield* repo.remove(repo.join(repo.root, "unstored.txt"))
          const named = commit === "is not here" ? unwritten : beside
          yield* queuedBehind({
            earlier: earlier(repo),
            ours: Effect.andThen(
              repo.write(repo.join(repo.root, "src/b.ts"), code),
              repo.write(repo.join(repo.root, file), statusCell)
            ),
            branch: () => group(Str.trim(named.stdout))
          })
          return yield* planChanges()
        })
      )
      expect(findings).toEqual([found.ProseAdded.make({ file, line: 14 })])
    })
  )
})
