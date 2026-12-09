/**
 * `changes census`: each path's class, a log read through `LoggedCommits`, and the census of two commits.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { expectTypeOf } from "vitest"

import { censusLines, changeClassesOf, classOf, placeOfScope } from "../src/commands/Changes/Changes.rules.ts"
import { ChangeClass, LoggedCommit, LoggedCommits, PathClass } from "../src/commands/Changes/Changes.schema.ts"

describe("the encoded sides", () => {
  it("writes out what ChangeClass and PathClass encode as", () => {
    expectTypeOf<ChangeClass.Encoded>().toEqualTypeOf<typeof ChangeClass.Encoded>()
    expectTypeOf<PathClass.Encoded>().toEqualTypeOf<typeof PathClass.Encoded>()
  })
})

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

describe("changeClassesOf", () => {
  it("gives a commit's paths their change classes, each once, in ChangeClass's order", () => {
    expect(
      changeClassesOf([
        "bun.lock",
        ".github/workflows/ci.yml",
        "packages/catalog/domain/src/Item/Item.rules.ts",
        "CLAUDE.md"
      ])
    ).toEqual(["guidance", "logic", "build"])
    expect(changeClassesOf(["scratchpad/data-table/src/Grid.tsx"])).toEqual(["scratch"])
  })
})

describe("placeOfScope", () => {
  it("reads a synonym through the alias table and leaves any other scope as written", () => {
    expect(placeOfScope("cli")).toBe("repo-cli")
    expect(placeOfScope("tooling")).toBe("repo-cli")
    expect(placeOfScope("inventory")).toBe("app")
    expect(placeOfScope("scratchpad")).toBe("scratch")
    expect(placeOfScope("catalog-domain")).toBe("catalog-domain")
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
    expect(text).toContain("a place the commit touched 2, its family 0, a kind of change 0, a goal 0, neither 0")
    expect(text).toContain("change classes, commits touching each: decision 0")
  })
})
