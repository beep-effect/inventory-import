/**
 * `check packages` and `check laws` split `check:ci` between CI's `rest` and `laws` jobs (goals/ci-speed, step 12):
 * `check packages` runs the `ci` tier's package tasks and `check laws` every root task of `turbo.json`, which are the
 * two halves `check run --tier ci` runs together (goals/merge-conflicts, step 5), so the split drops none. The longest
 * laws `check laws` starts in a run of their own are laws too.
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
import { lawPackage, lawPackageDir, taskNameOf } from "../src/Turbo.schema.ts"
import { longestLaws, rootLaws } from "../src/commands/Check/CheckLaws.command.ts"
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
    "check:ci runs the ci tier and workspace ledger laws, with extraction scripts in each package",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const root = yield* repo.json(Manifest)(repo.join(repo.root, "package.json"))
      const own = yield* repo.json(Manifest)(repo.join(repo.root, lawPackageDir, "package.json"))
      expect(O.getOrElse(R.get(root.scripts, "check:ci"), () => "")).toMatch(/ check run --tier ci --$/)
      const laws = yield* rootLaws()
      expect(A.isReadonlyArrayNonEmpty(laws)).toBe(true)
      const atRoot = A.filter(laws, Str.startsWith("//#"))
      const inPackage = A.filter(laws, Str.startsWith(`${lawPackage}#`))
      const findings = [
        "doc-blocks:check",
        "doc-layout:check",
        "doc-links:check",
        "doc-overloads:check",
        "doc-tags:check"
      ]
      expect(A.filter(inPackage, Str.startsWith(`${lawPackage}#doc-`))).toEqual([`${lawPackage}#doc-ledgers:check`])
      expect(R.get(own.scripts, "doc-ledgers:check")).toEqual(O.some("beep-cli laws doc-ledgers"))
      expect(atRoot.length + inPackage.length).toBe(laws.length)
      for (const workspace of yield* repo.workspaces) {
        if (yield* repo.exists(repo.join(workspace.dir, "tsconfig.json"))) {
          expect(A.filter([...findings, "docs:model"], (task) => !R.has(workspace.manifest.scripts, task))).toEqual([])
        }
      }
      expect(inPackage).toContain(`${lawPackage}#words:check`)
      expect(inPackage).not.toContain(`${lawPackage}#test`)
      expect(A.filter(atRoot, (law) => !R.has(root.scripts, taskNameOf(law)))).toEqual([])
      expect(A.filter(inPackage, (law) => !R.has(own.scripts, taskNameOf(law)))).toEqual([])
    })
  )
  it.effect(
    "each of the longest laws, which check laws starts in a run of their own, is a law (goals/ci-speed, step 18)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const laws = yield* rootLaws()
      expect(A.filter(longestLaws, (law) => !A.contains(laws, law))).toEqual([])
    })
  )
})
