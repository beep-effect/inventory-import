/**
 * The local execution of the PR workflow jobs. Every conditional check asks the same profile command as Actions.
 * Workflow fingerprints make a change in the hosted plan an explicit review of this projection.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { ProfileJob } from "../Check/CheckProfile.schema.ts"
import { recordVariable, recordedByVariable } from "../Check/CheckRecord.schema.ts"
import { CurrentRecording } from "../Check/CheckRecorder.service.ts"
import { tierTasks } from "../Check/CheckTier.schema.ts"
import type { PrePushProcessResult } from "./PrePushProcess.task.ts"
import { mustPrePushProcess, prePushProcess } from "./PrePushProcess.task.ts"

const workflows = [
  ["ci.yml", "b3cd5451b8366413c178f60599b0f7f68d95bec85c2e1ad8dc33c040b313f8c0"],
  ["deploy.yml", "aa84deec112730c44fa2f51871217bda6fed44c2d5d772855f4c4b4bcaa69cbe"],
  ["fallow.yml", "2e7dcf01e7ced2692d85a95b467e1bbaa6d3f61aa805bacad6e39f9bec52b30f"],
  ["proofs-nightly.yml", "0c041cecc6f428cd34c6f5c62ef8cae119e59119bb3d523d9148e77a4c18012f"],
  ["reference.yml", "efb6fd7848fba23468535c95a7eba4f8d78c640475132795991c954d87638721"]
] as const

/**
 * Refuses to claim CI coverage until the current workflows have been reviewed alongside the local plan.
 *
 * @category programs
 */
export const verifyPrePushWorkflows = Effect.fn("PrePush.verifyWorkflows")(function* (
  cwd: string
): Effect.fn.Return<void, PlatformError.PlatformError | RepoError, Repo | FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const repo = yield* Repo
  const dir = `${cwd}/.github/workflows`
  const entries = yield* fs.readDirectory(dir)
  const names = A.filter(entries, (name) => /\.ya?ml$/.test(name))
  const expectedNames = A.map(workflows, ([name]) => name)
  const extra = A.filter(names, (name) => !A.some(expectedNames, (expected) => expected === name))
  if (A.isReadonlyArrayNonEmpty(extra))
    return yield* RepoError.make({
      path: dir,
      message: `Review new workflow(s) in the publication plan: ${A.join(extra, ", ")}`
    })
  yield* Effect.forEach(
    workflows,
    Effect.fnUntraced(function* ([name, expected]: (typeof workflows)[number]): Effect.fn.Return<
      void,
      PlatformError.PlatformError | RepoError
    > {
      const path = `${dir}/${name}`
      const bytes = yield* fs.readFile(path)
      const actual = yield* repo.sha256(bytes)
      if (actual !== expected)
        return yield* RepoError.make({
          path,
          message: `Review ${name} against the publication plan and update its fingerprint before pushing.`
        })
    }),
    { concurrency: 1, discard: true }
  )
})

const turbo = (args: ReadonlyArray<string>) => ["x", "--no-install", "turbo", "run", ...args]
const beep = (...args: ReadonlyArray<string>) => ["run", "--silent", "beep", ...args]
const packageOptions = ["--summarize", "--continue", "--concurrency=2"]
// CI's halves start in separate checkouts. Reusing Vitest's timings here would reorder the second half.
const slowOptions = [...packageOptions, "--", "--no-cache"]
const oneWorker = { VITEST_MAX_WORKERS: "1" }
const twoWorkers = { VITEST_MAX_WORKERS: "2" }

/**
 * One local step selected for the candidate tree.
 *
 * @category models
 */
export interface PrePushStep {
  readonly name: string
  readonly args: ReadonlyArray<string>
  readonly env?: Readonly<Record<string, string>>
  readonly directory?: string
}

const root = {
  name: "CI root laws",
  args: beep("check", "laws", "--shard", "root", "--", "--concurrency=10"),
  env: oneWorker
}
const documentation = {
  name: "CI documentation laws",
  args: beep("check", "laws", "--shard", "documentation", "--", "--concurrency=2"),
  env: oneWorker
}

/**
 * Selects the actual PR jobs from the merge checkout. The workstation check uses the same isolated Turbo cache.
 *
 * @category programs
 */
export const prePushPlan = Effect.fn("PrePush.plan")(function* ({
  cwd,
  base
}: {
  readonly cwd: string
  readonly base: string
}): Effect.fn.Return<
  ReadonlyArray<PrePushStep>,
  RepoError | Config.ConfigError,
  ChildProcessSpawner.ChildProcessSpawner
> {
  const profile = Effect.fn("PrePush.profile")(function* (
    job: ProfileJob
  ): Effect.fn.Return<
    { readonly run: boolean; readonly documents: boolean },
    RepoError | Config.ConfigError,
    ChildProcessSpawner.ChildProcessSpawner
  > {
    const result = yield* mustPrePushProcess({ cwd, command: "bun", args: beep("check", "profile", job, base) })
    yield* Console.log(result)
    const lines = Str.split("\n")(result)
    if (!A.some(lines, (line) => line === "run=true" || line === "run=false"))
      return yield* RepoError.make({ path: job, message: "The CI profile did not return a selection" })
    return { run: !A.contains(lines, "run=false"), documents: A.contains(lines, "documents=true") }
  })
  const selected = yield* Effect.all(
    {
      rest: profile("rest"),
      web: profile("web"),
      slow: profile("slow"),
      reviewers: profile("two-reviewers"),
      prove: profile("prove"),
      verify: profile("verify"),
      fold: profile("fold"),
      reason: profile("reason"),
      fallow: profile("fallow"),
      preview: profile("preview")
    },
    { concurrency: 1 }
  )
  const remaining = A.filter(tierTasks("loop"), (task) => {
    if (task === "prove") return !selected.prove.run
    return selected.rest.documents || !A.contains(["check", "lint", "test"], task)
  })
  const rest = !selected.rest.documents
  const web = selected.web.run
  const groups: ReadonlyArray<readonly [boolean, ReadonlyArray<PrePushStep>]> = [
    [true, [documentation, root]],
    [
      rest,
      [
        {
          name: "CI packages (CLI and catalog domain)",
          args: beep(
            "check",
            "packages",
            "--",
            "--filter=@beep/repo-cli",
            "--filter=@inventory/catalog-domain",
            ...packageOptions
          ),
          env: oneWorker
        },
        {
          name: "CI packages (other workspaces)",
          args: beep(
            "check",
            "packages",
            "--",
            "--filter=!@inventory/catalog-web",
            "--filter=!@beep/repo-cli",
            "--filter=!@inventory/catalog-domain",
            ...packageOptions
          ),
          env: oneWorker
        }
      ]
    ],
    [
      web || rest,
      [
        {
          name: web ? "CI catalog web" : "Workstation check for catalog web",
          args: turbo(["check", "lint", "test", "--filter=@inventory/catalog-web", ...packageOptions]),
          env: oneWorker
        }
      ]
    ],
    [
      selected.slow.run,
      [
        {
          name: "CI slow tests (1/2)",
          args: turbo(["test:slow", "--filter=@inventory/app", ...slowOptions]),
          env: { ...twoWorkers, SLOW_SHARD: "1/2" }
        },
        {
          name: "CI slow tests (2/2)",
          args: turbo(["test:slow", ...slowOptions]),
          env: { ...twoWorkers, SLOW_SHARD: "2/2" }
        },
        { name: "CI data grid", args: ["run", "--cwd", "apps/inventory", "grid:keys"] }
      ]
    ],
    [
      selected.reviewers.run,
      [
        {
          name: "CI two reviewers",
          args: ["run", "--cwd", "apps/inventory", "two-reviewers", "--", "--expect", "chosen"]
        }
      ]
    ],
    [selected.prove.run, [{ name: "CI model proofs", args: turbo(["prove", "--concurrency=2", "--summarize"]) }]],
    [
      selected.verify.run,
      [
        {
          name: "CI model search",
          args: turbo(["verify", "--concurrency=2", "--summarize"]),
          env: { PROPERTY_RUNS: "short" }
        }
      ]
    ],
    [
      selected.fold.run,
      [
        { name: "CI model fold", args: turbo(["fold", "--concurrency=2", "--summarize"]) },
        { name: "CI model mutants", args: turbo(["mutants:sample", "--concurrency=2", "--summarize"]) }
      ]
    ],
    [
      selected.reason.run,
      [{ name: "CI vocabulary reasoner", args: turbo(["reason", "--filter=@inventory/ontology"]) }]
    ],
    [
      selected.fallow.run,
      [
        {
          name: "Fallow audit",
          args: ["x", "--no-install", "fallow", "--config", ".fallowrc.jsonc", "audit", "--changed-since", base]
        },
        { name: "Fallow security candidates (advisory findings)", args: beep("ci", "security", base) }
      ]
    ],
    [
      selected.preview.run,
      [
        {
          name: "Preview production bundle",
          args: turbo(["build", "--filter=@inventory/app", "--concurrency=2", "--summarize"])
        },
        {
          name: "Preview Wrangler bundle dry run",
          args: ["x", "--no-install", "wrangler", "deploy", "--dry-run", "--outdir", ".scratch/wrangler-preflight"],
          directory: "apps/inventory",
          env: { WRANGLER_SEND_METRICS: "false" }
        }
      ]
    ],
    [
      A.isReadonlyArrayNonEmpty(remaining),
      [
        {
          name: "Remaining workstation check tasks",
          args: turbo([...remaining, ...packageOptions]),
          env: oneWorker
        }
      ]
    ]
  ]
  yield* Console.log("HOSTED ONLY: Actions runner image, check aggregation, artifacts, and remote cache replay")
  if (selected.slow.run) yield* Console.log("HOSTED ONLY: live Have I Been Pwned request in test:live")
  if (selected.fallow.run) yield* Console.log("HOSTED ONLY: Fallow annotations and PR comments")
  if (selected.preview.run)
    yield* Console.log(
      "HOSTED ONLY: Actions email masking, Cloudflare credentials, state-backed Alchemy plan, database guard, deployment and preview access"
    )
  return A.flatMap(groups, ([selected, steps]) => (selected ? steps : []))
})

/**
 * Runs a selected check. Capture mode retains the diagnostic for comparison on the draft path.
 *
 * @category programs
 */
export const runPrePushStep = Effect.fn("PrePush.step")(function* ({
  cwd,
  step,
  capture = false
}: {
  readonly cwd: string
  readonly step: PrePushStep
  readonly capture?: boolean
}): Effect.fn.Return<
  PrePushProcessResult,
  RepoError | Config.ConfigError | PlatformError.PlatformError,
  ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem
> {
  const fs = yield* FileSystem.FileSystem
  // The hook owns its tree's record, so the step's child never records one of its own: it is told the recording
  // that measures it, or, when the push is not recorded (turned off, not given a recorder, or its start not
  // written), that recording is off; the child's stripped environment carries neither on its own.
  const recording = yield* CurrentRecording
  const recordedBy = O.match(recording, {
    onNone: () => ({ [recordVariable]: "0" }),
    onSome: ({ id }) => ({ [recordedByVariable]: id })
  })
  const home = `${cwd}/.scratch/preflight-home`
  yield* fs.makeDirectory(home, { recursive: true })
  yield* Console.log(`LOCAL ${step.name}: bun ${A.join(step.args, " ")}`)
  const answer = yield* prePushProcess({
    cwd: step.directory === undefined ? cwd : `${cwd}/${step.directory}`,
    command: "bun",
    args: step.args,
    env: { ...step.env, ...recordedBy, HOME: home },
    live: !capture
  })
  if (capture && Str.isNonEmpty(answer.stdout)) yield* Console.log(answer.stdout)
  if (capture && Str.isNonEmpty(answer.stderr)) yield* Console.error(answer.stderr)
  if (answer.code === 0) yield* Console.log(`PASS ${step.name}`)
  return answer
})
