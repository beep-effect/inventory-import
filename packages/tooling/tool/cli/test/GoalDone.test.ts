/**
 * `goals done <slug>`: a goal is complete when its SPEC is done with every acceptance box checked, its plan's steps are
 * each done or dropped and none of its pull requests is open; a fetch or a GitHub that fails is never a pass.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import { RepoError } from "../src/Cli.errors.ts"
import { toolAnswer } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import {
  goalDoneSentence,
  isGoalPullRequest,
  planLeft,
  pullRequestsLeft,
  specLeft,
  verdict
} from "../src/commands/Goals/GoalDone.rules.ts"
import { goalsDone } from "../src/commands/Goals/GoalDone.task.ts"
import { GitHub } from "../src/commands/Pr/GitHub.service.ts"
import { OpenPullRequest } from "../src/commands/Pr/Sources.schema.ts"
import { GitHubFixture, githubFixtureLayer } from "./support/pr.ts"
import { inTree, json, printed, repoRunLayer } from "./support/tree.ts"

const spec = (status: string) => (acceptance: ReadonlyArray<string>) =>
  A.join(
    [
      "---",
      "type: Goal",
      `status: ${status}`,
      "---",
      "",
      "# Forms",
      "",
      "## Acceptance",
      "",
      ...acceptance,
      "",
      "## Notes",
      "",
      "- [ ] Not an acceptance box",
      ""
    ],
    "\n"
  )

const plan = (statuses: ReadonlyArray<string>) =>
  A.join(
    [
      "---",
      "type: Plan",
      "---",
      "",
      "| Step | What | Status |",
      "| --- | --- | --- |",
      ...A.map(statuses, (status, index) => `| ${index + 1} | Step ${index + 1} | ${status} |`),
      ""
    ],
    "\n"
  )

const pull = (fields: {
  readonly number: number
  readonly head: string
  readonly title?: string
  readonly body?: string
}) =>
  OpenPullRequest.make({
    number: fields.number,
    title: fields.title ?? `Pull request ${fields.number}`,
    url: new URL(`https://github.com/example/repo/pull/${fields.number}`),
    body: fields.body ?? "",
    headRefName: fields.head
  })

/** What the command prints for findings, each line with its stream. */
const said = ({ slug, left }: { readonly slug: string; readonly left: Parameters<typeof verdict>[0] }) =>
  printed(render(goalDoneSentence(slug))(verdict(left)))

/** `said` for one goal. */
const saidOf = (slug: string) => (left: Parameters<typeof verdict>[0]) => said({ slug, left })

describe("goals done, the rules", () => {
  it("says complete when the SPEC is done, every box checked, every step settled and no pull request open", () => {
    const left = [
      ...specLeft(spec("done")(["- [x] Ships", "- [X] Is tested"])),
      ...planLeft(plan(["done", "dropped", "done [notes](history/2026-12-04-notes.md)"])),
      ...pullRequestsLeft({ slug: "forms", open: [pull({ number: 9, head: "other/lane" })] })
    ]
    expect(saidOf("forms")(left)).toEqual(["out: goals/forms: complete"])
    expect(render(goalDoneSentence("forms"))(verdict(left)).failed).toBe(false)
  })

  it("says a goal whose status is active is not complete", () => {
    const report = render(goalDoneSentence("forms"))(verdict(specLeft(spec("active")(["- [x] Ships"]))))
    expect(printed(report)).toEqual([
      "err: goals/forms/SPEC.md has the status active on main, not done",
      "err: goals/forms: not complete"
    ])
    expect(report.failed).toBe(true)
  })

  it("says a dropped goal was dropped", () => {
    expect(saidOf("forms")(specLeft(spec("dropped")(["- [x] Ships"])))).toEqual([
      "err: goals/forms was dropped (its SPEC's status is dropped), so it was never completed",
      "err: goals/forms: not complete"
    ])
  })

  it("names each unchecked acceptance box with its line, and reads no other section", () => {
    expect(saidOf("forms")(specLeft(spec("done")(["- [x] Ships", "- [ ] Is tested", "1. [ ] Is seen"])))).toEqual([
      "err: goals/forms/SPEC.md:11 is an unchecked acceptance box: - [ ] Is tested",
      "err: goals/forms/SPEC.md:12 is an unchecked acceptance box: 1. [ ] Is seen",
      "err: goals/forms: not complete"
    ])
  })

  it("ignores a checkbox inside a code fence", () => {
    expect(specLeft(spec("done")(["- [x] Ships", "```md", "- [ ] An example of a box", "```"]))).toEqual([])
  })

  it("names each step still todo or doing, from the step table only", () => {
    const text = plan(["done", "todo", "doing"]) + "\n| # | Other | Status |\n| --- | --- | --- |\n| 9 | x | todo |\n"
    expect(saidOf("forms")(planLeft(text))).toEqual([
      "err: goals/forms/PLAN.md:8 step 2 is todo, not done or dropped",
      "err: goals/forms/PLAN.md:9 step 3 is doing, not done or dropped",
      "err: goals/forms: not complete"
    ])
  })

  it("passes a plan with no step table", () => {
    expect(planLeft("---\ntype: Plan\n---\n\n| File | Status |\n| --- | --- |\n| a.ts | todo |\n")).toEqual([])
  })

  it("takes a pull request as the goal's by its branch, or by goals/<slug> in its title or body, and not goals/<slug>-two", () => {
    const ours = isGoalPullRequest("forms")
    const branch = (head: string) => ours({ headRefName: head, title: "", body: "" })
    expect(
      A.map(["forms/step-3", "goals/forms", "goals/forms/close", "goals/forms-two", "forms-two/step", "main"], branch)
    ).toEqual([true, true, true, false, false, false])
    const text = (written: { readonly title: string; readonly body: string }) =>
      ours({ headRefName: "lane", ...written })
    expect(text({ title: "docs: close goals/forms", body: "" })).toBe(true)
    expect(text({ title: "", body: "Step 7 of goals/forms#7." })).toBe(true)
    expect(text({ title: "", body: "See goals/forms" })).toBe(true)
    expect(text({ title: "goals/forms-two: step 1", body: "Builds on goals/forms-two." })).toBe(false)
  })

  it("names each open pull request of the goal by number, title and address", () => {
    const open = [
      pull({ number: 7, head: "forms/step-7", title: "feat: step 7" }),
      pull({ number: 8, head: "goals/forms-two" })
    ]
    expect(saidOf("forms")(pullRequestsLeft({ slug: "forms", open }))).toEqual([
      "err: pull request #7 is still open: feat: step 7 (https://github.com/example/repo/pull/7)",
      "err: goals/forms: not complete"
    ])
  })
})

/** A `git` that fetches as told and shows one goal's SPEC and PLAN as main holds them. */
const gitOf = (fetch: number) =>
  repoRunLayer((_, args) => {
    const answer = (said: { readonly code: number; readonly stdout: string; readonly stderr: string }) =>
      Effect.succeed(toolAnswer({ ...said, bytes: new TextEncoder().encode(said.stdout) }))
    if (args[0] === "fetch") return answer({ code: fetch, stdout: "", stderr: "fatal: unable to access the remote" })
    const main = "0123456789012345678901234567890123456789"
    if (args[0] === "rev-parse") return answer({ code: 0, stdout: main, stderr: "" })
    if (args[1] === `${main}:verification/criteria.json`)
      return answer({
        code: 0,
        stdout: json([
          {
            slug: "another",
            id: "another",
            acceptance: "Works",
            folder: "packages/domain",
            test: "test.ts",
            title: "works"
          }
        ]),
        stderr: ""
      })
    if (args[1] === `${main}:goals/forms/SPEC.md`)
      return answer({ code: 0, stdout: spec("done")(["- [x] Ships"]), stderr: "" })
    if (args[1] === `${main}:goals/forms/PLAN.md`) return answer({ code: 0, stdout: plan(["done"]), stderr: "" })
    return answer({ code: 128, stdout: "", stderr: "fatal: path does not exist" })
  })

/** The stand-in GitHub, unreachable when asked for its open pull requests. */
const unreachable = GitHubFixture.pipe(
  Effect.map((fixture) =>
    GitHub.of({
      ...fixture.service,
      openPullRequests: Effect.fail(RepoError.make({ path: "gh", message: "Reading the open pull requests failed" }))
    })
  ),
  Layer.effect(GitHub),
  Layer.provide(githubFixtureLayer)
)

/** What `goals done <slug>` prints over a `git` whose fetch exits as told and a GitHub that cannot be reached. */
const printedOver = (input: { readonly slug: string; readonly fetch: number }) =>
  gitOf(input.fetch).pipe(
    Layer.merge(unreachable),
    Layer.build,
    Effect.flatMap((context) =>
      goalsDone(input.slug).pipe(
        Effect.map((findings) => printed(render(goalDoneSentence(input.slug))(findings))),
        Effect.provideContext(context)
      )
    )
  )

describe("goals done, against main and GitHub", () => {
  it.effect("is not complete when GitHub cannot be asked", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const lines = yield* printedOver({ slug: "forms", fetch: 0 })
        expect(lines).toEqual([
          "err: could not ask GitHub for the goal's open pull requests: Reading the open pull requests failed",
          "err: goals/forms: not complete"
        ])
      })
    )
  )

  it.effect("is not complete when origin main cannot be fetched", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const lines = yield* printedOver({ slug: "forms", fetch: 1 })
        expect(lines).toEqual([
          "err: could not fetch origin main, so main cannot be read: fatal: unable to access the remote",
          "err: goals/forms: not complete"
        ])
      })
    )
  )

  it.effect("says a goal main does not hold is not on main", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const lines = yield* printedOver({ slug: "absent", fetch: 0 })
        expect(lines).toEqual([
          "err: goals/absent is not on main: origin/main holds no goals/absent/SPEC.md",
          "err: goals/absent: not complete"
        ])
      })
    )
  )
})
