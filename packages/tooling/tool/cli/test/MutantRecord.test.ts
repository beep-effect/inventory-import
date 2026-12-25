/**
 * `beep mutants record` on a small package in a temporary repository: what comparing runs saw goes into the package's
 * mutants file, from every part's file, and a mutant no run saw keeps its record.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { recordMutants } from "../src/commands/Mutants/MutantRecord.task.ts"
import { MutantsFile } from "../src/commands/Mutants/Mutants.schema.ts"
import { inTree, json } from "./support/tree.ts"

const mutant = (key: string) => ({
  key,
  target: "Shop",
  kind: "Check",
  file: "src/Shop.aggregate.ts",
  anchors: ["Sell"],
  old: "sold",
  new: key,
  proof: "test/Shop.prove.test.ts",
  expect: "Story",
  trialRules: [],
  trialStories: ["a title alone"]
})

const file = "packages/shop/domain/mutants/mutants.json"
const tree = {
  [file]: json({
    stories: ["test/Shop.story.test.ts"],
    sample: [],
    mutants: [mutant("label"), mutant("better"), mutant("silent"), mutant("unseen")]
  }),
  "seen/part-1/deep/observed.json": json({
    folder: "packages/shop/domain",
    mutants: [
      { key: "label", rules: [], stories: ["Shop: a sale is labelled"], seconds: 4.512345678 },
      { key: "better", rules: ["NeverNegative"], stories: ["Shop: a sale is counted"], seconds: 5 }
    ]
  }),
  "seen/part-2/observed.json": json({
    folder: "packages/shop/domain",
    mutants: [{ key: "silent", rules: [], stories: [] }]
  })
}

const recorded = (raise: boolean) =>
  inTree(
    tree,
    Effect.gen(function* () {
      const repo = yield* Repo
      const lines = yield* recordMutants({ from: "seen", raise })
      const after = yield* repo.json(MutantsFile)(repo.join(repo.root, file))
      return { lines: A.map(lines, (line) => line.text), mutants: after.mutants }
    })
  )

describe("beep mutants record", () => {
  it.effect(
    "writes the stories and the seconds each part saw, and leaves the rest as it was",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { lines, mutants } = yield* recorded(false)
      expect(A.map(mutants, (one) => [one.key, one.expect, one.trialStories])).toEqual([
        ["label", "Story", ["Shop: a sale is labelled"]],
        ["better", "Story", ["Shop: a sale is counted"]],
        ["silent", "Story", ["a title alone"]],
        ["unseen", "Story", ["a title alone"]]
      ])
      expect(A.map(mutants, (one) => O.map(one.seconds, Duration.toSeconds))).toEqual([
        O.some(4.5),
        O.some(5),
        O.none(),
        O.none()
      ])
      expect(lines).toEqual([
        `${file}: 3 of 4 mutants recorded; format it before a commit`,
        "  held by a story on record, and none was seen failing: silent",
        "  held by a story on record, and a rule was violated too: better",
        "  not seen, and left as they were: unseen"
      ])
    })
  )

  it.effect(
    "raises a story's mutant that a rule holds too when it is asked to",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { mutants } = yield* recorded(true)
      const raised = A.filter(mutants, (one) => one.expect === "Rule")
      expect(A.map(raised, (one) => [one.key, one.trialRules, one.seconds])).toEqual([
        ["better", ["NeverNegative"], O.none()]
      ])
    })
  )

  it.effect(
    "passes over a mutant's copy left beside the results, which links to itself",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const lines = yield* inTree(
        tree,
        Effect.gen(function* () {
          const repo = yield* Repo
          const seen = repo.join(repo.root, "seen")
          const linked = yield* repo.run("ln", ["-s", seen, repo.join(seen, "itself")])
          expect(linked.code).toBe(0)
          return yield* recordMutants({ from: "seen", raise: false })
        })
      )
      expect(A.map(A.take(lines, 1), (line) => line.text)).toEqual([
        `${file}: 3 of 4 mutants recorded; format it before a commit`
      ])
    })
  )

  it.effect(
    "fails on a folder no comparing run left anything in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const lines = yield* inTree(tree, recordMutants({ from: "packages", raise: false }))
      expect(A.map(lines, (line) => line.to)).toEqual(["Err"])
    })
  )
})
