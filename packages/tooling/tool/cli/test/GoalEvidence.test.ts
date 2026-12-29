/**
 * Checked boxes on a real Git history. Only the remote push and its job are stand-ins.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { UnknownValue } from "@beep/schema/Wire"

import { Repo, toolAnswer } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { goalDoneSentence } from "../src/commands/Goals/GoalDone.rules.ts"
import { goalsDone } from "../src/commands/Goals/GoalDone.task.ts"
import type { GoalCriteria, GoalReceipts } from "../src/commands/Goals/GoalEvidence.schema.ts"
import { evidenceReport } from "../src/commands/Goals/GoalEvidence.task.ts"
import { githubFixtureLayer } from "./support/pr.ts"
import { committed, inGitTree, json, printed, repoRunLayer } from "./support/tree.ts"
import { evidence, pricing, registry, spec } from "./support/verification.ts"

const checked = "---\ntype: Goal\nstatus: done\n---\n## Acceptance\n\n- [x] Apply a price\n      change once.\n"
const claim: GoalCriteria.Encoded[number] = {
  slug: "price",
  id: "price-once",
  acceptance: "Apply a price change once.",
  folder: pricing,
  test: spec.recovery.test,
  title: spec.recovery.title,
  manual: { observer: "test operator", scope: "one retry", reference: "notes.md" }
}
const claims = "verification/criteria.json"
const fleetFile = ".github/workflows/fleet-ci.yml"
const tree = {
  ...evidence,
  [registry]: json([pricing]),
  [claims]: json([claim]),
  "goals/price/SPEC.md": checked,
  "goals/price/PLAN.md": "# Plan",
  "goals/old/SPEC.md": checked,
  "goals/old/PLAN.md": "# Plan"
}

const head = Effect.gen(function* () {
  const repo = yield* Repo
  return Str.trim((yield* repo.run("git", ["rev-parse", "HEAD"])).stdout)
})

const hosted = (source: string) => ({
  source,
  available: true,
  missingJobs: 0,
  documentsSince: A.empty<string>(),
  conclusion: "success",
  workflows: [{ path: `beep-effect/inventory-import/${fleetFile}@main`, sha: source }],
  jobs: [
    {
      id: 8,
      name: "Domain verification",
      head_sha: source,
      run_id: 7,
      run_attempt: 2,
      html_url: "https://github.com/example/repo/actions/runs/7/job/8",
      conclusion: "success",
      steps: [
        { name: "The main this run tested, ", conclusion: "success" },
        { name: "Check every domain", conclusion: "success" }
      ]
    }
  ]
})

const jobPages = (input: ReturnType<typeof hosted>) => {
  const total = input.jobs.length + input.missingJobs
  if (A.isReadonlyArrayEmpty(input.jobs)) return [json({ total_count: total, jobs: [] })]
  const pages = A.chunksOf(input.jobs, 100)
  return A.map(pages, (jobs) => json({ total_count: total, jobs }))
}

const githubOutput = (input: ReturnType<typeof hosted>) => {
  const workflow = {
    id: 7,
    head_sha: input.source,
    run_attempt: 2,
    head_branch: "main",
    event: "push",
    path: ".github/workflows/ci.yml",
    conclusion: input.conclusion
  }
  // Pushes after the checked one, newest first, whose plan left the domains out because documents alone changed.
  const later = A.map(input.documentsSince, (sha, index) => ({
    ...workflow,
    id: 100 + index,
    head_sha: sha,
    conclusion: "success"
  }))
  return (args: ReadonlyArray<string>) => {
    const skipping = A.findFirst(later, (run) =>
      A.contains(args, `repos/{owner}/{repo}/actions/runs/${run.id}/attempts/2/jobs?per_page=100`)
    )
    if (O.isSome(skipping)) {
      const { id, head_sha } = skipping.value
      const jobs = A.map(input.jobs, (job) => ({ ...job, run_id: id, head_sha, conclusion: "skipped", steps: [] }))
      return json({ total_count: jobs.length, jobs })
    }
    if (A.contains(args, "repos/{owner}/{repo}/actions/runs/7/attempts/2/jobs?per_page=100")) {
      const pages = jobPages(input)
      return A.join(A.contains(args, "--paginate") ? pages : A.take(pages, 1), "\n")
    }
    if (A.contains(args, "repos/{owner}/{repo}/actions/runs/7/attempts/2"))
      return json({ ...workflow, referenced_workflows: input.workflows })
    return json({ workflow_runs: [...later, workflow] })
  }
}

const main = (input: ReturnType<typeof hosted>) =>
  Effect.flatMap(Repo, (repo) => {
    const output = githubOutput(input)
    const runner = repoRunLayer((command, args, options) => {
      if (command === "git" && args[0] === "fetch")
        return repo.run("git", ["update-ref", "refs/remotes/origin/main", "HEAD"])
      if (command !== "gh") return repo.run(command, args, options)
      const stdout = output(args)
      return Effect.succeed(
        toolAnswer({
          code: input.available ? 0 : 1,
          stdout,
          stderr: "offline",
          bytes: new TextEncoder().encode(stdout)
        })
      )
    })
    return runner.pipe(Layer.merge(githubFixtureLayer), Layer.build)
  })

const verdictOf = (slug: string) =>
  Effect.fnUntraced(function* (input: ReturnType<typeof hosted>): Effect.fn.Return<string, never, Repo | Scope.Scope> {
    const context = yield* main(input)
    const findings = yield* Effect.provideContext(goalsDone(slug), context)
    return A.join(printed(render(goalDoneSentence(slug))(findings)), "\n")
  })

const currentRun = Effect.map(head, hosted)
const price = verdictOf("price")
const complete = "out: goals/price: complete"

it.effect("binds the Fleet job to the called workflow and rejects unrelated or ambiguous callers", () =>
  inGitTree(
    { ...tree, [fleetFile]: "original workflow" },
    Effect.gen(function* () {
      const repo = yield* Repo
      const original = yield* head
      yield* repo.write(repo.join(repo.root, fleetFile), "updated workflow")
      yield* committed("change the workflow used by Fleet")
      const run = yield* currentRun
      const job = yield* Effect.fromOption(A.head(run.jobs))
      const fleet = { ...job, name: "Fleet / Domain verification" }
      const valid = yield* price({ ...run, jobs: [fleet] })
      expect(valid).toBe(complete)
      const unrelated = yield* price({ ...run, jobs: [{ ...job, name: "Preview / Domain verification" }] })
      expect(unrelated).toContain("no unique Domain verification job")
      const duplicate = yield* price({ ...run, jobs: [fleet, { ...job, id: 9 }] })
      expect(duplicate).toContain("no unique Domain verification job")
      const absent = yield* price({ ...run, jobs: [fleet], workflows: [] })
      expect(absent).toContain("Fleet workflow")
      const workflows = A.map(run.workflows, (workflow) => ({ ...workflow, sha: original }))
      const changed = yield* price({ ...run, jobs: [fleet], workflows })
      expect(changed).toContain("Fleet workflow differs")
      yield* repo.write(repo.join(repo.root, "goals/old/PLAN.md"), "# Updated notes")
      yield* committed("leave the called workflow unchanged")
      const later = yield* head
      const unchanged = A.map(run.workflows, (workflow) => ({ ...workflow, sha: later }))
      const context = yield* main({ ...run, jobs: [fleet], workflows: unchanged })
      const report = yield* Effect.provideContext(evidenceReport("price"), context)
      const decoded = yield* UnknownValue.FromJson.decodeEffect(report)
      expect(decoded).toMatchObject([{ source: run.source, runner: expect.stringContaining(later), problems: [] }])
    })
  )
)

it.effect("checks every job page before accepting a unique domain result", () =>
  inGitTree(
    tree,
    Effect.gen(function* () {
      const run = yield* currentRun
      const job = yield* Effect.fromOption(A.head(run.jobs))
      const others = A.makeBy(100, (index) => ({ ...job, id: 1000 + index, name: "Other check" }))
      const duplicate = yield* price({ ...run, jobs: [job, ...others, { ...job, id: 9 }] })
      expect(duplicate).toContain("no unique Domain verification job")
      const secondPage = yield* price({ ...run, jobs: [...others, job] })
      expect(secondPage).toBe(complete)
      const truncated = yield* price({ ...run, missingJobs: 1 })
      expect(truncated).toContain("incomplete job listing")
      const repeated = yield* price({ ...run, jobs: [job, ...others, ...others] })
      expect(repeated).toContain("incomplete job listing")
    })
  )
)

it.effect("rejects a job from another attempt and a skipped full step with a successful namesake", () =>
  inGitTree(
    tree,
    Effect.gen(function* () {
      const run = yield* currentRun
      const padded = A.map(run.jobs, (job) => ({
        ...job,
        steps: [{ name: "Check every domain ", conclusion: "success" }]
      }))
      const paddedResult = yield* price({ ...run, jobs: padded })
      expect(paddedResult).toContain("did not pass")
      const earlier = A.map(run.jobs, (job) => ({ ...job, run_attempt: 1 }))
      const previousAttempt = yield* price({ ...run, jobs: earlier })
      expect(previousAttempt).toContain("no unique Domain verification job")
      const ambiguous = A.map(run.jobs, (job) => ({
        ...job,
        steps: [...job.steps, { name: "Check every domain", conclusion: "skipped" }]
      }))
      const duplicateSteps = yield* price({ ...run, jobs: ambiguous })
      expect(duplicateSteps).toContain("did not pass")
    })
  )
)

it.effect(
  "distinguishes a recorded run from a scoped manual observation and refuses missing, failed, unrelated and unavailable runs",
  () =>
    inGitTree(
      tree,
      Effect.gen(function* () {
        const source = yield* head
        const run = hosted(source)
        const context = yield* main(run)
        const report = yield* Effect.provideContext(evidenceReport("price"), context)
        const expected: Partial<GoalReceipts.Encoded[number]> = {
          criterion: claim,
          current: source,
          source,
          result: "success",
          runner: "GitHub Actions CI run 7 attempt 2",
          command: "bun run beep check verification",
          reference: "https://github.com/example/repo/actions/runs/7/job/8",
          problems: []
        }
        const decoded = yield* UnknownValue.FromJson.decodeEffect(report)
        expect(decoded).toMatchObject([
          {
            ...expected,
            tree: expect.stringMatching(/^[a-f0-9]{40}$/),
            closure: expect.stringMatching(/^[a-f0-9]{64}$/),
            inputs: expect.arrayContaining([
              { path: spec.recovery.test, blob: expect.stringMatching(/^[a-f0-9]{40}$/) }
            ])
          }
        ])
        const valid = yield* price(run)
        expect(valid).toBe(complete)
        const absent = yield* price({ ...run, jobs: [] })
        expect(absent).toContain("no unique Domain verification job")
        const failed = yield* price({ ...run, jobs: A.map(run.jobs, (job) => ({ ...job, conclusion: "failure" })) })
        expect(failed).toContain("did not pass")
        const unrelated = yield* price({
          ...run,
          jobs: A.map(run.jobs, (job) => ({ ...job, head_sha: Str.repeat(40)("a") }))
        })
        expect(unrelated).toContain("no unique Domain verification job")
        const skipped = yield* price({ ...run, jobs: A.map(run.jobs, (job) => ({ ...job, steps: [] })) })
        expect(skipped).toContain("did not pass")
        const offline = yield* price({ ...run, available: false })
        expect(offline).toContain("offline")
        const historical = yield* verdictOf("old")({ ...run, available: false })
        expect(historical).toBe("out: goals/old: complete")
      })
    )
)

it.effect(
  "retains a pass for unchanged inputs, invalidates it for code and tests, and repairs it after each rerun",
  () =>
    inGitTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        const initial = yield* currentRun
        yield* repo.write(repo.join(repo.root, "goals/old/PLAN.md"), "# Historical note")
        yield* committed("record an unrelated observation")
        const retained = yield* price(initial)
        expect(retained).toBe(complete)
        for (const path of [`${pricing}/src/Price.ts`, spec.recovery.test, "new-dependency", "goals/old/unknown.ts"]) {
          const before = yield* currentRun
          yield* repo.write(repo.join(repo.root, path), "changed")
          const workingTree = yield* price(before)
          expect(workingTree).toBe(complete)
          yield* committed(path)
          const stale = yield* price(before)
          expect(stale).toContain("stale inputs")
          const fresh = yield* Effect.flatMap(currentRun, price)
          expect(fresh).toBe(complete)
        }
        const last = yield* currentRun
        yield* repo.write(repo.join(repo.root, "goals/price/SPEC.md"), Str.replace("once", "twice")(checked))
        yield* committed("change a checked item")
        const changed = yield* price(last)
        expect(changed).toContain("acceptance item missing")
      })
    )
)

it.effect(
  "passes over a push of documents alone, whose plan left the domains out, and no other push without them",
  () =>
    inGitTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        const checkedRun = yield* currentRun
        for (const path of ["goals/price/PLAN.md", "explorations/pricing/BRIEF.md", "NOTES.md"]) {
          yield* repo.write(repo.join(repo.root, path), "# Notes")
          yield* committed(`write ${path}`)
        }
        const documents = yield* head
        const passedOver = yield* price({ ...checkedRun, documentsSince: [documents] })
        expect(passedOver).toBe(complete)
        const left = A.map(checkedRun.jobs, (job) => ({ ...job, conclusion: "skipped", steps: [] }))
        const none = yield* price({ ...checkedRun, documentsSince: [documents], jobs: left })
        expect(none).toContain("missing completed CI push on main that checked the domains")
        yield* repo.write(repo.join(repo.root, "new-dependency"), "changed")
        yield* committed("change more than documents")
        const code = yield* head
        const stale = yield* price({ ...checkedRun, documentsSince: [code, documents] })
        expect(stale).toContain("stale inputs")
      })
    )
)

it.effect("reports the domains left out of a push that did not pass", () =>
  inGitTree(
    tree,
    Effect.gen(function* () {
      const run = yield* currentRun
      const jobs = A.map(run.jobs, (job) => ({ ...job, conclusion: "skipped", steps: [] }))
      const red = yield* price({ ...run, conclusion: "failure", jobs })
      expect(red).toContain("did not pass (job skipped, 0 matching steps)")
    })
  )
)

it.effect("a different green test cannot discharge a claim and an incomplete manual observation cannot decode", () =>
  inGitTree(
    tree,
    Effect.gen(function* () {
      const repo = yield* Repo
      yield* repo.write(repo.join(repo.root, claims), json([{ ...claim, title: "another case" }]))
      yield* committed("name an unrelated test")
      const wrongTest = yield* Effect.flatMap(currentRun, price)
      expect(wrongTest).toContain("did not require")
      yield* repo.write(repo.join(repo.root, claims), json([{ ...claim, manual: { observer: "test operator" } }]))
      yield* committed("omit the observation scope")
      const incomplete = yield* Effect.flatMap(currentRun, price)
      expect(incomplete).toContain("not complete")
    })
  )
)
