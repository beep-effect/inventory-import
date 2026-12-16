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

import { Repo } from "../src/Repo.service.ts"
import { err, out } from "../src/Report.schema.ts"
import {
  advancesOfBranch,
  changeClassesOf,
  classOf,
  headerOf,
  matchesQuery,
  mergeParentRange,
  placeOf,
  placeOfScope,
  preparedMessage,
  queriedCommitOf,
  refusalsOf,
  reportOf,
  rollupOf,
  stepsOf,
  trailerLinesOf,
  withRolledUpTrailers
} from "../src/commands/Commits/Commits.rules.ts"
import {
  Advances,
  ChangeClass,
  ChangeClasses,
  CheckPlaces,
  CommitHeader,
  CommitRecord,
  ConventionalType,
  GoalPlan,
  GoalStep,
  LoggedCommits,
  MessagedCommit,
  MessagedCommits,
  PathClass,
  QueriedCommit,
  QueryFilter,
  RecordedCommit,
  RecordedCommits
} from "../src/commands/Commits/Commits.schema.ts"
import { notes, prepare, record } from "../src/commands/Commits/Commits.task.ts"
import { committed, inGitTree } from "./support/tree.ts"

describe("the encoded sides", () => {
  it("writes out what ChangeClass and PathClass encode as", () => {
    expectTypeOf<ChangeClass.Encoded>().toEqualTypeOf<typeof ChangeClass.Encoded>()
    expectTypeOf<PathClass.Encoded>().toEqualTypeOf<typeof PathClass.Encoded>()
    expectTypeOf<ChangeClasses.Encoded>().toEqualTypeOf<typeof ChangeClasses.Encoded>()
    expectTypeOf<GoalStep.Encoded>().toEqualTypeOf<typeof GoalStep.Encoded>()
    expectTypeOf<Advances.Encoded>().toEqualTypeOf<typeof Advances.Encoded>()
    expectTypeOf<ConventionalType.Encoded>().toEqualTypeOf<typeof ConventionalType.Encoded>()
    expectTypeOf<CommitHeader.Encoded>().toEqualTypeOf<typeof CommitHeader.Encoded>()
    expectTypeOf<MessagedCommit.Encoded>().toEqualTypeOf<typeof MessagedCommit.Encoded>()
    expectTypeOf<MessagedCommits.Encoded>().toEqualTypeOf<typeof MessagedCommits.Encoded>()
    expectTypeOf<GoalPlan.Encoded>().toEqualTypeOf<typeof GoalPlan.Encoded>()
    expectTypeOf<CheckPlaces.Encoded>().toEqualTypeOf<typeof CheckPlaces.Encoded>()
    expectTypeOf<RecordedCommit.Encoded>().toEqualTypeOf<typeof RecordedCommit.Encoded>()
    expectTypeOf<RecordedCommits.Encoded>().toEqualTypeOf<typeof RecordedCommits.Encoded>()
    expectTypeOf<QueriedCommit.Encoded>().toEqualTypeOf<typeof QueriedCommit.Encoded>()
    expectTypeOf<QueryFilter.Encoded>().toEqualTypeOf<typeof QueryFilter.Encoded>()
    expectTypeOf<CommitRecord.Encoded>().toEqualTypeOf<typeof CommitRecord.Encoded>()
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

describe("MessagedCommits", () => {
  it("reads each commit's message, its two trailers and the paths it changed", () => {
    const log =
      "\u001eaaa\u001ffix(catalog-domain): a rule\n\nChange-Class: logic\n\u001flogic\u001f\u001f\u0000\npackages/catalog/domain/src/Item.rules.ts\u0000docs/caf\u00e9.md\u0000"
    assertSome(
      O.map(S.decodeOption(MessagedCommits)(log), (commits) =>
        A.map(commits, ({ commit, changeClass, advances, paths }) => [commit, changeClass, advances, paths] as const)
      ),
      [["aaa", O.some("logic"), O.none(), ["packages/catalog/domain/src/Item.rules.ts", "docs/caf\u00e9.md"]]]
    )
  })
})

describe("stepsOf", () => {
  it("reads the steps a plan's table numbers, and no other row", () => {
    expect(stepsOf("| # | Step |\n| --- | --- |\n| 0 | One |\n| 3b | Two |\n- 4 is not a row\n")).toEqual(["0", "3b"])
  })
})

describe("refusalsOf", () => {
  const places = CheckPlaces.make({
    places: ["catalog-domain", "repo-cli", "scratch", "repo"],
    explorations: ["change-taxonomy"],
    goals: [GoalPlan.make({ slug: "commit-record", steps: ["0", "1", "2"] })]
  })
  const commitOf = (fields: { readonly changeClass?: string; readonly advances?: string }) =>
    MessagedCommit.make({
      commit: "aaa",
      message: "a message",
      changeClass: O.fromNullishOr(fields.changeClass),
      advances: O.fromNullishOr(fields.advances),
      paths: ["packages/tooling/tool/cli/src/commands/Commits/Commits.rules.ts"]
    })
  const headerOfParts = (parts: { readonly type: string; readonly scope?: string }) =>
    CommitHeader.make({ type: O.some(parts.type), scope: O.fromNullishOr(parts.scope), subject: "a subject" })

  it("passes a commit whose type, scope and trailers agree with what it changed", () => {
    expect(
      refusalsOf({
        commit: commitOf({ changeClass: "tooling, doc-comment", advances: "goals/commit-record#2" }),
        header: headerOfParts({ type: "feat", scope: "cli" }),
        places
      })
    ).toEqual([])
  })

  it("names the trailer a kind of change or a goal belongs in", () => {
    const said = refusalsOf({
      commit: commitOf({ changeClass: "tooling" }),
      header: headerOfParts({ type: "docs", scope: "ci" }),
      places
    })
    expect(said).toEqual(["the scope `ci` is a kind of change: leave it out, the Change-Class trailer says it"])
    expect(
      refusalsOf({
        commit: commitOf({ changeClass: "tooling" }),
        header: headerOfParts({ type: "fix", scope: "commit-record" }),
        places
      })
    ).toEqual(["the scope `commit-record` is a goal: write it as `Advances: goals/commit-record`"])
  })

  it("refuses an unknown type, a missing or wrong Change-Class and an Advances naming no step", () => {
    expect(
      refusalsOf({
        commit: commitOf({ advances: "goals/commit-record#9" }),
        header: CommitHeader.make({ type: O.some("feature"), scope: O.none(), subject: "a subject" }),
        places
      })
    ).toEqual([
      "the type `feature` is not one of feat, fix, docs, style, refactor, perf, test, build, ci, chore, revert",
      "no Change-Class trailer: write `Change-Class: tooling`",
      "the Advances trailer names step 9 of `commit-record`, which its plan does not number"
    ])
    expect(
      refusalsOf({
        commit: commitOf({ changeClass: "logic" }),
        header: headerOfParts({ type: "fix", scope: "nowhere" }),
        places
      })
    ).toEqual([
      "the scope `nowhere` names no workspace, packet, `scratch` or `repo`",
      "the Change-Class trailer says `logic`; the paths say `tooling`"
    ])
  })
})

describe("reportOf", () => {
  it("writes a heading naming the range, then each line the check printed, in a fenced block", () => {
    expect(
      reportOf({ range: "HEAD^1..HEAD^2", lines: [err("aaa fix(nowhere): a rule"), out("bbb fix: a rule: passes")] })
    ).toBe(
      "### Commit check, report only: HEAD^1..HEAD^2\n\n~~~\naaa fix(nowhere): a rule\nbbb fix: a rule: passes\n~~~\n"
    )
  })
})

describe("advancesOfBranch", () => {
  it("reads a goal slug from a <goal>/... branch and ignores any other branch", () => {
    const goals = ["commit-record", "check-selection"]
    assertSome(advancesOfBranch({ branch: "commit-record/step-4-prepare", goals }), "goals/commit-record")
    assertNone(advancesOfBranch({ branch: "feat/something", goals }))
    assertNone(advancesOfBranch({ branch: "main", goals }))
    assertNone(advancesOfBranch({ branch: "commit-record", goals }))
    assertNone(advancesOfBranch({ branch: "commit-record/", goals }))
  })
})

describe("preparedMessage", () => {
  it("adds Change-Class and Advances after a blank line on a subject-only message", () => {
    expect(
      preparedMessage({
        message: "feat(repo-cli): add prepare\n",
        classes: ["tooling", "test"],
        advances: O.some("goals/commit-record")
      })
    ).toBe("feat(repo-cli): add prepare\n\nChange-Class: tooling, test\nAdvances: goals/commit-record\n")
  })

  it("appends to an existing trailer block without inserting a blank line", () => {
    expect(
      preparedMessage({
        message: "feat(repo-cli): add prepare\n\nCo-Authored-By: Alice <alice@example.com>\n",
        classes: ["tooling"],
        advances: O.some("goals/commit-record")
      })
    ).toBe(
      "feat(repo-cli): add prepare\n\nCo-Authored-By: Alice <alice@example.com>\nChange-Class: tooling\nAdvances: goals/commit-record\n"
    )
  })

  it("places trailers before git's comment and scissors block in an interactive commit", () => {
    expect(
      preparedMessage({
        message: "\n# Please enter the commit message\n# On branch commit-record/step-4-prepare\n",
        classes: ["tooling"],
        advances: O.some("goals/commit-record")
      })
    ).toBe(
      "\n\nChange-Class: tooling\nAdvances: goals/commit-record\n\n# Please enter the commit message\n# On branch commit-record/step-4-prepare\n"
    )
  })

  it("leaves trailers already written by the author untouched", () => {
    const existing =
      "feat(repo-cli): add prepare\n\nChange-Class: tooling, doc-comment\nAdvances: goals/commit-record#4\n"
    expect(
      preparedMessage({
        message: existing,
        classes: ["tooling"],
        advances: O.some("goals/commit-record")
      })
    ).toBe(existing)
  })
})

describe("RecordedCommits", () => {
  it("reads each commit's day, subject, trailers and unquoted paths", () => {
    const log =
      "\u001eaaa\u001f2026-12-09\u001ffeat(cli): add query\u001ftooling\u001fgoals/commit-record#6\u001f\u0000\npackages/tooling/tool/cli/src/commands/Commits/Commits.task.ts\u0000"
    assertSome(
      O.map(S.decodeOption(RecordedCommits)(log), (commits) =>
        A.map(commits, ({ commit, day, subject, changeClass, advances, paths }) => [
          commit,
          day,
          subject,
          changeClass,
          advances,
          paths
        ])
      ),
      [
        [
          "aaa",
          "2026-12-09",
          "feat(cli): add query",
          O.some("tooling"),
          O.some("goals/commit-record#6"),
          ["packages/tooling/tool/cli/src/commands/Commits/Commits.task.ts"]
        ]
      ]
    )
  })
})

describe("queriedCommitOf and matchesQuery", () => {
  it("reads old history through the alias table and path rules, and keeps Change-Class trailers on new commits", () => {
    const oldCommit = queriedCommitOf(
      RecordedCommit.make({
        commit: "aaa",
        day: "2026-11-20",
        subject: "fix(cli): tighten schema",
        changeClass: O.none(),
        advances: O.none(),
        paths: ["packages/catalog/domain/src/Item/ItemText.schema.ts"]
      })
    )
    expect(oldCommit.type).toEqual(O.some("fix"))
    expect(oldCommit.scope).toEqual(O.some("repo-cli"))
    expect(oldCommit.classes).toEqual(["schema"])

    const newCommit = queriedCommitOf(
      RecordedCommit.make({
        commit: "bbb",
        day: "2026-12-09",
        subject: "feat(repo-cli): add query",
        changeClass: O.some("tooling, doc-comment"),
        advances: O.some("goals/commit-record#6"),
        paths: ["packages/tooling/tool/cli/src/commands/Commits/Commits.task.ts"]
      })
    )
    expect(newCommit.classes).toEqual(["tooling", "doc-comment"])
    expect(
      matchesQuery({
        commit: oldCommit,
        filter: QueryFilter.make({
          changeClass: O.some("schema"),
          scope: O.some("tool"),
          goal: O.none(),
          type: O.some("fix")
        })
      })
    ).toBe(true)
    expect(
      matchesQuery({
        commit: newCommit,
        filter: QueryFilter.make({
          changeClass: O.some("doc-comment"),
          scope: O.none(),
          goal: O.some("commit-record"),
          type: O.none()
        })
      })
    ).toBe(true)
    expect(
      matchesQuery({
        commit: newCommit,
        filter: QueryFilter.make({
          changeClass: O.none(),
          scope: O.none(),
          goal: O.some("goals/commit-record#4"),
          type: O.none()
        })
      })
    ).toBe(false)
  })
})

describe("rollupOf, mergeParentRange and withRolledUpTrailers", () => {
  it("rolls up Change-Class and Advances across a PR's branch commits, including missing trailers", () => {
    const rolled = rollupOf([
      RecordedCommit.make({
        commit: "c6b1033153",
        day: "2026-12-09",
        subject: "fix(repo-cli): lower complexity",
        changeClass: O.some("test, tooling"),
        advances: O.some("goals/commit-record#4"),
        paths: ["packages/tooling/tool/cli/test/Commits.test.ts"]
      }),
      RecordedCommit.make({
        commit: "1cb052d698",
        day: "2026-12-09",
        subject: "feat(repo-cli): add commits prepare",
        changeClass: O.some("packet, test, tooling, generated, build"),
        advances: O.some("goals/commit-record#4"),
        paths: ["lefthook.yml"]
      }),
      RecordedCommit.make({
        commit: "old1234567",
        day: "2026-11-20",
        subject: "fix(catalog-domain): legacy commit without trailers",
        changeClass: O.none(),
        advances: O.none(),
        paths: ["packages/catalog/domain/src/Item/ItemText.schema.ts"]
      })
    ])
    expect(rolled.classes).toEqual(["packet", "schema", "test", "tooling", "generated", "build"])
    expect(rolled.advances).toEqual(["goals/commit-record#4"])
    expect(trailerLinesOf(rolled)).toEqual([
      "Change-Class: packet, schema, test, tooling, generated, build",
      "Advances: goals/commit-record#4"
    ])
  })

  it("returns an empty record for empty commit lists or empty trailers without paths", () => {
    const empty = rollupOf([])
    expect(empty.classes).toEqual([])
    expect(empty.advances).toEqual([])
    expect(trailerLinesOf(empty)).toEqual([])
    expect(withRolledUpTrailers({ body: "Summary.\n", record: empty })).toBe("Summary.\n")
  })

  it("extracts p1..p2 from a two-parent merge and none for a single-parent or root commit", () => {
    assertSome(
      mergeParentRange("f21537e9e0943cb8 8b4d59f3dbbad026 c6b1033153e1711a\n"),
      "8b4d59f3dbbad026..c6b1033153e1711a"
    )
    assertNone(mergeParentRange("c6b1033153e1711a 1cb052d6980e5048\n"))
    assertNone(mergeParentRange("rootcommitonly\n"))
  })

  it("appends missing rolled-up trailers to a PR body without duplicating existing ones", () => {
    const record = CommitRecord.make({ classes: ["tooling", "test"], advances: ["goals/commit-record#5"] })
    expect(withRolledUpTrailers({ body: "## Summary\n\nBody.\n", record })).toBe(
      "## Summary\n\nBody.\n\nChange-Class: tooling, test\nAdvances: goals/commit-record#5\n"
    )
    const already = "## Summary\n\nChange-Class: tooling, doc-comment\nAdvances: goals/commit-record#5\n"
    expect(withRolledUpTrailers({ body: already, record })).toBe(already)
  })
})

describe("first-parent merge notes", () => {
  it.effect("fills a missing record once, prefers an existing note and falls back on malformed JSON", () =>
    inGitTree(
      { "docs/ui.md": "start" },
      Effect.gen(function* () {
        const repo = yield* Repo
        const git = (...args: Array<string>) => repo.run("git", args)
        yield* git("config", "user.name", "Test")
        yield* git("config", "user.email", "test@example.test")
        yield* git("config", "commit.gpgsign", "false")
        yield* repo.write(repo.join(repo.root, "docs/ui.md"), "change")
        yield* committed("docs(repo): change\n\nAdvances: goals/commit-record#7")
        yield* git("checkout", "main")
        yield* git("merge", "--no-ff", "-m", "merge", "work")
        const read = record({ commit: O.none(), trailers: true })
        const reconstructed = [out("Change-Class: docs"), out("Advances: goals/commit-record#7")]
        const before = yield* read
        expect(before).toEqual(reconstructed)
        const firstPass = yield* notes()
        expect(firstPass).toEqual([out("Recorded 1 merges in refs/notes/commit-record")])
        const replace = (value: string) => git("notes", "--ref=commit-record", "add", "-f", "-m", value, "HEAD")
        yield* replace('{"classes":["test"],"advances":[]}')
        const secondPass = yield* notes()
        expect(secondPass).toEqual([out("Recorded 0 merges in refs/notes/commit-record")])
        const stored = yield* read
        expect(stored).toEqual([out("Change-Class: test")])
        yield* replace("broken")
        const fallback = yield* read
        expect(fallback).toEqual(reconstructed)
      })
    )
  )
})

describe("commit message preparation in a fresh repository", () => {
  it.effect("reads the staged paths and goal branch when Git supplies a message", () =>
    inGitTree(
      { "goals/commit-record/PLAN.md": "plan", "docs/ui.md": "start" },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.run("git", ["checkout", "-qb", "commit-record/example"])
        yield* repo.write(repo.join(repo.root, "docs/ui.md"), "change")
        yield* repo.run("git", ["add", "docs/ui.md"])
        const file = repo.join(repo.root, ".git", "COMMIT_EDITMSG")
        yield* repo.write(file, "docs(repo): update the guide\n")
        yield* prepare({ file, source: O.some("message") })
        const message = yield* repo.text(file)
        expect(message).toContain("Change-Class: docs")
        expect(message).toContain("Advances: goals/commit-record")
      })
    )
  )
})
