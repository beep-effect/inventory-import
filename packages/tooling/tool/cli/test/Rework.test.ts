/**
 * An invented first-parent history with independently reviewable changes inside and outside the observation window.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { docsRework } from "../src/commands/Docs/Rework.task.ts"
import { inTree, json } from "./support/tree.ts"

const steps = ([one, two]: readonly [string, string]) =>
  `---\ntype: Plan\n---\n| # | Step | Status |\n| --- | --- | --- |\n| 1 | Build | ${one} |\n| 2 | Extend | ${two} |\n`
const plan = "goals/forms/PLAN.md"
const fixture = {
  "agent-record.units.json": json({ Exploration: "exploration", Goal: "goal", Step: "step" }),
  "goals/forms/SPEC.md": "---\ntype: Goal\nstatus: active\n---\n",
  [plan]: steps(["todo", "todo"]),
  "unchanged.txt": "stable\n"
}

describe("thirty-day rework", () => {
  it.effect("traces each original line through first-parent history and excludes the planned next step", () =>
    inTree(
      fixture,
      Effect.gen(function* () {
        const repo = yield* Repo
        const write = (path: string) => (text: string) => repo.write(repo.join(repo.root, path), text)
        const git = (...args: Array<string>) => repo.run("git", args)
        yield* git("init", "-q", "-b", "main")
        yield* git("remote", "add", "origin", "https://github.com/octocat/example.git")
        const commit = Effect.fn("test.commit")(function* ([date, title]: readonly [string, string]): Effect.fn.Return<
          string,
          RepoError
        > {
          yield* git("add", ".")
          const timestamp = Str.includes("T")(date) ? date : date + "T12:00:00Z"
          const result = yield* repo.run(
            "git",
            [
              "-c",
              "user.name=Test",
              "-c",
              "user.email=test@example.test",
              "-c",
              "commit.gpgsign=false",
              "commit",
              "-qm",
              title
            ],
            { env: { GIT_AUTHOR_DATE: timestamp, GIT_COMMITTER_DATE: timestamp } }
          )
          expect(result.code).toBe(0)
          return yield* git("rev-parse", "HEAD").pipe(Effect.map((answer) => Str.trim(answer.stdout)))
        })
        yield* commit(["2026-01-01", "Plan two steps"])
        yield* write("validation.ts")("export const minimum = -1\n")
        const invalidMinimum = yield* commit(["2026-01-02", "Add minimum"])
        yield* write("fees.ts")("export const fee = 25\n")
        const invalidFee = yield* commit(["2026-01-02", "Add fee"])
        yield* write("label.ts")("export const label = 'OK'\n")
        const spelling = yield* commit(["2026-01-02", "Add label"])
        yield* write("limit.ts")("export const limit = 10\n")
        const limit = yield* commit(["2026-01-02", "Add limit"])
        yield* write("grace.ts")("export const grace = 4\n")
        const grace = yield* commit(["2026-01-02", "Add grace"])
        yield* write(plan)(steps(["done", "todo"]))
        yield* write("capacity.ts")("export const capacity = 1\n")
        const planned = yield* commit(["2026-01-02", "Implement step one"])
        yield* write("validation.ts")("export const minimum = 0\n")
        const negative = yield* commit(["2026-01-03", "Refuse negative counts"])
        yield* write("fees.ts")("export const fee = 0\n")
        const waived = yield* commit(["2026-01-04", "Correct the fee for free forms"])
        yield* write(plan)(steps(["done", "done"]))
        yield* write("capacity.ts")("export const capacity = 2\n")
        yield* commit(["2026-01-05", "Extend capacity in planned step two"])
        yield* write("label.ts")('export const label = "OK"\n')
        const style = yield* commit(["2026-01-06", "Apply quote convention without changing output"])
        yield* write("grace.ts")("export const grace = 5\n")
        const boundary = yield* commit(["2026-02-01T07:00:00-05:00", "Correct grace period on day thirty"])
        yield* write("limit.ts")("export const limit = 20\n")
        const late = yield* commit(["2026-02-02", "Adjust limit on day thirty-one"])
        yield* git("update-ref", "refs/remotes/origin/main", late)
        const enrollment = repo.join(repo.root, "enrollment.json")
        const repository = "octocat/example"
        yield* repo.write(
          enrollment,
          json({ person: "octocat", machine: "laptop", repositories: [{ repository, clones: [repo.root] }] })
        )
        const read = (merge: string) =>
          docsRework({ repository, enrollment, merge }).pipe(
            Effect.flatMap(S.decodeEffect(S.fromJsonString(S.Unknown)))
          )
        for (const [original, by] of [
          [invalidMinimum, negative],
          [invalidFee, waived],
          [spelling, style],
          [grace, boundary]
        ] as const) {
          const result = yield* read(original)
          expect(result).toMatchObject({ mark: "Reworked", rewrites: [{ by, merge: original, lines: 1 }] })
        }
        for (const original of [planned, limit]) {
          const result = yield* read(original)
          expect(result).toMatchObject({ mark: "NoReworkObserved", rewrites: [] })
        }
        const recent = yield* read(late)
        expect(recent).toMatchObject({ mark: "Unknown", rewrites: [] })
        const clean = yield* read(negative)
        expect(clean).toMatchObject({ mark: "NoReworkObserved", rewrites: [] })
      })
    )
  )
})
