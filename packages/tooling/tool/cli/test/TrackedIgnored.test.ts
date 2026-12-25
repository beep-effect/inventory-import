/**
 * `laws tracked-ignored`: a tracked file that `.gitignore` names is refused, and the file named; an ignored file that
 * is not tracked is no file of git's.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { TrackedIgnoredFinding, trackedIgnored } from "../src/commands/Laws/TrackedIgnored.check.ts"
import { inTree, onMain, printed } from "./support/tree.ts"

const tree = {
  ".gitignore": "**/test/Encoded.types.test.ts\n",
  "packages/a/test/Encoded.types.test.ts": "export {}\n",
  "packages/a/src/index.ts": "export const a = 1\n"
}

describe("laws tracked-ignored", () => {
  it.effect(
    "holds a checkout whose ignored files git does not track",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        tree,
        Effect.gen(function* () {
          yield* onMain()
          const found = yield* trackedIgnored()
          return render(TrackedIgnoredFinding.trackedIgnoredSentence)(found)
        })
      )
      expect(report.failed).toBe(false)
      expect(printed(report)).toEqual([
        "out: tracked-ignored:check OK  no ignored file or reserved build output is tracked"
      ])
    })
  )

  it.effect.each([
    "packages/a/test/doc-examples/nested/Example.1.ts",
    "packages/a/test/Encoded.types.test.ts",
    "packages/a/.data/docs/model.json",
    ".data/docs/workspace.sha256",
    ".fallow/.gitignore",
    ".fallow/graph-cache.bin",
    ".fallow/cache/dupes-tokens-v36/.gitignore",
    "packages/a/.turbo/turbo-check.log",
    "apps/taxonomy/.generated/terms.public-index.json",
    "packages/patches/.mutants/results.json",
    "apps/a/node_modules/.mf/cf.json",
    "apps/a/node_modules/.tmp/tsconfig.app.tsbuildinfo",
    "apps/a/node_modules/.vite/deps/package.json",
    "apps/a/node_modules/.vite-temp/vite.config.mjs",
    "packages/a/node_modules/.vitest-cache/module.js",
    "packages/infra/.alchemy/log/run.json",
    "apps/a/.cloudflare/output/worker.js",
    "apps/a/.wrangler/deploy/config.json",
    "scratchpad/experiments/probe/.state/result.json",
    ".idea/workspace.xml",
    ".scratch/copy/package.json",
    ".agents/traits/traits.sqlite",
    ".agents/traits/traits.sqlite-wal",
    ".claude/settings.local.json",
    "packages/infra/env/op.env.local",
    "packages/infra/env/op.env.local.backup",
    "apps/a/.dev.vars",
    "apps/a/.dev.vars.backup"
  ])(
    "refuses the reserved output %s even without ignore rules",
    Effect.fnUntraced(function* (file): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        { ".gitignore": "", [file]: "" },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          const added = yield* repo.run("git", ["add", "-f", "--", file])
          expect(added.code).toBe(0)
          const found = yield* trackedIgnored()
          return render(TrackedIgnoredFinding.trackedIgnoredSentence)(found)
        })
      )
      expect(report.failed).toBe(true)
      expect(printed(report)[1]).toBe(`err:   ${file}`)
    })
  )

  it.effect(
    "holds the committed files beside the reserved paths, which the laws hash",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ".gitignore": "",
          "apps/a/.dev.vars.example": "KEY=\n",
          "packages/infra/env/op.env": "KEY=\n",
          ".claude/settings.json": "{}\n",
          "packages/a/node_modules/library/package.json": "{}\n"
        },
        Effect.gen(function* () {
          yield* onMain()
          const found = yield* trackedIgnored()
          return render(TrackedIgnoredFinding.trackedIgnoredSentence)(found)
        })
      )
      expect(printed(report)).toEqual([
        "out: tracked-ignored:check OK  no ignored file or reserved build output is tracked"
      ])
    })
  )

  it.effect(
    "refuses a file .gitignore names that was added anyway, and names it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        tree,
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.run("git", ["add", "-f", "packages/a/test/Encoded.types.test.ts"])
          const found = yield* trackedIgnored()
          return render(TrackedIgnoredFinding.trackedIgnoredSentence)(found)
        })
      )
      expect(report.failed).toBe(true)
      expect(printed(report)[0]).toContain(
        "tracked-ignored:check FAIL  an ignored file or reserved build output is tracked"
      )
      expect(printed(report)[0]).toContain("git rm --cached <file>")
      expect(printed(report)[1]).toBe("err:   packages/a/test/Encoded.types.test.ts")
    })
  )
})
