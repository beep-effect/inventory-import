/**
 * The root's `test`, `lint` and `build` keep their names and go through the check's runner (`check tests`, `check lint`,
 * `check build`), so each takes the host's widths; each still gives turbo exactly the tasks its line gave it, so nothing
 * is checked less.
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
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Manifest } from "../src/Repo.schema.ts"
import { Repo } from "../src/Repo.service.ts"
import { RootRun } from "../src/commands/Check/CheckTier.schema.ts"

describe("rootRunTasks", () => {
  it("gives turbo the tasks each root line ran before it went through the runner", () => {
    expect(RootRun.rootRunTasks("tests")).toEqual([
      "test",
      "test:second",
      "test:third",
      "prove",
      "verify",
      "test:slow",
      "test:slow:second",
      "test:live"
    ])
    expect(RootRun.rootRunTasks("lint")).toEqual([
      "lint",
      "@beep/repo-cli#cycles:check",
      "@beep/repo-cli#scratch-lint:check"
    ])
    expect(RootRun.rootRunTasks("build")).toEqual(["build"])
    expect(RootRun.literals).toEqual(["tests", "lint", "build"])
  })
})

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

layer(here)("on this repository", (it) => {
  it.effect(
    "the root's test, lint and build call the check's runner, and none calls turbo itself",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const root = yield* repo.json(Manifest)(repo.join(repo.root, "package.json"))
      const line = (name: string) => O.getOrElse(R.get(root.scripts, name), () => "")
      expect(A.map(["test", "lint", "build"], line)).toEqual([
        "bun packages/tooling/tool/cli/src/bin.main.ts check tests --",
        "bun packages/tooling/tool/cli/src/bin.main.ts check lint --",
        "bun packages/tooling/tool/cli/src/bin.main.ts check build --"
      ])
    })
  )
})
