/**
 * An experiment and its tests are subject to the same source and secret laws as a package.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { Line, Report } from "../src/Report.schema.ts"
import { render } from "../src/Report.schema.ts"
import { effectImports } from "../src/commands/Laws/EffectImports.check.ts"
import { EffectImportsFinding } from "../src/commands/Laws/EffectImports.schema.ts"
import { KeysFinding, keys } from "../src/commands/Laws/Keys.check.ts"
import { RefCallbacksFinding, refCallbacks } from "../src/commands/Laws/RefCallbacks.check.ts"
import { TagsFinding, tags } from "../src/commands/Laws/Tags.check.ts"
import type { Tree, TreeResult } from "./support/tree.ts"
import { inTree, printed } from "./support/tree.ts"

// git answers "every file git would commit", so the folder is made a repository first.
const law: {
  <Finding>(
    sentence: (finding: Finding) => Line
  ): <E>(rule: Effect.Effect<ReadonlyArray<Finding>, E, Repo>) => (tree: Tree) => TreeResult<Report, E, Repo>
  <Finding, E>(
    rule: Effect.Effect<ReadonlyArray<Finding>, E, Repo>,
    sentence: (finding: Finding) => Line
  ): (tree: Tree) => TreeResult<Report, E, Repo>
} = dual(
  2,
  <Finding, E>(
    rule: Effect.Effect<ReadonlyArray<Finding>, E, Repo>,
    sentence: (finding: Finding) => Line
  ): ((tree: Tree) => TreeResult<Report, E, Repo>) =>
    (tree: Tree) =>
      inTree(
        tree,
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* repo.run("git", ["init", "-q"])
          const found = yield* rule
          return render(sentence)(found)
        })
      )
)

const perDraw = "export const List = () => <div ref={(node) => node?.focus()} />\n"
const byHand = 'export const isA = (x: { _tag: "A" } | { _tag: "B" }) => x._tag === "A"\n'
// Put together here, so the imports law does not read this file's fixture as its own import.
const fromBarrel = `import { Option } from ${'"effect"'}\nexport const none = Option.none()\n`
// Put together at run time, so this file holds no key-shaped string itself.
// The installed package the imports law judges an import against.
const installed: Tree = {
  "node_modules/effect/package.json": "{}",
  "node_modules/effect/dist/index.js": "",
  "node_modules/effect/dist/Option.js": "",
  "node_modules/effect/dist/Function.d.ts": ""
}
const keyShaped = `export const key = "sk-or-${Str.repeat(24)("a")}"\n`

describe("the scratchpad and the laws", () => {
  it.effect(
    "a ref made on each draw is refused in a package and in an experiment",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const run = law(refCallbacks(), RefCallbacksFinding.refCallbacksSentence)
      const inPackage = yield* run({ "packages/web/src/List.tsx": perDraw })
      const inExperiment = yield* run({ "scratchpad/experiments/idea/List.tsx": perDraw })
      expect(inPackage.failed).toBe(true)
      expect(inExperiment.failed).toBe(true)
      expect(A.some(printed(inExperiment), Str.includes("scratchpad/experiments/idea/List.tsx:1"))).toBe(true)
    })
  )

  it.effect(
    "a tag told apart by hand is refused in a package and in an experiment",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const run = law(tags(), TagsFinding.tagsSentence)
      const inPackage = yield* run({ "packages/web/src/Step.ts": byHand })
      const inExperiment = yield* run({
        "scratchpad/experiments/idea/Step.ts": byHand,
        "scratchpad/experiments/idea/test/Step.test.ts": byHand
      })
      expect(inPackage.failed).toBe(true)
      expect(A.some(printed(inExperiment), Str.includes("idea/Step.ts:1"))).toBe(true)
      expect(A.some(printed(inExperiment), Str.includes("idea/test/Step.test.ts:1"))).toBe(true)
    })
  )

  it.effect(
    "an import from the barrel is refused in a package and in an experiment, even when named",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const inPackage = yield* law(
        effectImports([], false),
        EffectImportsFinding.effectImportsSentence
      )({
        ...installed,
        "packages/web/src/a.ts": fromBarrel
      })
      const inExperiment = yield* law(
        effectImports([], false),
        EffectImportsFinding.effectImportsSentence
      )({
        ...installed,
        "scratchpad/experiments/idea/a.ts": fromBarrel
      })
      const named = yield* law(
        effectImports(["scratchpad/experiments/idea/a.ts"], false),
        EffectImportsFinding.effectImportsSentence
      )({ ...installed, "scratchpad/experiments/idea/a.ts": fromBarrel })
      expect(inPackage.failed).toBe(true)
      expect(inExperiment.failed).toBe(true)
      expect(named.failed).toBe(true)
      expect(A.some(printed(named), Str.includes("scratchpad"))).toBe(true)
    })
  )

  it.effect(
    "a key in an experiment is refused like any other",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* law(
        keys(),
        KeysFinding.keysSentence
      )({ "scratchpad/experiments/idea/Client.ts": keyShaped })
      expect(printed(report)).toEqual([
        "err: keys:check FAIL  a key-shaped string is in:",
        "err: scratchpad/experiments/idea/Client.ts:1"
      ])
    })
  )
})
