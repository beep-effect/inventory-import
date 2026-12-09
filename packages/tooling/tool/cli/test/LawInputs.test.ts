/**
 * `laws law-inputs`: every law task names its inputs or is listed by name as reading the whole tree; a law task that
 * does neither, a listed one that names inputs and a listed name that is no law task are each refused.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as R from "effect/Record"
import * as Scope from "effect/Scope"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { WholeTreeLaw, wholeTreeReasons } from "../src/commands/Check/WholeTreeLaws.schema.ts"
import { LawInputsFinding, lawInputs } from "../src/commands/Laws/LawInputs.check.ts"
import { inTree, json, printed } from "./support/tree.ts"

const report = Effect.map(lawInputs(), render(LawInputsFinding.lawInputsSentence))

const own = "packages/tooling/tool/cli/turbo.json"

/** The whole-tree laws but `leftOut` as tasks that name nothing, as the tooling package declares them. */
const wholeTreeBut = (leftOut: ReadonlyArray<string>) =>
  R.fromEntries(
    A.map(
      A.filter(WholeTreeLaw.literals, (task) => !A.contains(leftOut, task)),
      (task) => [task, { cache: false }] as const
    )
  )

const wholeTree = wholeTreeBut([])

const refusal =
  "err: law-inputs:check FAIL  a law task names the files it reads in its turbo.json inputs, so a change that touches none of them can leave it out, or is listed by name as reading the whole tree (WholeTreeLaw, src/commands/Check/WholeTreeLaws.schema.ts):"

describe("laws law-inputs", () => {
  it.effect(
    "passes when every law task names its inputs or is listed, and counts the root's documentation task with them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const found = yield* inTree(
        {
          "package.json": json({ name: "root", workspaces: ["packages/*"] }),
          "turbo.json": json({
            tasks: {
              "@beep/repo-cli#doc-ledgers:check": { cache: false, inputs: ["src/**"] },
              test: {}
            }
          }),
          [own]: json({
            tasks: {
              ...wholeTree,
              test: {},
              "words:check": { cache: false, inputs: ["$TURBO_ROOT$/**/ledgers/words.json", "src/**"] }
            }
          })
        },
        report
      )
      expect(printed(found)).toEqual([
        `out: law-inputs:check OK  each of the ${A.length(WholeTreeLaw.literals) + 2} law tasks names the files it reads in its inputs, or is listed as reading the whole tree`
      ])
    })
  )

  it.effect(
    "refuses a law task with no inputs or an empty list, in the tooling package's file and the root's, but not a task the root shares",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const found = yield* inTree(
        {
          "package.json": json({ name: "root", workspaces: ["packages/*"] }),
          "turbo.json": json({
            tasks: { "@beep/repo-cli#doc-ledgers:check": { cache: false }, "//#keys:check": {}, test: {} }
          }),
          [own]: json({
            tasks: { ...wholeTree, test: {}, "switch:check": { cache: false }, "words:check": { inputs: [] } }
          })
        },
        report
      )
      expect(found.failed).toBe(true)
      expect(printed(found)).toEqual([
        refusal,
        `err:   turbo.json: @beep/repo-cli#doc-ledgers:check names no inputs: write the files it reads as its "inputs" (from the root as $TURBO_ROOT$/…, its own source as src/**), or, when any file of the tree can change its answer, add it to WholeTreeLaw with the reason`,
        `err:   turbo.json: //#keys:check names no inputs: write the files it reads as its "inputs" (from the root as $TURBO_ROOT$/…, its own source as src/**), or, when any file of the tree can change its answer, add it to WholeTreeLaw with the reason`,
        `err:   ${own}: switch:check names no inputs: write the files it reads as its "inputs" (from the root as $TURBO_ROOT$/…, its own source as src/**), or, when any file of the tree can change its answer, add it to WholeTreeLaw with the reason`,
        `err:   ${own}: words:check names no inputs: write the files it reads as its "inputs" (from the root as $TURBO_ROOT$/…, its own source as src/**), or, when any file of the tree can change its answer, add it to WholeTreeLaw with the reason`
      ])
    })
  )

  it.effect(
    "refuses a listed law that names inputs, and a listed name that is no law task",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const found = yield* inTree(
        {
          "package.json": json({ name: "root", workspaces: ["packages/*"] }),
          "turbo.json": json({ tasks: { test: {} } }),
          [own]: json({
            tasks: {
              ...wholeTreeBut(["tracked-ignored:check"]),
              "private-paths:check": { cache: false, inputs: ["src/**"] }
            }
          })
        },
        report
      )
      expect(found.failed).toBe(true)
      expect(printed(found)).toEqual([
        refusal,
        `err:   ${own}: private-paths:check names its inputs but is listed as reading the whole tree (${wholeTreeReasons["private-paths:check"]}): take it off WholeTreeLaw, or take its inputs out`,
        "err:   tracked-ignored:check is listed as reading the whole tree but is no law task: take it off WholeTreeLaw"
      ])
    })
  )
})

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

layer(here)("laws law-inputs on this repository", (it) => {
  it.effect(
    "passes: every law task of the root's turbo.json and the tooling package's names its inputs or is listed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const found = yield* lawInputs()
      expect(A.map(found, LawInputsFinding.guards.Clean)).toEqual([true])
    })
  )
})
