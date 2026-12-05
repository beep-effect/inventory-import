/**
 * `changes census`: each path's class, a log read through `LoggedCommits`, and the census of two commits.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { censusLines, classOf } from "../src/commands/Changes/Changes.rules.ts"
import { LoggedCommit, LoggedCommits } from "../src/commands/Changes/Changes.schema.ts"

describe("classOf", () => {
  it("gives each path the first class that fits", () => {
    expect(classOf("explorations/identity/decisions/2026-12-03-one-composer.md")).toBe("Decision")
    expect(classOf("goals/drizzle/PLAN.md")).toBe("Packet")
    expect(classOf("CLAUDE.md")).toBe("Agent")
    expect(classOf("docs/commands.md")).toBe("Generated")
    expect(classOf("docs/ui.md")).toBe("Docs")
    expect(classOf("scratchpad/data-table/src/Grid.tsx")).toBe("Scratch")
    expect(classOf(".github/workflows/ci.yml")).toBe("Ci")
    expect(classOf("bun.lock")).toBe("Dependency")
    expect(classOf("turbo.json")).toBe("Config")
    expect(classOf("apps/inventory/migrations/0001_items.sql")).toBe("Migration")
    expect(classOf("packages/catalog/web/test/Review.screen.test.tsx")).toBe("Test")
    expect(classOf("packages/catalog/web/src/Review.screen.tsx")).toBe("Ui")
    expect(classOf("packages/catalog/domain/src/Item/ItemText.schema.ts")).toBe("Schema")
    expect(classOf("packages/tooling/tool/cli/src/Groups.command.ts")).toBe("Tooling")
    expect(classOf("packages/catalog/domain/src/Item/Item.rules.ts")).toBe("Source")
    expect(classOf("apps/inventory/public/samples/messy.xlsx")).toBe("Other")
  })
})

describe("LoggedCommits", () => {
  it.effect(
    "reads each record of a log with the paths it changed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const commits = yield* S.decodeEffect(LoggedCommits)(
        "\u001eaaa\t2026-12-05\tdocs: a decision\n\nexplorations/x/decisions/2026-12-05-y.md\n\u001ebbb\t2026-12-05\tfix(catalog-domain): a rule\n\npackages/catalog/domain/src/Item/Item.rules.ts\npackages/catalog/domain/test/Item.test.ts\n"
      )
      expect(A.map(commits, (commit) => commit.commit)).toEqual(["aaa", "bbb"])
      expect(A.map(commits, (commit) => A.length(commit.paths))).toEqual([1, 2])
    })
  )
})

describe("censusLines", () => {
  it("counts the classes, the docs commits that touch code and the scopes that name a place", () => {
    const lines = censusLines({
      at: "main",
      commits: [
        LoggedCommit.make({
          commit: "aaa",
          day: "2026-12-05",
          subject: "docs(cli): a doc block",
          paths: ["packages/tooling/tool/cli/src/Groups.command.ts"]
        }),
        LoggedCommit.make({
          commit: "bbb",
          day: "2026-12-05",
          subject: "fix(catalog-domain): a rule",
          paths: ["packages/catalog/domain/src/Item/Item.rules.ts", "packages/catalog/domain/test/Item.test.ts"]
        })
      ],
      workspaces: [
        ["packages/catalog/domain", "@inventory/catalog-domain"],
        ["packages/tooling/tool/cli", "@beep/repo-cli"]
      ]
    })
    const text = A.join(
      A.map(lines, (line) => line.text),
      "\n"
    )
    expect(text).toContain("2 commits that changed a file")
    expect(text).toContain("docs commits that touch code: 1 of 1")
    expect(text).toContain("a place the commit touched 1, its family 0, neither 1")
  })
})
