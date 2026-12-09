/**
 * The CLI's fast tests are two sets of files, each its own Vitest project and turbo task (`test` and `test:second`,
 * vitest.config.ts), so CI runs them on two runners. A fast test file in neither set would run nowhere, and one in
 * both would run twice: each is held in exactly one here.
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

/** The sets whose globs take `file`, a path from the package. */
const setsOf = (file: string): ReadonlyArray<string> =>
  A.filter(R.keys(testSets), (name) => A.some(testSets[name], (glob) => globFits(glob)(file)))

layer(here)("the CLI's two sets of fast tests", (it) => {
  it("reads a file by the first letter of its name, and the doc blocks' examples as the first set's", () => {
    expect(setsOf("test/CiPlan.test.ts")).toEqual(["first"])
    expect(setsOf("test/doc-examples/commands/Check/CiPlan.rules.test.ts")).toEqual(["first"])
    expect(setsOf("test/PacketGoals.test.ts")).toEqual(["second"])
    expect(setsOf("test/lowercase.test.ts")).toEqual([])
  })

  it.effect(
    "holds every fast test file of the package in exactly one set, and leaves neither set empty",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const files = A.map(
        A.filter(
          yield* repo.tree(repo.join(repo.root, "packages/tooling/tool/cli/test")),
          (file) => Str.endsWith(".test.ts")(file) && !Str.endsWith(".slow.test.ts")(file)
        ),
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
