/**
 * First-parent unit attribution in an enrolled synthetic repository.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Repo } from "../src/Repo.service.ts"
import { docsUnits } from "../src/commands/Docs/Units.task.ts"
import { inGitTree, json } from "./support/tree.ts"

const plan = "goals/forms/PLAN.md"
const first =
  "---\ntype: Plan\n---\n\n| # | Step | Status |\n| --- | --- | --- |\n| 6 | Start | done |\n| 7 | Verify | todo |\n"
const files = {
  "agent-record.units.json": json({ Exploration: "exploration", Goal: "goal", Step: "step" }),
  "explorations/intake/README.md": "---\ntype: Exploration\nstatus: open\n---\n",
  "goals/forms/SPEC.md": "---\ntype: Goal\nfrom: explorations/intake\nstatus: active\n---\n",
  [plan]: first
}

describe("units from committed documents", () => {
  it.effect("resolves packet origins, ignores unchanged step rows and uses committed evidence on replay", () =>
    inGitTree(
      files,
      Effect.gen(function* () {
        const repo = yield* Repo
        const git = (...args: Array<string>) => repo.run("git", args)
        yield* git("remote", "add", "origin", "https://github.com/octocat/example.git")
        yield* repo.write(repo.join(repo.root, plan), Str.replace(first, "Verify | todo", "Verify | done"))
        yield* git(
          "-c",
          "user.name=Test",
          "-c",
          "user.email=test@example.test",
          "-c",
          "commit.gpgsign=false",
          "commit",
          "-am",
          "Finish step seven"
        )
        yield* git("update-ref", "refs/remotes/origin/main", "HEAD")
        yield* repo.write(repo.join(repo.root, plan), "")
        const enrollment = repo.join(repo.root, "enrolled.json")
        const repository = "octocat/example"
        yield* repo.write(
          enrollment,
          json({ person: "octocat", machine: "laptop", repositories: [{ repository, clones: [repo.root] }] })
        )
        const read = docsUnits({ repository, enrollment, merge: O.none() })
        const output = yield* read
        const decoded = yield* S.decodeEffect(S.fromJsonString(S.Unknown))(output)
        expect(decoded).toMatchObject({
          repository,
          units: [
            { id: "explorations/intake", unitKind: "exploration" },
            { id: "goals/forms", parent: "explorations/intake", state: "active" },
            { id: "goals/forms#6", parent: "goals/forms", state: "done" },
            { id: "goals/forms#7", parent: "goals/forms", state: "done" }
          ],
          touched: ["goals/forms", "goals/forms#7"]
        })
        const again = yield* read
        expect(again).toBe(output)
        const root = yield* git("rev-parse", "main")
        const initial = yield* docsUnits({ repository, enrollment, merge: O.some(Str.trim(root.stdout)) }).pipe(
          Effect.flatMap(S.decodeEffect(S.fromJsonString(S.Unknown)))
        )
        expect(initial).toMatchObject({
          touched: ["explorations/intake", "goals/forms", "goals/forms#6", "goals/forms#7"]
        })

        // An unreachable commit and an uncommitted plan supply no step evidence.
        yield* git(
          "-c",
          "user.name=Test",
          "-c",
          "user.email=test@example.test",
          "-c",
          "commit.gpgsign=false",
          "commit",
          "--allow-empty",
          "-m",
          "No packet edits"
        )
        const next = yield* git("rev-parse", "HEAD")
        const outside = yield* docsUnits({ repository, enrollment, merge: O.some(Str.trim(next.stdout)) }).pipe(
          Effect.flip
        )
        expect(outside.message).toContain("outside first-parent main")
        yield* git("update-ref", "refs/remotes/origin/main", "HEAD")
        const untouched = yield* read.pipe(Effect.flatMap(S.decodeEffect(S.fromJsonString(S.Unknown))))
        expect(untouched).toMatchObject({ touched: [] })
        const refused = yield* docsUnits({ repository: "other/example", enrollment, merge: O.none() }).pipe(Effect.flip)
        expect(refused.message).toContain("outside enrollment")
      })
    )
  )
})
