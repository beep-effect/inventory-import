/**
 * Decision outcomes are read from the committed enrolled tree using the existing choice interpretation.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { DecisionOutcome } from "@beep/agent-record-model/Outcome"

import { Repo } from "../src/Repo.service.ts"
import { decisionOutcomes } from "../src/commands/Docs/DecisionOutcomes.task.ts"
import { inTree, json } from "./support/tree.ts"

const agreed = "decisions/2026-12-03-agreed.md"
const legacy = "decisions/2026-12-03-legacy.md"
const open = "explorations/example/decisions/2026-12-03-open.md"
const against = "goals/example/decisions/2026-12-03-against.md"

const decision = (state: string) => (fields: string) => `---\ntype: Decision\nstate: ${state}\n${fields}---\n`

it.effect("emits agree, against and unknown once per decision from the enrolled main tip", () =>
  inTree(
    {
      [agreed]: decision("answered")("recommended: Fields\nanswer: Fields\n"),
      [legacy]: decision("answered")("") + "I chose as recommended.\n",
      [open]: decision("open")("recommended: Fields\n"),
      [against]: decision("superseded")("recommended: Fields\nanswer: Neither, a sentence\n"),
      "decisions/index.md": "# Index\n",
      "DECISIONS.md": "# A frozen log\n"
    },
    Effect.gen(function* () {
      const repo = yield* Repo
      const git = (...args: Array<string>) => repo.run("git", args)
      yield* git("init", "-q", "-b", "main")
      yield* git("remote", "add", "origin", "https://github.com/octocat/example.git")
      yield* git("add", ".")
      const committed = yield* git(
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.invalid",
        "-c",
        "commit.gpgsign=false",
        "commit",
        "-qm",
        "Decisions"
      )
      expect(committed.code).toBe(0)
      const head = yield* git("rev-parse", "HEAD")
      const through = Str.trim(head.stdout)
      yield* git("update-ref", "refs/remotes/origin/main", through)
      const enrollment = repo.join(repo.root, "enrollment.json")
      const repository = "octocat/example"
      yield* repo.write(
        enrollment,
        json({ person: "octocat", machine: "laptop", repositories: [{ repository, clones: [repo.root] }] })
      )
      yield* repo.write(repo.join(repo.root, agreed), decision("answered")("recommended: Fields\nanswer: Other\n"))
      const rows = yield* decisionOutcomes({ repository, enrollment })
      const decode = S.decodeEffect(S.fromJsonString(DecisionOutcome))
      const read = yield* Effect.forEach(rows, (row) => decode(row), { concurrency: 1 })
      expect(A.map(read, (row) => [row.decision, row.agreement])).toEqual([
        [agreed, "Agree"],
        [legacy, "Unknown"],
        [open, "Unknown"],
        [against, "Against"]
      ])
      expect(A.every(read, (row) => row.through === through && row.repository === repository)).toBe(true)
    })
  )
)
