/**
 * `check packages` and `check laws` split `check:ci` between CI's `rest` and `laws` jobs (goals/ci-speed, step 12):
 * each reads its half from the root's scripts, and the two halves together are every task `check:ci` names, so the
 * split drops none.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Manifest } from "../src/Repo.schema.ts"
import { Repo } from "../src/Repo.service.ts"
import { rootLaws } from "../src/commands/Check/CheckLaws.command.ts"
import { ciPackageTasks, packageTasksOf } from "../src/commands/Check/CheckPackages.command.ts"

describe("packageTasksOf", () => {
  it("keeps the words after turbo run that are neither a root law nor a flag", () => {
    expect(packageTasksOf("bun x.ts check run -- turbo run check lint //#keys:check test --continue")).toEqual([
      "check",
      "lint",
      "test"
    ])
  })
  it("is empty for a script with no turbo run", () => {
    expect(packageTasksOf("bun x.ts check changed")).toEqual([])
    expect(packageTasksOf("turbo")).toEqual([])
  })
})

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

layer(here)("on this repository", (it) => {
  it.effect(
    "the two halves are every task check:ci names, and no other",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const root = yield* repo.json(Manifest)(repo.join(repo.root, "package.json"))
      const script = O.getOrElse(R.get(root.scripts, "check:ci"), () => "")
      const words = A.filter(Str.split(/\s+/)(script), Str.isNonEmpty)
      const turbo = O.getOrElse(
        A.findFirstIndex(words, (word) => word === "turbo"),
        () => A.length(words)
      )
      // Every word after `turbo run` that is not a flag: what CI ran in one job before the split.
      const named = A.filter(A.drop(words, turbo + 2), (word) => !Str.startsWith("-")(word))
      const tasks = yield* ciPackageTasks()
      const laws = yield* rootLaws()
      expect(tasks).toEqual(["check", "lint", "test", "build"])
      expect(A.isReadonlyArrayNonEmpty(laws)).toBe(true)
      expect(A.sort(A.appendAll(tasks, laws), Str.Order)).toEqual(A.sort(named, Str.Order))
    })
  )
})
