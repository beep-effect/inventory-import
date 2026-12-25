/**
 * The CLI's fast tests are three sets of files, each its own Vitest project and turbo task (`test`, `test:second` and
 * `test:third`, vitest.config.ts), so CI can start them apart. The start-up test is a project of its own, which
 * `test:second` runs after its set. A fast test file in none of them would run nowhere, and one in two would run twice:
 * each is held in exactly one here.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { globFits } from "../src/commands/Laws/ModelInputs.check.ts"
import { testSets } from "../vitest.config.ts"

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

/** The sets that run `file`, a path from the package: one of their globs takes it and none leaves it out. */
const setsOf = (file: string): ReadonlyArray<string> => {
  const takes = (glob: string): boolean => globFits(glob)(file)
  return A.filter(
    R.keys(testSets),
    (name) => A.some(testSets[name].include, takes) && !A.some(testSets[name].exclude, takes)
  )
}

layer(here)("the CLI's three sets of fast tests", (it) => {
  it("reads a file by how its name starts: Doc in the second set, Pr, Re and the doc blocks' examples in the first, RunGuard in the third, the start-up alone", () => {
    for (const file of [
      "CiPlan",
      "DecisionsFrozen",
      "OxlintReport",
      "PrMerge",
      "Release",
      "doc-examples/commands/Check/CiPlan.rules"
    ])
      expect(setsOf(`test/${file}.test.ts`), file).toEqual(["first"])
    for (const file of ["DocStale", "DocsReadme", "DocumentationEdit", "PacketGoals", "Runner", "Words"])
      expect(setsOf(`test/${file}.test.ts`), file).toEqual(["second"])
    for (const file of ["Boundaries", "Glossary", "HostBudget.property", "RunGuard", "RunGuardHost"])
      expect(setsOf(`test/${file}.test.ts`), file).toEqual(["third"])
    expect(setsOf("test/Startup.test.ts")).toEqual(["startup"])
    expect(setsOf("test/lowercase.test.ts")).toEqual([])
  })

  it.effect(
    "holds every fast test file of the package in exactly one set, and leaves no set empty",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const tree = yield* repo.tree(repo.join(repo.root, "packages/tooling/tool/cli/test"))
      const files = A.map(
        A.filter(tree, (file) => Str.endsWith(".test.ts")(file) && !Str.endsWith(".slow.test.ts")(file)),
        (file) => `test/${file}`
      )
      const said = (file: string) => {
        const sets = setsOf(file)
        return A.isReadonlyArrayEmpty(sets) ? `${file}: no set` : `${file}: ${A.join(sets, ", ")}`
      }
      const misplaced = A.filter(files, (file) => A.length(setsOf(file)) !== 1)
      expect(A.map(misplaced, said)).toEqual([])
      for (const name of R.keys(testSets)) {
        expect(
          A.some(files, (file) => A.contains(setsOf(file), name)),
          name
        ).toBe(true)
      }
    })
  )
})
