import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { privatePaths, PrivatePathsFinding } from "../src/commands/Laws/PrivatePaths.check.ts"
import { inTree, printed } from "./support/tree.ts"

// git answers "every file git would commit", so the folder is made a repository first.
const inRepository = Effect.gen(function* () {
  const repo = yield* Repo
  yield* repo.run("git", ["init", "-q"])
  const found = yield* privatePaths()
  return render(PrivatePathsFinding.privatePathsSentence)(found)
})

// Put together at run time, so this file names no such path itself.
const home = (rest: string) => A.join(["", "home", "dana", rest], "/")
const refused =
  "err: private-paths:check FAIL  a private home path is named in the repository or a private folder in the scratchpad: write a path from the repository's root, or a placeholder, at:"

describe("laws private-paths", () => {
  it.effect(
    "passes paths from the repository's root and folders of the repository named .claude",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "scratchpad/experiments/idea/NOTE.md":
            "Read apps/inventory/src and .claude/agents; see /homepage and ~/Downloads.\n",
          "scratchpad/experiments/idea/Idea.ts": 'export const path = "./fixtures/home/rows.csv"\n'
        },
        inRepository
      )
      expect(printed(report)).toEqual([
        "out: private-paths:check OK  no private home path in the repository or private folder in the scratchpad"
      ])
    })
  )

  it.effect(
    "names the file and line of each home path and private folder, never the path",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "scratchpad/experiments/idea/Idea.ts": `export const one = 1\nexport const file = "${home("rows.csv")}"\n`,
          "scratchpad/experiments/idea/NOTE.md": A.join(
            [
              "# idea",
              `Copied from ${A.join(["", "Users", "dana", "Desktop"], "/")} and C:${A.join(["", "Users", "dana"], "\\\\")}.`,
              `Notes in ~/${".claude"}/projects and ${A.join([".config", "Claude"], "/")}.`,
              ""
            ],
            "\n"
          ),
          "docs/guide.md": `A copied path: ${home("a")}`,
          "packages/infra/test/LocalWorkerName.test.ts": `${A.join(["", "home", "ada"], "/")} and ${A.join(["", "home", "dana"], "/")}`,
          "packages/foundation/ui-system/ui/src/a.ts": `export const file = "${home("a")}"\n`
        },
        inRepository
      )
      expect(report.failed).toBe(true)
      expect(printed(report)).toEqual([
        refused,
        "err: docs/guide.md:1",
        "err: packages/foundation/ui-system/ui/src/a.ts:1",
        "err: packages/infra/test/LocalWorkerName.test.ts:1",
        "err: scratchpad/experiments/idea/Idea.ts:2",
        "err: scratchpad/experiments/idea/NOTE.md:2",
        "err: scratchpad/experiments/idea/NOTE.md:3"
      ])
      expect(A.some(printed(report), Str.includes("dana"))).toBe(false)
    })
  )
})

it.effect(
  "renders three real command failures under a synthetic home",
  () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        const fs = yield* FileSystem.FileSystem
        const home = yield* fs.makeTempDirectoryScoped({ prefix: "diagnostic home " })
        const root = repo.join(import.meta.dirname, "../../../../..")
        const env = {
          HOME: home,
          JAVA_HOME: repo.join(home, "absent-java"),
          XDG_CACHE_HOME: repo.join(home, "blocked-cache"),
          DEV_HTTPS_CERT: repo.join(home, "missing.pem"),
          DEV_HTTPS_KEY: repo.join(home, "missing-key.pem")
        }
        // A machine with Java 17 reaches the jar read, which fails before a download.
        yield* fs.writeFileString(env.XDG_CACHE_HOME, "")
        for (const [entry, args, expected] of [
          ["packages/tooling/tool/cli/src/bin.main.ts", ["laws", "private-paths"], "~ is not inside a repository"],
          ["apps/inventory/cli/src/bin.main.ts", ["dev", "https"], "~/missing.pem"],
          ["packages/ontology/src/bin.main.ts", ["reason"], "~/"]
        ] as const) {
          const answer = yield* repo.run("bun", [repo.join(root, entry), ...args], { cwd: home, env })
          expect(answer.code).toBe(1)
          const output = answer.stdout + answer.stderr
          expect(output).toContain(expected)
          expect(output).not.toContain(home)
          expect(output).not.toContain(root)
          expect(output).not.toMatch(/(?:^|[\s'(])\/(?:[a-zA-Z0-9_.-]+\/)+/m)
        }
      })
    ),
  30000
)
