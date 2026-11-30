/**
 * `check packages` and `check laws` split `check:ci` between CI's `rest` and `laws` jobs (goals/ci-speed, step 12):
 * `check packages` runs the `ci` tier's package tasks and `check laws` every root task of `turbo.json`, which are the
 * two halves `check run --tier ci` runs together (goals/merge-conflicts, step 5), so the split drops none.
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
import { tierTasks } from "../src/commands/Check/CheckTier.schema.ts"

describe("tierTasks", () => {
  it("gives CI's tier its four package tasks, and no root law", () => {
    expect(tierTasks("ci")).toEqual(["check", "lint", "test", "build"])
    expect(A.some(tierTasks("full"), Str.startsWith("//#"))).toBe(false)
  })
})

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

layer(here)("on this repository", (it) => {
  it.effect(
    "check:ci runs the ci tier, and the root laws are every root task, each with its script",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const root = yield* repo.json(Manifest)(repo.join(repo.root, "package.json"))
      expect(O.getOrElse(R.get(root.scripts, "check:ci"), () => "")).toMatch(/ check run --tier ci --$/)
      const laws = yield* rootLaws()
      expect(A.isReadonlyArrayNonEmpty(laws)).toBe(true)
      expect(A.filter(laws, (law) => !R.has(root.scripts, Str.slice(3)(law)))).toEqual([])
    })
  )
})
