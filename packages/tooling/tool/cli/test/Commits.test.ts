/**
 * A commit's vocabulary: each path's class, the change classes of its paths, a scope read through the alias table, a
 * log read through `LoggedCommits`, and the two trailers' values.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { expectTypeOf } from "vitest"

import { changeClassesOf, classOf, headerOf, placeOf, placeOfScope } from "../src/commands/Commits/Commits.rules.ts"
import {
  Advances,
  ChangeClass,
  ChangeClasses,
  GoalStep,
  LoggedCommits,
  PathClass
} from "../src/commands/Commits/Commits.schema.ts"

describe("the encoded sides", () => {
  it("writes out what ChangeClass and PathClass encode as", () => {
    expectTypeOf<ChangeClass.Encoded>().toEqualTypeOf<typeof ChangeClass.Encoded>()
    expectTypeOf<PathClass.Encoded>().toEqualTypeOf<typeof PathClass.Encoded>()
    expectTypeOf<ChangeClasses.Encoded>().toEqualTypeOf<typeof ChangeClasses.Encoded>()
    expectTypeOf<GoalStep.Encoded>().toEqualTypeOf<typeof GoalStep.Encoded>()
    expectTypeOf<Advances.Encoded>().toEqualTypeOf<typeof Advances.Encoded>()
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

describe("headerOf", () => {
  it("reads the type and the scope of a conventional header, and nothing of any other subject", () => {
    expect(headerOf("fix(catalog-domain): a rule")).toEqual(O.some(["fix", O.some("catalog-domain")]))
    expect(headerOf("docs: a page")).toEqual(O.some(["docs", O.none()]))
    expect(headerOf("Merge pull request #1 from a/b")).toEqual(O.none())
  })
})

describe("placeOf", () => {
  it("names the deepest workspace that holds a path, else its packet, else the repository", () => {
    const workspaces = [
      ["packages/catalog", "@inventory/catalog"],
      ["packages/catalog/domain", "@inventory/catalog-domain"]
    ] as const
    expect(placeOf({ path: "packages/catalog/domain/src/Item.rules.ts", workspaces })).toBe("catalog-domain")
    expect(placeOf({ path: "goals/commit-record/PLAN.md", workspaces })).toBe("goal:commit-record")
    expect(placeOf({ path: "scratchpad/grid/src/Grid.tsx", workspaces })).toBe("scratch")
    expect(placeOf({ path: ".github/workflows/ci.yml", workspaces })).toBe("repo")
  })
})

describe("ChangeClasses", () => {
  it("reads a trailer's names apart by commas and writes them back", () => {
    assertSome(S.decodeOption(ChangeClasses)(" logic,build , "), ["logic", "build"])
    assertSome(S.encodeOption(ChangeClasses)(["schema", "test"]), "schema, test")
  })

  it("refuses a name that is not a change class", () => {
    assertNone(S.decodeOption(ChangeClasses)("logic, feature"))
  })
})

describe("Advances", () => {
  it("reads a goal and its step, or the goal alone, and writes them back", () => {
    assertSome(
      O.map(S.decodeOption(Advances)("goals/commit-record#3b"), ({ goal, step }) => [goal, step] as const),
      ["commit-record", O.some("3b")]
    )
    assertSome(
      O.map(S.decodeOption(Advances)("goals/drizzle"), ({ step }) => step),
      O.none()
    )
    assertSome(
      O.flatMap(S.decodeOption(Advances)("goals/commit-record#3b"), S.encodeOption(Advances)),
      "goals/commit-record#3b"
    )
  })

  it("refuses a value that does not name a goal in that form", () => {
    assertNone(S.decodeOption(Advances)("drizzle"))
    assertNone(S.decodeOption(Advances)("goals/Drizzle#1"))
    assertNone(S.decodeOption(Advances)("goals/drizzle#step-one"))
  })
})
