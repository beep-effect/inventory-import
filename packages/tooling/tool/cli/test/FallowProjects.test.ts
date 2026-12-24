import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { FallowProjectsFinding, fallowProjects } from "../src/commands/Laws/FallowProjects.check.ts"
import { inTree, json, printed } from "./support/tree.ts"

// git answers "every file git would commit", so the folder is made a repository first.
const inRepository = Effect.gen(function* () {
  const repo = yield* Repo
  yield* repo.run("git", ["init", "-q"])
  const found = yield* fallowProjects()
  return render(FallowProjectsFinding.fallowProjectsSentence)(found)
})

// A config with comments and a trailing comma, as .fallowrc.jsonc is written.
const fallowrc = (projects: ReadonlyArray<string>) =>
  `// fallow's configuration\n{\n  "ignorePatterns": ["scratchpad/**"],\n  "typeAware": { "projects": ${json(projects)}, },\n}\n`

const tree = {
  "tsconfig.base.json": json({ compilerOptions: { strict: true } }),
  "tsconfig.json": `{\n  // Only the projects below.\n  "files": [],\n  "references": [{ "path": "./packages/a/tsconfig.test.json" }]\n}\n`,
  "packages/a/tsconfig.json": json({ extends: "../../tsconfig.base.json", include: ["src"] }),
  "packages/a/tsconfig.test.json": json({ extends: "./tsconfig.json", include: ["test"] }),
  "packages/a/tsconfig.base.json": json({ extends: "../../tsconfig.base.json" }),
  "packages/b/tsconfig.json": json({ files: ["src/index.ts"] }),
  "scratchpad/tsconfig.json": json({ include: ["**/*.ts"] })
}

describe("laws fallow-projects", () => {
  it.effect(
    "passes when every project that compiles files is named, leaving out profiles, references and ignored folders",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...tree,
          ".fallowrc.jsonc": fallowrc([
            "packages/a/tsconfig.json",
            "packages/a/tsconfig.test.json",
            "packages/b/tsconfig.json"
          ])
        },
        inRepository
      )
      expect(printed(report)).toEqual([
        "out: fallow-projects:check OK  the 3 TypeScript projects that compile files are each named in typeAware.projects of .fallowrc.jsonc"
      ])
    })
  )

  it.effect(
    "names a project that compiles files and is not listed, and a listed path that is no such project",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...tree,
          ".gitignore": "node_modules\n",
          "scratchpad/node_modules/x/tsconfig.json": json({ include: ["src"] }),
          ".fallowrc.jsonc": json({
            ignorePatterns: [],
            typeAware: {
              projects: [
                "packages/a/tsconfig.json",
                "packages/gone/tsconfig.json",
                "tsconfig.json",
                "scratchpad/tsconfig.json"
              ]
            }
          })
        },
        inRepository
      )
      expect(report.failed).toBe(true)
      expect(printed(report)).toEqual([
        "err: fallow-projects:check FAIL  typeAware.projects in .fallowrc.jsonc:",
        "err:   packages/a/tsconfig.test.json compiles files and is not named: add it, or the type-aware pass reports its files as no-project",
        "err:   packages/b/tsconfig.json compiles files and is not named: add it, or the type-aware pass reports its files as no-project",
        "err:   packages/gone/tsconfig.json is named and is no tsconfig git would commit that compiles files: take it out",
        "err:   tsconfig.json is named and is no tsconfig git would commit that compiles files: take it out"
      ])
    })
  )

  it.effect(
    "refuses an empty list, and reads a project in a folder nothing leaves out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree({ ...tree, ".fallowrc.jsonc": "{}\n" }, inRepository)
      expect(report.failed).toBe(true)
      expect(printed(report)).toHaveLength(5)
    })
  )
})
