/**
 * `laws registry-order`: the root's scripts and turbo.json's tasks in name order, and each name out of its place.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Scope from "effect/Scope"

import type { RepoError } from "../src/Cli.errors.ts"
import { render } from "../src/Report.schema.ts"
import { RegistryOrderFinding, registryOrder } from "../src/commands/Laws/RegistryOrder.check.ts"
import { inTree, json, printed } from "./support/tree.ts"

const report = Effect.map(registryOrder(), render(RegistryOrderFinding.registryOrderSentence))

const turbo = (tasks: ReadonlyArray<string>): string =>
  `{\n  "tasks": {\n${A.join(
    A.map(tasks, (task) => `    // ${task}, said\n    "${task}": {}`),
    ",\n"
  )}\n  }\n}\n`

describe("laws registry-order", () => {
  it.effect(
    "passes when both registries are in name order, a root task before a package task",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const found = yield* inTree(
        {
          "package.json": json({
            name: "root",
            workspaces: ["packages/*"],
            scripts: { check: "x", "docs:check": "y", test: "z" }
          }),
          "turbo.json": turbo(["//#docs:check", "//#keys:check", "check", "test"])
        },
        report
      )
      expect(printed(found)).toEqual([
        "out: registry-order:check OK  the scripts and turbo tasks of the root and of the tooling package are in name order"
      ])
    })
  )

  it.effect(
    "names each script and task that comes after one it sorts before",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const found = yield* inTree(
        {
          "package.json": json({ name: "root", workspaces: ["packages/*"], scripts: { test: "z", check: "x" } }),
          "turbo.json": turbo(["//#keys:check", "//#docs:check", "check"])
        },
        report
      )
      expect(found.failed).toBe(true)
      expect(printed(found)).toEqual([
        "err: registry-order:check FAIL  the scripts and turbo tasks of the root and of the tooling package are kept in name order, so two lanes' new lines meet nowhere:",
        "err:   package.json: check comes after test: move it up to where its name sorts",
        "err:   turbo.json: //#docs:check comes after //#keys:check: move it up to where its name sorts"
      ])
    })
  )
  it.effect(
    "holds the tooling package's scripts and tasks in name order too, where the laws are written",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const found = yield* inTree(
        {
          "package.json": json({ name: "root", workspaces: ["packages/*"], scripts: { check: "x" } }),
          "turbo.json": turbo(["check", "test"]),
          "packages/tooling/tool/cli/package.json": json({
            name: "@beep/repo-cli",
            scripts: { "words:check": "w", "docs:check": "d" }
          }),
          "packages/tooling/tool/cli/turbo.json": turbo(["keys:check", "docs:check", "test"])
        },
        report
      )
      expect(found.failed).toBe(true)
      expect(printed(found)).toEqual([
        "err: registry-order:check FAIL  the scripts and turbo tasks of the root and of the tooling package are kept in name order, so two lanes' new lines meet nowhere:",
        "err:   packages/tooling/tool/cli/package.json: docs:check comes after words:check: move it up to where its name sorts",
        "err:   packages/tooling/tool/cli/turbo.json: docs:check comes after keys:check: move it up to where its name sorts"
      ])
    })
  )
})
