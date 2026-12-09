/**
 * `changes census`: the census of two commits.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"

import { censusLines } from "../src/commands/Changes/Changes.rules.ts"
import { LoggedCommit } from "../src/commands/Commits/Commits.schema.ts"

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
