/**
 * `runTool` runs a tool as its `package.json` line did (goals/root-scripts, step 4): an end of 0 passes, any other
 * code is a `ToolFailed` carrying it, which the entry does not report again.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import { assertExitSuccess } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { endingText } from "../src/Ending.rules.ts"
import { Repo } from "../src/Repo.service.ts"
import { ToolFailed, ToolRun } from "../src/Tool.schema.ts"
import { runTool, runTools } from "../src/Tool.task.ts"
import { tools } from "../src/Tools.data.ts"

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provideMerge(NodeServices.layer))

/** git, which is on the path and not installed at the root: its version ends 0, a word it does not know ends 1. */
const git = (args: ReadonlyArray<string>) => ToolRun.make({ tool: "git", args, folder: ".", env: {} })

describe("ToolFailed", () => {
  it("is said by the tool that failed, so the entry prints nothing more", () => {
    expect(endingText(Cause.fail(ToolFailed.make({ tool: "oxfmt", code: 1 })))).toEqual(O.none())
  })
})

describe("tools", () => {
  it("run what the root's lines ran", () => {
    expect(tools.formatCheck.args).toEqual(["--check"])
    expect(tools.sortImportsCheck.args).toEqual([
      "--disable-nested-config",
      "--deny-warnings",
      "-c",
      ".oxlintrc.sort-imports.jsonc",
      "."
    ])
    expect(tools.infraDev.env).toEqual({ ALCHEMY_TELEMETRY_DISABLED: "1" })
    expect(tools.scratchServe.folder).toBe("scratchpad")
  })
})

layer(here)("runTool", (it) => {
  it.effect(
    "passes on an end of 0, and fails with the tool's own code otherwise",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void, Repo | ChildProcessSpawner.ChildProcessSpawner> {
      const passed = yield* runTool(git(["--version"])).pipe(Effect.scoped, Effect.exit)
      assertExitSuccess(passed, undefined)
      const failed = yield* runTools([git(["--version"]), git(["no-such-git-command"])]).pipe(
        Effect.scoped,
        Effect.flip
      )
      expect(failed).toStrictEqual(ToolFailed.make({ tool: "git", code: 1 }))
    }),
    30_000
  )
})
