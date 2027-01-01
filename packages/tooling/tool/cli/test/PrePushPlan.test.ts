/**
 * The pre-push hook among the host's check runs (`PrePushPlan.task.ts`, `PrePush.task.ts`): every turbo step goes
 * through the check's runner with ceilings in place of exact widths, and checks every task it checked before; a step
 * runs with the clone's home, the push's budget file and run, the shell's shared turbo cache read only, and nothing
 * else of the shell's; each step and the push's receipt say how many tasks were replayed; its first line says
 * where it is counted; a push joins the host once; a step's runner inside the push's recording records nothing and
 * samples nothing of its own, and counts as the push; and the draft path still refuses a failing step by name.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type { PlatformError } from "effect/PlatformError"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import type * as CliError from "effect/cli/CliError"
import * as Command from "effect/cli/Command"

import { vi } from "vitest"

import { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { checkRunCommand } from "../src/commands/Check/Check.command.ts"
import type { LocalStage } from "../src/commands/Check/CheckChanged.schema.ts"
import { ChangeRead, ProfilePackage } from "../src/commands/Check/CheckProfile.schema.ts"
import { RunSubject, TurboCounts } from "../src/commands/Check/CheckRecord.schema.ts"
import { CheckRecorder } from "../src/commands/Check/CheckRecorder.service.ts"
import type { CheckRunFailed } from "../src/commands/Check/CheckSummary.schema.ts"
import { CheckFinding, FixLine } from "../src/commands/Check/CheckSummary.schema.ts"
import { checkSentence } from "../src/commands/Check/CheckSummary.task.ts"
import { CheckTier } from "../src/commands/Check/CheckTier.schema.ts"
import { Allocation, CiPlan, LeftOut, LeftOutReason, PartitionWork } from "../src/commands/Check/CiPartition.schema.ts"
import { partitions } from "../src/commands/Check/CiPartitions.data.ts"
import { packageFilters, planFor, planLines } from "../src/commands/Check/CiPlan.rules.ts"
import {
  Ceilings,
  HostBudgetFile,
  HostReadings,
  HostRun,
  PushHost,
  Width,
  ceilingsEnv,
  runWidths
} from "../src/commands/Check/HostBudget.schema.ts"
import { ExpectedPeak, HostBudget } from "../src/commands/Check/HostBudget.service.ts"
import { ProcessMeter } from "../src/commands/Check/ProcessMeter.service.ts"
import { checkGreenSteps, draftVerdict } from "../src/commands/Ci/PrePush.task.ts"
import { PushCache, pushCacheOf, pushReplayLine, stepReplayLine } from "../src/commands/Ci/PrePushCache.schema.ts"
import type { PrePushStep } from "../src/commands/Ci/PrePushPlan.task.ts"
import {
  CurrentPush,
  asPush,
  prePushCache,
  prePushPlan,
  prePushStepEnv,
  prePushStepLine,
  prepareStepCache,
  runPrePushStep
} from "../src/commands/Ci/PrePushPlan.task.ts"
import { endedLine, heldMemory, startedLine } from "./support/checkRecord.ts"
import { consoleMark, linesSince } from "./support/console.ts"
import { planLine } from "./support/plan.ts"
import { withEnv } from "./support/pr.ts"
import { meminfoText, tableInMemory } from "./support/proc.ts"
import { inTree, json } from "./support/tree.ts"

/** What a test here may fail with: the repository, a variable, the platform. */
type Failure = RepoError | Config.ConfigError | PlatformError | S.SchemaError | CheckRunFailed | CliError.CliError

/**
 * The plan a push makes when every CI profile selects its job, the documents' selection as `documents` says: CI's
 * plan allocates every partition, but the package checks a documents-only change leaves out.
 */
const planWith = Effect.fn("planWith")(function* ({
  documents,
  stage
}: {
  readonly documents: boolean
  readonly stage: LocalStage
}): Effect.fn.Return<ReadonlyArray<PrePushStep>, RepoError | Config.ConfigError | PlatformError> {
  const ids = A.map(partitions, (partition) => partition.id)
  const plan = yield* planLine({
    allocated: documents
      ? A.filter(
          ids,
          (id) =>
            !A.contains(
              [
                "rest-longest",
                "rest-catalog-domain",
                "rest-drivers",
                "rest-modeling-heavy",
                "rest-modeling",
                "rest-others",
                "rest-short",
                "rest-docs",
                "rest-app",
                "rest-app-companions",
                "rest-agent-record"
              ],
              id
            )
        )
      : ids,
    reason: LeftOutReason.cases.DocumentsOnly.make({ files: 1 })
  })
  return yield* inTree(
    {
      // A stand-in bun answers only `ci plan` with the plan the test names, failing if `check profile` is asked.
      "bin/bun": '#!/bin/sh\n[ "$4" = "ci" ] && [ "$5" = "plan" ] || exit 1\ncat profile.txt\n',
      "profile.txt": `${plan}\n`
    },
    Effect.gen(function* () {
      const repo = yield* Repo
      const fs = yield* FileSystem.FileSystem
      yield* fs.chmod(repo.join(repo.root, "bin/bun"), 0o755)
      return yield* prePushPlan({ cwd: repo.root, base: "0123abc", stage }).pipe(
        withEnv({ PATH: `${repo.join(repo.root, "bin")}:/usr/bin:/bin` })
      )
    })
  )
})

/** What a step checks, without its widths: the words after `turbo` (or after `beep` for a check command). */
const checkedWords = (args: ReadonlyArray<string>): ReadonlyArray<string> => {
  const from = A.findFirstIndex(args, (arg) => arg === "turbo").pipe(
    O.orElse(() => A.findFirstIndex(args, (arg) => arg === "beep")),
    O.getOrElse(() => -1)
  )
  const words = A.filter(A.drop(args, from + 1), (arg) => !Str.startsWith("--concurrency")(arg))
  return O.contains(A.last(words), "--") ? A.dropRight(words, 1) : words
}

/** A step as the comparison reads it: its name, what it checks and its variables but the widths. */
const checked = (step: PrePushStep) => ({
  name: step.name,
  words: checkedWords(step.args),
  env: R.remove(step.env ?? {}, "VITEST_MAX_WORKERS")
})

/**
 * The laws of today's plan, word for word: each half runs the law partitions CI's plan allocates it, the root's nine
 * and the documentation's one.
 */
const todaysLaws: ReadonlyArray<PrePushStep> = [
  {
    name: "CI documentation laws",
    args: [
      "run",
      "--silent",
      "beep",
      "check",
      "laws",
      "--shard",
      "documentation",
      "--part",
      "laws-documentation",
      "--",
      "--concurrency=2"
    ],
    env: R.singleton("VITEST_MAX_WORKERS", "1")
  },
  {
    name: "CI root laws",
    args: [
      "run",
      "--silent",
      "beep",
      "check",
      "laws",
      "--shard",
      "root",
      "--part",
      "laws-promises",
      "--part",
      "laws-ledgers",
      "--part",
      "laws-scratch",
      "--part",
      "laws-code",
      "--part",
      "laws-heavy",
      "--part",
      "laws-operations",
      "--part",
      "laws-configs",
      "--part",
      "laws-companions",
      "--part",
      "laws-root",
      "--",
      "--concurrency=10"
    ],
    env: R.singleton("VITEST_MAX_WORKERS", "1")
  }
]

/** Today's plan before this change, word for word, with every profile selected. */
const today = (documents: boolean): ReadonlyArray<PrePushStep> => {
  const turbo = (args: ReadonlyArray<string>) => ["x", "--no-install", "turbo", "run", ...args]
  const beep = (...args: ReadonlyArray<string>) => ["run", "--silent", "beep", ...args]
  const packageOptions = ["--summarize", "--continue", "--concurrency=2"]
  const slowOptions = [...packageOptions, "--", "--no-cache"]
  const remaining = A.filter(CheckTier.tierTasks("loop"), (task) =>
    task === "prove" ? false : documents || !A.contains(["check", "lint", "test", "test:second", "test:third"], task)
  )
  return [
    ...todaysLaws,
    { name: "CI domain verification", args: beep("check", "verification", "--base", "0123abc") },
    ...(documents
      ? []
      : [
          {
            name: "CI packages (CLI)",
            args: beep("check", "packages", "--", "--filter=@beep/repo-cli", ...packageOptions),
            env: R.singleton("VITEST_MAX_WORKERS", "1")
          },
          {
            name: "CI packages (catalog domain)",
            args: beep("check", "packages", "--", "--filter=@inventory/catalog-domain", ...packageOptions),
            env: R.singleton("VITEST_MAX_WORKERS", "1")
          },
          {
            name: "CI CLI tests (second set)",
            args: turbo(["test:second", "--filter=@beep/repo-cli", ...packageOptions]),
            env: R.singleton("VITEST_MAX_WORKERS", "1")
          },
          {
            name: "CI CLI tests (third set)",
            args: turbo(["test:third", "--filter=@beep/repo-cli", ...packageOptions]),
            env: R.singleton("VITEST_MAX_WORKERS", "1")
          },
          {
            name: "CI packages (the app)",
            args: beep("check", "packages", "--", "--filter=@inventory/app", ...packageOptions),
            env: R.singleton("VITEST_MAX_WORKERS", "1")
          },
          {
            name: "CI app tests (the page)",
            args: turbo(["test:second", "--filter=@inventory/app", ...packageOptions]),
            env: R.singleton("VITEST_MAX_WORKERS", "1")
          },
          {
            name: "CI packages (app companions and github-actions)",
            args: beep(
              "check",
              "packages",
              "--",
              "--filter=@inventory/model-app",
              "--filter=@inventory/patches",
              "--filter=@inventory/review",
              "--filter=@beep/github-actions",
              "--filter=@inventory/access-web",
              "--filter=@beep/infra",
              ...packageOptions
            ),
            env: R.singleton("VITEST_MAX_WORKERS", "1")
          },
          {
            name: "CI packages (the agent record)",
            args: beep("check", "packages", "--", "--filter=@beep/agent-record", ...packageOptions),
            env: R.singleton("VITEST_MAX_WORKERS", "1")
          },
          {
            name: "CI packages (documentation site)",
            args: beep("check", "packages", "--", "--filter=@inventory/docs", ...packageOptions),
            env: R.singleton("VITEST_MAX_WORKERS", "1")
          },
          {
            name: "CI packages (drivers)",
            args: beep(
              "check",
              "packages",
              "--",
              "--filter=./packages/drivers/**",
              "--filter=!@beep/github-actions",
              "--filter=@beep/epistemics",
              ...packageOptions
            ),
            env: { VITEST_MAX_WORKERS: "1" }
          },
          {
            name: "CI packages (heaviest modeling packages)",
            args: beep(
              "check",
              "packages",
              "--",
              "--filter=@beep/yaml",
              "--filter=@beep/markdown",
              "--filter=@beep/glob",
              "--filter=@beep/rdf",
              "--filter=@beep/lockfiles",
              "--filter=@beep/toml",
              "--filter=@inventory/access-host",
              "--filter=@inventory/catalog-host",
              "--filter=@inventory/ontology",
              "--filter=@beep/nlp-processing",
              ...packageOptions
            ),
            env: { VITEST_MAX_WORKERS: "1" }
          },
          {
            name: "CI packages (modeling packages)",
            args: beep(
              "check",
              "packages",
              "--",
              "--filter=./packages/foundation/modeling/**",
              "--filter=!@beep/vocabulary",
              "--filter=!@beep/yaml",
              "--filter=!@beep/markdown",
              "--filter=!@beep/glob",
              "--filter=!@beep/rdf",
              "--filter=!@beep/lockfiles",
              "--filter=!@beep/toml",
              "--filter=!@beep/epistemics",
              "--filter=@beep/app-map",
              "--filter=@beep/file-processing",
              "--filter=@beep/langextract",
              ...packageOptions
            ),
            env: { VITEST_MAX_WORKERS: "1" }
          },
          {
            name: "CI packages (the short packages)",
            args: beep(
              "check",
              "packages",
              "--",
              "--filter=@inventory/data-table",
              "--filter=@beep/config-file",
              "--filter=@inventory/client",
              "--filter=@inventory/catalog-contract",
              "--filter=@beep/vocabulary",
              ...packageOptions
            ),
            env: { VITEST_MAX_WORKERS: "1" }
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
              "--filter=!@inventory/docs",
              "--filter=!@inventory/app",
              "--filter=!@inventory/model-app",
              "--filter=!@inventory/patches",
              "--filter=!@inventory/review",
              "--filter=!@beep/github-actions",
              "--filter=!@inventory/access-web",
              "--filter=!@beep/infra",
              "--filter=!@beep/agent-record",
              "--filter=!@beep/app-map",
              "--filter=!@beep/file-processing",
              "--filter=!@beep/langextract",
              "--filter=!@inventory/access-host",
              "--filter=!@inventory/catalog-host",
              "--filter=!@inventory/ontology",
              "--filter=!@beep/nlp-processing",
              "--filter=!@inventory/data-table",
              "--filter=!@beep/config-file",
              "--filter=!@inventory/client",
              "--filter=!@inventory/catalog-contract",
              "--filter=!@beep/vocabulary",
              "--filter=!./packages/drivers/**",
              "--filter=!./packages/foundation/modeling/**",
              ...packageOptions
            ),
            env: R.singleton("VITEST_MAX_WORKERS", "1")
          },
          { name: "CI static reference", args: ["run", "--cwd", "apps/docs", "test:reference"] },
          { name: "CI kit and Result controls", args: beep("app", "journey", "ui-verification") },
          { name: "CI data grid", args: ["run", "--cwd", "apps/inventory", "grid:keys"] }
        ]),
    {
      name: "CI catalog web",
      args: turbo(["check", "lint", "test", "--filter=@inventory/catalog-web", ...packageOptions]),
      env: R.singleton("VITEST_MAX_WORKERS", "1")
    },
    {
      name: "CI slow tests (first)",
      args: turbo(["test:slow", "--filter=@inventory/app", ...slowOptions]),
      env: { VITEST_MAX_WORKERS: "2", SLOW_SET: "first" }
    },
    {
      name: "CI slow tests (second)",
      args: turbo(["test:slow", "--filter=@inventory/app", ...slowOptions]),
      env: { VITEST_MAX_WORKERS: "2", SLOW_SET: "second" }
    },
    {
      name: "CI slow tests (third)",
      args: turbo(["test:slow", "--filter=@inventory/app", ...slowOptions]),
      env: { VITEST_MAX_WORKERS: "2", SLOW_SET: "third" }
    },
    {
      name: "CI slow tests (fourth)",
      args: turbo(["test:slow", "--filter=@inventory/app", ...slowOptions]),
      env: { VITEST_MAX_WORKERS: "2", SLOW_SET: "fourth" }
    },
    {
      name: "CI slow tests (other workspaces)",
      args: turbo([
        "test:slow",
        "--filter=!@inventory/app",
        "--filter=!@beep/repo-cli",
        "--filter=!@inventory/access-host",
        ...slowOptions
      ]),
      env: R.singleton("VITEST_MAX_WORKERS", "2")
    },
    {
      name: "CI slow tests (CLI and access host)",
      args: turbo(["test:slow", "--filter=@beep/repo-cli", "--filter=@inventory/access-host", ...slowOptions]),
      env: R.singleton("VITEST_MAX_WORKERS", "2")
    },
    {
      name: "CI slow tests (app-map attack)",
      args: turbo(["test:slow:second", "--filter=@beep/app-map", ...slowOptions]),
      env: R.singleton("VITEST_MAX_WORKERS", "2")
    },
    { name: "CI two reviewers", args: ["run", "--cwd", "apps/inventory", "two-reviewers", "--", "--expect", "chosen"] },
    { name: "CI browser accounts", args: ["run", "beep", "app", "journey", "browser-accounts"] },
    { name: "CI username", args: ["run", "beep", "app", "journey", "username"] },
    { name: "CI browser handoff", args: ["run", "beep", "app", "journey", "browser-handoff"] },
    { name: "CI import series", args: ["run", "beep", "app", "journey", "import-series"] },
    { name: "CI model proofs", args: turbo(["prove", "--concurrency=2", "--summarize"]) },
    { name: "CI model search", args: turbo(["verify", "--concurrency=2", "--summarize"]) },
    { name: "CI model fold", args: turbo(["fold", "--concurrency=2", "--summarize"]) },
    { name: "CI model fold (second set)", args: turbo(["fold:second", "--concurrency=2", "--summarize"]) },
    { name: "CI model mutants", args: turbo(["mutants:sample", "--concurrency=2", "--summarize"]) },
    { name: "CI vocabulary reasoner", args: turbo(["reason", "--filter=@inventory/ontology"]) },
    {
      name: "Fallow audit",
      args: [
        "x",
        "--no-install",
        "fallow",
        "--config",
        ".fallowrc.jsonc",
        "audit",
        "--changed-since",
        "0123abc",
        "--format",
        "json",
        "--output-file",
        "fallow-results.json"
      ]
    },
    { name: "Fallow test functions", args: beep("ci", "fallow-tests", "fallow-results.json") },
    { name: "Fallow security candidates (advisory findings)", args: beep("ci", "security", "0123abc") },
    {
      name: "Preview production bundle",
      args: turbo(["build", "--filter=@inventory/app", "--concurrency=2", "--summarize"])
    },
    {
      name: "Preview Wrangler bundle dry run",
      args: ["x", "--no-install", "wrangler", "deploy", "--dry-run", "--outdir", ".scratch/wrangler-preflight"],
      env: R.singleton("WRANGLER_SEND_METRICS", "false")
    },
    ...(A.isReadonlyArrayNonEmpty(remaining)
      ? [
          {
            name: "Remaining workstation check tasks",
            args: turbo([...remaining, ...packageOptions]),
            env: R.singleton("VITEST_MAX_WORKERS", "1")
          }
        ]
      : [])
  ]
}

/** Each step's widths before this change, now its ceilings: turbo's, and vitest's when the step bounded it. */
const todaysWidths: R.ReadonlyRecord<string, readonly [number, number | undefined]> = {
  "CI documentation laws": [2, 1],
  "CI root laws": [10, 1],
  "CI packages (CLI)": [2, 2],
  "CI packages (catalog domain)": [2, 2],
  "CI CLI tests (second set)": [2, 1],
  "CI CLI tests (third set)": [2, 1],
  "CI packages (the app)": [2, 2],
  "CI app tests (the page)": [2, 2],
  "CI packages (app companions and github-actions)": [2, 1],
  "CI packages (the agent record)": [2, 1],
  "CI packages (documentation site)": [2, 1],
  "CI packages (drivers)": [2, 1],
  "CI packages (heaviest modeling packages)": [2, 1],
  "CI packages (modeling packages)": [2, 1],
  "CI packages (the short packages)": [2, 1],
  "CI packages (other workspaces)": [2, 1],
  "CI catalog web": [2, 1],
  "CI slow tests (first)": [2, 2],
  "CI slow tests (second)": [2, 2],
  "CI slow tests (third)": [2, 2],
  "CI slow tests (fourth)": [2, 2],
  "CI slow tests (other workspaces)": [2, 2],
  "CI slow tests (CLI and access host)": [2, 2],
  "CI slow tests (app-map attack)": [2, 2],
  "CI model proofs": [2, undefined],
  "CI model search": [2, undefined],
  "CI model fold": [2, undefined],
  "CI model fold (second set)": [2, undefined],
  "CI model mutants": [2, 2],
  "Preview production bundle": [2, undefined],
  "Remaining workstation check tasks": [2, 1]
}

/** A push counted as `file`, its steps told the budget file too, as the step reads it. */
const pushAt = (file: O.Option<string>): O.Option<PushHost> =>
  O.some(
    PushHost.make({
      run: HostRun.make({ runs: 1, file }),
      env: O.match(file, {
        onNone: () => ({ BEEP_HOST_BUDGET: "/people/u/.config/beep/host-budget.json" }),
        onSome: (run) => ({ BEEP_HOST_BUDGET: "/people/u/.config/beep/host-budget.json", BEEP_HOST_RUN: run })
      })
    })
  )

/** The run file of the push the steps below are part of. */
const runFile = O.some("/people/u/.cache/beep/host-runs/48213-k2j9x")

/** What a stand-in step says of its environment: these variables, each null when it is not set. */
const shownVariables = [
  "HOME",
  "BEEP_HOST_BUDGET",
  "BEEP_HOST_RUN",
  "BEEP_TURBO_CEILING",
  "BEEP_VITEST_CEILING",
  "TURBO_CONCURRENCY",
  "TURBO_CACHE",
  "TURBO_CACHE_DIR",
  "VITEST_MAX_WORKERS"
]
const showsEnvironment = `console.log(JSON.stringify(Object.fromEntries([${A.join(
  A.map(shownVariables, (name) => `"${name}"`),
  ","
)}].map((n) => [n, process.env[n] ?? null]))))`

const rootLaws: PrePushStep = {
  name: "CI root laws",
  args: ["run", "--silent", "beep", "check", "laws", "--shard", "root"],
  ceilings: Ceilings.make({ turbo: 10, vitest: O.some(1) })
}

describe("the push's plan", () => {
  it.effect(
    "runs every turbo step through the check's runner with today's widths as its ceilings",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
      const plans = [
        yield* planWith({ documents: false, stage: "reached" }),
        yield* planWith({ documents: true, stage: "reached" })
      ]
      A.forEach(plans, (plan) =>
        A.forEach(plan, (step) => {
          const turbo = A.contains(step.args, "turbo") || step.ceilings !== undefined
          if (turbo) expect(A.take(step.args, 4)).toEqual(["run", "--silent", "beep", "check"])
          expect(A.filter(step.args, Str.startsWith("--concurrency"))).toEqual([])
          expect(R.has(step.env ?? {}, "VITEST_MAX_WORKERS")).toBe(false)
          const before = R.get(todaysWidths, step.name)
          expect(
            O.fromNullishOr(step.ceilings).pipe(
              O.map((ceilings): readonly [number, number | undefined] => [
                ceilings.turbo,
                O.getOrUndefined(ceilings.vitest)
              ])
            )
          ).toEqual(before)
        })
      )
      // The reasoner names no width, today or now: it gets the budget's part as any other run does.
      expect(A.findFirst(plans[0] ?? [], (step) => step.name === "CI vocabulary reasoner")).toEqual(
        O.some({
          name: "CI vocabulary reasoner",
          args: [
            "run",
            "--silent",
            "beep",
            "check",
            "run",
            "--",
            "turbo",
            "run",
            "reason",
            "--filter=@inventory/ontology"
          ]
        })
      )
    })
  )

  it.effect(
    "runs the first stage alone for the hook, the laws, and names every other step CI selects as CI's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
      for (const documents of [false, true]) {
        const mark = yield* consoleMark
        const first = yield* planWith({ documents, stage: "first" })
        const [logs] = yield* linesSince(mark)
        expect(A.map(first, checked)).toEqual(A.map(todaysLaws, checked))
        const theirs = A.filter(today(documents), (step) => !A.some(todaysLaws, (law) => law.name === step.name))
        expect(A.filter(A.map(logs, String), Str.startsWith("CI ONLY: "))).toEqual(
          A.map(theirs, (step) => `CI ONLY: ${step.name}`)
        )
      }
    })
  )

  it.effect(
    "checks every task it checked before, the shards, the property runs and the slow tests' --no-cache too",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
      const without = yield* planWith({ documents: false, stage: "reached" })
      const withDocuments = yield* planWith({ documents: true, stage: "reached" })
      expect(A.map(without, checked)).toEqual(A.map(today(false), checked))
      expect(A.map(withDocuments, checked)).toEqual(A.map(today(true), checked))
      // The slow tests' own words still reach vitest, after turbo's -- and past the runner's.
      expect(
        A.findFirst(without, (step) => step.name === "CI slow tests (first)").pipe(O.map((step) => step.args))
      ).toEqual(
        O.some([
          "run",
          "--silent",
          "beep",
          "check",
          "run",
          "--",
          "turbo",
          "run",
          "test:slow",
          "--filter=@inventory/app",
          "--summarize",
          "--continue",
          "--",
          "--no-cache"
        ])
      )
    })
  )

  it.effect(
    "has a step on the workspaces of every partition of package checks",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
      const steps = yield* planWith({ documents: false, stage: "reached" })
      for (const partition of partitions) {
        if (!PartitionWork.guards.Packages(partition.work)) continue
        const filters = packageFilters(partition.work.selection)
        const holding = A.filter(
          steps,
          ({ args }) => A.contains(args, "packages") && A.every(filters, (filter) => A.contains(args, filter))
        )
        expect(holding, partition.id).toHaveLength(1)
      }
    })
  )

  it.effect(
    "agrees with ci plan on a single-package change, printing the plan in the hook's receipt and selecting only what it allocates",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
      const checks: ReadonlyArray<string> = ["check", "lint", "test"]
      const rows: ReadonlyArray<readonly [string, string, ReadonlyArray<string>, ReadonlyArray<string>]> = [
        ["@inventory/ontology", "packages/ontology", [...checks, "reason"], []],
        ["@beep/repo-cli", "packages/tooling/tool/cli", [...checks, "test:second", "test:third", "test:slow"], []],
        ["@inventory/catalog-contract", "packages/catalog/contract", [...checks, "mutants:sample"], []],
        [
          "@inventory/catalog-domain",
          "packages/catalog/domain",
          [...checks, "prove", "verify", "mutants:sample"],
          ["@inventory/catalog-contract"]
        ],
        ["@inventory/catalog-host", "packages/catalog/host", [...checks, "test:slow"], ["@inventory/catalog-domain"]],
        [
          "@inventory/catalog-web",
          "packages/catalog/web",
          [...checks, "fold", "fold:second"],
          ["@inventory/catalog-domain"]
        ],
        ["@inventory/access-contract", "packages/access/contract", checks, []],
        ["@inventory/access-domain", "packages/access/domain", checks, []],
        ["@inventory/access-host", "packages/access/host", checks, []],
        ["@inventory/access-web", "packages/access/web", checks, []],
        ["@inventory/review", "packages/review", [...checks, "mutants:sample"], []],
        ["@inventory/model-app", "apps/model", checks, []],
        ["@beep/infra", "packages/infra", checks, []],
        [
          "@inventory/app",
          "apps/inventory",
          [...checks, "build", "test:slow", "test:live"],
          ["@inventory/catalog-web", "@inventory/catalog-host", "@inventory/review"]
        ]
      ]
      const ontologyPackages = A.map(rows, ([name, dir, scripts, dependencies]) =>
        ProfilePackage.make({ name, dir, scripts, dependencies })
      )
      const change = ChangeRead.cases.Read.make({
        base: "0123456789abcdef",
        packages: ontologyPackages,
        taskReads: [],
        changedFiles: ["packages/ontology/src/Vocabulary.ts"]
      })
      const realPlan = planFor({ event: "pull_request", change, table: partitions })
      const encoded = yield* CiPlan.FromJson.encodeEffect(realPlan)
      const rendered = A.join([...planLines({ plan: realPlan, table: partitions }), `plan=${encoded}`], "\n")
      const mark = yield* consoleMark
      const first = yield* inTree(
        {
          "bin/bun": '#!/bin/sh\n[ "$4" = "ci" ] && [ "$5" = "plan" ] || exit 1\ncat profile.txt\n',
          "profile.txt": `${rendered}\n`
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          const fs = yield* FileSystem.FileSystem
          yield* fs.chmod(repo.join(repo.root, "bin/bun"), 0o755)
          return yield* prePushPlan({ cwd: repo.root, base: "0123abc", stage: "first" }).pipe(
            withEnv({ PATH: `${repo.join(repo.root, "bin")}:/usr/bin:/bin` })
          )
        })
      )
      const [logs] = yield* linesSince(mark)
      const printed = A.flatMap(logs, (line) => Str.split("\n")(String(line)))
      expect(printed).toContain("ci plan (pull_request): 26 of 46 partitions allocated")
      expect(A.map(first, checked)).toEqual(A.map(todaysLaws, checked))
      expect(A.filter(printed, Str.startsWith("CI ONLY: "))).toEqual([
        "CI ONLY: CI domain verification",
        "CI ONLY: CI packages (CLI)",
        "CI ONLY: CI packages (catalog domain)",
        "CI ONLY: CI CLI tests (second set)",
        "CI ONLY: CI CLI tests (third set)",
        "CI ONLY: CI packages (the app)",
        "CI ONLY: CI app tests (the page)",
        "CI ONLY: CI packages (app companions and github-actions)",
        "CI ONLY: CI packages (the agent record)",
        "CI ONLY: CI packages (documentation site)",
        "CI ONLY: CI packages (drivers)",
        "CI ONLY: CI packages (heaviest modeling packages)",
        "CI ONLY: CI packages (modeling packages)",
        "CI ONLY: CI packages (the short packages)",
        "CI ONLY: CI packages (other workspaces)",
        "CI ONLY: CI static reference",
        "CI ONLY: CI kit and Result controls",
        "CI ONLY: CI data grid",
        "CI ONLY: Workstation check for catalog web",
        "CI ONLY: CI vocabulary reasoner",
        "CI ONLY: Fallow audit",
        "CI ONLY: Fallow test functions",
        "CI ONLY: Fallow security candidates (advisory findings)",
        "CI ONLY: Remaining workstation check tasks"
      ])
    })
  )
})

describe("a plan of another version of the CLI", () => {
  const added = { partition: "rest-added", why: "reached", tasks: null }

  /** What the hook makes of a plan whose JSON `edit` changed, and what it printed. */
  const pushing = Effect.fn("pushing")(function* (
    edit: (plan: CiPlan.Encoded) => unknown
  ): Effect.fn.Return<
    { readonly steps: ReadonlyArray<PrePushStep>; readonly printed: ReadonlyArray<string> },
    RepoError | Config.ConfigError | PlatformError
  > {
    // A change that reaches no law but the root's: what the plan itself would run is less than what is asked for.
    const line = yield* planLine({
      allocated: ["laws-root"],
      reason: LeftOutReason.cases.NotReached.make({ sentence: "skips: nothing here reads the change" })
    })
    const plan = yield* CiPlan.FromJson.decodeEffect(Str.slice("plan=".length)(line)).pipe(Effect.orDie)
    const encoded = yield* S.encodeEffect(CiPlan)(plan).pipe(Effect.orDie)
    const edited = json(edit(encoded))
    const mark = yield* consoleMark
    const steps = yield* inTree(
      {
        "bin/bun": '#!/bin/sh\n[ "$4" = "ci" ] && [ "$5" = "plan" ] || exit 1\ncat profile.txt\n',
        "profile.txt": `plan=${edited}\n`
      },
      Effect.gen(function* () {
        const repo = yield* Repo
        const fs = yield* FileSystem.FileSystem
        yield* fs.chmod(repo.join(repo.root, "bin/bun"), 0o755)
        return yield* prePushPlan({ cwd: repo.root, base: "0123abc", stage: "first" }).pipe(
          withEnv({ PATH: `${repo.join(repo.root, "bin")}:/usr/bin:/bin` })
        )
      })
    )
    const [logs] = yield* linesSince(mark)
    return { steps, printed: A.flatMap(logs, (each) => Str.split("\n")(String(each))) }
  })

  /** Why the hook refused a plan; a plan it takes fails the test. */
  const refusal = (edit: (plan: CiPlan.Encoded) => unknown) => pushing(edit).pipe(Effect.flip, Effect.orDie)

  /** The law partitions the steps name, by name. */
  const lawParts = (steps: ReadonlyArray<PrePushStep>) =>
    A.sort(
      A.flatMap(steps, ({ args }) =>
        A.flatMap(args, (arg, index) => (arg === "--part" ? O.toArray(A.get(args, index + 1)) : []))
      ),
      Order.String
    )
  const everyLaw = A.sort(
    A.map(
      A.filter(partitions, ({ work }) => PartitionWork.guards.Laws(work)),
      ({ id }) => id
    ),
    Order.String
  )
  const sentence =
    "CI ONLY: the partition rest-added, which this copy of the hook does not know: CI runs it, and every law this copy knows runs here"

  it.effect(
    "runs every law it knows and names a partition it does not, allocated or left out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
      const plain = yield* pushing((plan) => plan)
      expect(lawParts(plain.steps)).toEqual(["laws-root"])
      const allocated = yield* pushing((plan) => ({ ...plan, allocated: [...plan.allocated, added] }))
      expect(lawParts(allocated.steps)).toEqual(everyLaw)
      expect(allocated.printed).toContain(sentence)
      const leftOut = yield* pushing((plan) => ({
        ...plan,
        leftOut: [
          ...plan.leftOut,
          ...A.map(A.take(plan.leftOut, 1), (entry) => ({ ...entry, partition: "rest-added" }))
        ]
      }))
      expect(lawParts(leftOut.steps)).toEqual(everyLaw)
      expect(leftOut.printed).toContain(sentence)
    })
  )

  it.effect(
    "takes a plan without a partition the branch removed, and asks the branch for no law it no longer has",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
      const without = (plan: CiPlan.Encoded) => ({
        ...plan,
        leftOut: A.filter(plan.leftOut, ({ partition }) => !A.contains(["laws-scratch", "rest-short"], partition))
      })
      const removed = yield* pushing(without)
      expect(lawParts(removed.steps)).toEqual(["laws-root"])
      const replaced = yield* pushing((plan) => ({ ...without(plan), allocated: [...plan.allocated, added] }))
      expect(lawParts(replaced.steps)).toEqual(A.filter(everyLaw, (id) => id !== "laws-scratch"))
    })
  )

  it.effect(
    "refuses a plan with any other fault, beside a new name too",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
      const faults: ReadonlyArray<
        readonly [string, (plan: CiPlan.Encoded) => { readonly allocated: ReadonlyArray<object> }]
      > = [
        [
          "a reason it does not know",
          (plan) => ({
            ...plan,
            leftOut: [{ partition: "rest-short", reason: R.singleton("_tag", "Elsewhere") }]
          })
        ],
        ["an entry with no reason why", (plan) => ({ ...plan, allocated: [{ partition: "rest-short", tasks: null }] })],
        [
          "a new partition with no reason why",
          (plan) => ({
            ...plan,
            allocated: [{ partition: "rest-added", tasks: null }]
          })
        ],
        ["an empty name", (plan) => ({ ...plan, allocated: [{ ...added, partition: "" }] })],
        ["an event it does not know", (plan) => ({ ...plan, event: "release" })],
        ["no list of what is left out", ({ event, allocated }) => ({ event, allocated })]
      ]
      for (const [fault, edit] of faults) {
        const alone = yield* refusal(edit)
        expect(alone.message, fault).toContain("The CI plan could not be read")
        const beside = yield* refusal((plan) => {
          const faulty = edit(plan)
          return { ...faulty, allocated: [...faulty.allocated, added] }
        })
        expect(beside.message, fault).toContain("The CI plan could not be read")
      }
    })
  )

  it.effect(
    "leaves a misspelt partition to the plan's own reader, which every job of CI reads the plan with",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
      const misspelt = json({ event: "pull_request", allocated: [added], leftOut: [] })
      const read = yield* CiPlan.FromJson.decodeEffect(misspelt).pipe(
        Effect.as("read"),
        Effect.catchTag("SchemaError", ({ message }) => Effect.succeed(message))
      )
      expect(read).toContain("PartitionId")
    })
  )
})

describe("a step's environment", () => {
  it("keeps the clone home, short lease TMPDIR and read-only shared cache when a step requests overrides", () => {
    const step: PrePushStep = {
      ...rootLaws,
      env: { HOME: "/elsewhere", TMPDIR: "/elsewhere/tmp", TURBO_CACHE: "local:rw", SLOW_SET: "first" }
    }
    const push = PushHost.make({
      run: HostRun.make({ runs: 2, file: O.some("/people/u/.cache/beep/host-runs/48213-k2j9x") }),
      env: { BEEP_HOST_BUDGET: "/people/u/.config/beep/host-budget.json", HOME: "/also-elsewhere" }
    })
    expect(
      prePushStepEnv({
        step,
        home: "/clone/.scratch/preflight-home",
        tmp: "/cache/beep/t/k3",
        push: O.some(push),
        recordedBy: { BEEP_CHECK_RECORD: "0" },
        cacheEnv: { TURBO_CACHE: "local:r", TURBO_CACHE_DIR: "/cache/beep/t/k3/turbo-test" }
      })
    ).toEqual({
      HOME: "/clone/.scratch/preflight-home",
      TMPDIR: "/cache/beep/t/k3",
      SLOW_SET: "first",
      BEEP_TURBO_CEILING: "10",
      BEEP_VITEST_CEILING: "1",
      BEEP_HOST_BUDGET: "/people/u/.config/beep/host-budget.json",
      BEEP_CHECK_RECORD: "0",
      TURBO_CACHE: "local:r",
      TURBO_CACHE_DIR: "/cache/beep/t/k3/turbo-test"
    })
  })

  it("names a step's turbo the shared folder to read and never write, or the clone's own when the shell names none", () => {
    expect(pushCacheOf(O.some("/people/u/.cache/beep/turbo"))).toEqual(
      PushCache.cases.Shared.make({ folder: "/people/u/.cache/beep/turbo" })
    )
    // A relative folder would be read from the clone's root, which the clone removes: no shared folder.
    expect(pushCacheOf(O.some(".cache/turbo"))).toEqual(PushCache.cases.Own.make({}))
    expect(pushCacheOf(O.some(""))).toEqual(PushCache.cases.Own.make({}))
    expect(pushCacheOf(O.none())).toEqual(PushCache.cases.Own.make({}))
  })

  it.effect(
    "reads the machine's shared folder under HOME when the shell names none, as the check runner names it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
      const unnamed = yield* prePushCache().pipe(withEnv({ HOME: "/people/u" }))
      expect(unnamed).toEqual(PushCache.cases.Shared.make({ folder: "/people/u/.cache/beep/turbo" }))
      const named = yield* prePushCache().pipe(withEnv({ HOME: "/people/u", TURBO_CACHE_DIR: "/shared" }))
      expect(named).toEqual(PushCache.cases.Shared.make({ folder: "/shared" }))
      const nowhere = yield* prePushCache().pipe(withEnv({}))
      expect(nowhere).toEqual(PushCache.cases.Own.make({}))
    })
  )

  it.effect(
    "reads the seeded archive and metadata while restore manifests stay private to the lease",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
      const hash = "1234567890abcdef"
      yield* inTree(
        {
          [`shared/${hash}.tar.zst`]: "archive",
          [`shared/${hash}-meta.json`]: "duration",
          [`shared/${hash}-manifest.json`]: "original"
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          const fs = yield* FileSystem.FileSystem
          const shared = repo.join(repo.root, "shared")
          const env = yield* prepareStepCache(repo.root).pipe(withEnv({ TURBO_CACHE_DIR: shared }))
          const view = env["TURBO_CACHE_DIR"]
          const archive = yield* fs.readFileString(`${view}/${hash}.tar.zst`)
          expect(archive).toBe("archive")
          const metadata = yield* fs.readFileString(`${view}/${hash}-meta.json`)
          expect(metadata).toBe("duration")
          const hasPrivateManifest = yield* fs.exists(`${view}/${hash}-manifest.json`)
          expect(hasPrivateManifest).toBe(false)
          yield* fs.writeFileString(`${view}/${hash}-manifest.json`, "restored")
          const sharedManifest = yield* fs.readFileString(`${shared}/${hash}-manifest.json`)
          expect(sharedManifest).toBe("original")
        })
      )
    })
  )

  it.effect(
    "reaches the step's process with the shell's turbo cache read only and nothing of the shell's widths",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
      const said = yield* inTree(
        {},
        Effect.gen(function* () {
          const repo = yield* Repo
          const path = yield* Config.String("PATH")
          const answer = yield* runPrePushStep({
            cwd: repo.root,
            tmp: repo.root,
            step: {
              name: "Shows its environment",
              args: ["-e", showsEnvironment],
              ceilings: Ceilings.make({ turbo: 2, vitest: O.some(2) })
            },
            capture: true
          }).pipe(
            Effect.provideService(CurrentPush, pushAt(runFile)),
            withEnv({ PATH: path, TURBO_CONCURRENCY: "9", TURBO_CACHE_DIR: "/shared", VITEST_MAX_WORKERS: "9" })
          )
          return { answer, root: repo.root }
        })
      )
      expect(said.answer.code).toBe(0)
      const shown = yield* S.decodeEffect(S.fromJsonString(S.Record(S.String, S.NullOr(S.String))))(said.answer.stdout)
      expect(shown).toEqual({
        HOME: `${said.root}/.scratch/preflight-home`,
        BEEP_HOST_BUDGET: "/people/u/.config/beep/host-budget.json",
        BEEP_HOST_RUN: "/people/u/.cache/beep/host-runs/48213-k2j9x",
        BEEP_TURBO_CEILING: "2",
        BEEP_VITEST_CEILING: "2",
        TURBO_CONCURRENCY: null,
        TURBO_CACHE: "local:r",
        TURBO_CACHE_DIR: expect.stringContaining(`${said.root}/turbo-`),
        VITEST_MAX_WORKERS: null
      })
    })
  )

  it.effect(
    "reaches the step's process with the clone's own cache, read and written, when the shell names no shared folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
      const said = yield* inTree(
        {},
        Effect.gen(function* () {
          const repo = yield* Repo
          const path = yield* Config.String("PATH")
          return yield* runPrePushStep({
            cwd: repo.root,
            tmp: repo.root,
            step: { name: "Shows its environment", args: ["-e", showsEnvironment] },
            capture: true
          }).pipe(withEnv({ PATH: path }))
        })
      )
      expect(said.code).toBe(0)
      const shown = yield* S.decodeEffect(S.fromJsonString(S.Record(S.String, S.NullOr(S.String))))(said.stdout)
      expect([shown["TURBO_CACHE"], shown["TURBO_CACHE_DIR"]]).toEqual(["local:rw", null])
    })
  )
})

describe("what the push replayed", () => {
  it("says it for a step and for the push, naming the cache", () => {
    const shared = PushCache.cases.Shared.make({ folder: "/people/u/.cache/beep/turbo" })
    expect(
      stepReplayLine({
        step: "CI root laws",
        counts: TurboCounts.make({ attempted: 87, cached: 40, failed: 0 }),
        cache: shared
      })
    ).toBe(
      "REPLAYED CI root laws: 40 of 87 tasks from the shared cache /people/u/.cache/beep/turbo, which the hook reads and never writes."
    )
    expect(
      pushReplayLine({ counts: O.some(TurboCounts.make({ attempted: 680, cached: 210, failed: 0 })), cache: shared })
    ).toBe(
      "REPLAYED 210 of 680 tasks in this push from the shared cache /people/u/.cache/beep/turbo, which the hook reads and never writes."
    )
    expect(pushReplayLine({ counts: O.none(), cache: PushCache.cases.Own.make({}) })).toBe(
      "REPLAYED nothing: no step wrote a turbo run summary. The cache was the clone's own cache, removed with the clone (TURBO_CACHE_DIR names no shared folder)."
    )
  })

  it.effect("sums the run summaries every step wrote, and each step says its own", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        const path = yield* Config.String("PATH")
        // A step's turbo run summary, as turbo writes it under the checkout's .turbo/runs.
        const summary = (written: { readonly name: string; readonly attempted: number; readonly cached: number }) =>
          `require("fs").mkdirSync(".turbo/runs",{recursive:true});require("fs").writeFileSync(".turbo/runs/${written.name}.json",` +
          `JSON.stringify({execution:{attempted:${written.attempted},cached:${written.cached},failed:0}}));`
        const mark = yield* consoleMark
        const total = yield* checkGreenSteps({
          cwd: repo.root,
          root: repo.root,
          head: "abc",
          tmp: repo.root,
          steps: [
            {
              name: "Writes two summaries",
              args: [
                "-e",
                `${summary({ name: "a", attempted: 3, cached: 1 })}${summary({ name: "b", attempted: 2, cached: 2 })}`
              ]
            },
            { name: "Starts no turbo", args: ["-e", "0"] },
            { name: "Writes one summary", args: ["-e", summary({ name: "c", attempted: 4, cached: 0 })] }
          ]
        }).pipe(withEnv({ PATH: path, TURBO_CACHE_DIR: "/shared" }))
        expect(total).toEqual(O.some(TurboCounts.make({ attempted: 9, cached: 3, failed: 0 })))
        const [logs] = yield* linesSince(mark)
        expect(A.filter(A.map(logs, String), Str.startsWith("REPLAYED"))).toEqual([
          "REPLAYED Writes two summaries: 3 of 5 tasks from the shared cache /shared, which the hook reads and never writes.",
          "REPLAYED Writes one summary: 0 of 4 tasks from the shared cache /shared, which the hook reads and never writes."
        ])
      })
    )
  )
})

describe("a step's first line", () => {
  it("says where the step is counted and its ceilings, or that it starts no turbo", () => {
    expect(prePushStepLine({ step: rootLaws, push: pushAt(runFile) })).toBe(
      "LOCAL CI root laws: bun run --silent beep check laws --shard root. Counted among the host's check runs as /people/u/.cache/beep/host-runs/48213-k2j9x (this push); takes its part of the host's widths, at most 10 tasks at once and 1 test worker."
    )
    expect(
      prePushStepLine({
        step: {
          name: "CI model proofs",
          args: ["run", "--silent", "beep", "check", "run", "--", "turbo", "run", "prove", "--summarize"],
          ceilings: Ceilings.make({ turbo: 2, vitest: O.none() })
        },
        push: pushAt(runFile)
      })
    ).toBe(
      "LOCAL CI model proofs: bun run --silent beep check run -- turbo run prove --summarize. Counted among the host's check runs as /people/u/.cache/beep/host-runs/48213-k2j9x (this push); takes its part of the host's widths, at most 2 tasks at once."
    )
    expect(
      prePushStepLine({
        step: {
          name: "CI two reviewers",
          args: ["run", "--cwd", "apps/inventory", "two-reviewers", "--", "--expect", "chosen"]
        },
        push: pushAt(runFile)
      })
    ).toBe(
      "LOCAL CI two reviewers: bun run --cwd apps/inventory two-reviewers -- --expect chosen. Counted among the host's check runs as /people/u/.cache/beep/host-runs/48213-k2j9x (this push); it starts no turbo, so it has no width to share."
    )
    expect(prePushStepLine({ step: rootLaws, push: pushAt(O.none()) })).toBe(
      "LOCAL CI root laws: bun run --silent beep check laws --shard root. The push is not counted among the host's check runs, so the step counts itself under the clone's home, where no other run looks, and takes the widths of a run alone, at most 10 tasks at once and 1 test worker."
    )
  })

  it.effect(
    "is what the step prints first",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
      const printed = yield* inTree(
        {},
        Effect.gen(function* () {
          const repo = yield* Repo
          const path = yield* Config.String("PATH")
          const mark = yield* consoleMark
          yield* runPrePushStep({
            cwd: repo.root,
            tmp: repo.root,
            step: { name: "Says nothing", args: ["-e", "0"] },
            capture: true
          }).pipe(Effect.provideService(CurrentPush, pushAt(runFile)), withEnv({ PATH: path }))
          const [logs] = yield* linesSince(mark)
          return logs
        })
      )
      expect(A.map(printed, String)).toEqual([
        "LOCAL Says nothing: bun -e 0. Counted among the host's check runs as /people/u/.cache/beep/host-runs/48213-k2j9x (this push); it starts no turbo, so it has no width to share.",
        "PASS Says nothing"
      ])
    })
  )
})

describe("a push among the host's check runs", () => {
  it.effect(
    "joins the host once for all its steps, in one file that is gone when the push ends",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
      const seen = yield* inTree(
        {},
        Effect.gen(function* () {
          const repo = yield* Repo
          const built = yield* Layer.build(HostBudget.layer)
          const host = Context.get(built, HostBudget)
          const folder = repo.join(repo.root, ".cache/beep/host-runs")
          const names = Effect.map(
            repo.entries(folder),
            A.map((entry) => entry.name)
          )
          const during = yield* Effect.scoped(
            Effect.gen(function* () {
              const push = yield* CurrentPush
              // Two steps of the push read the same push: neither joins again.
              const again = yield* CurrentPush
              return { push, again, names: yield* names }
            }).pipe(asPush)
          ).pipe(Effect.provideService(HostBudget, host), withEnv({ HOME: repo.root }))
          return { ...during, after: yield* names, root: repo.root }
        })
      )
      expect(A.map(seen.names, Str.startsWith(`${process.pid}-`))).toEqual([true])
      const file = `${seen.root}/.cache/beep/host-runs/${seen.names[0] ?? ""}`
      expect(seen.push).toEqual(
        O.some(
          PushHost.make({
            run: HostRun.make({ runs: 1, file: O.some(file) }),
            env: { BEEP_HOST_BUDGET: `${seen.root}/.config/beep/host-budget.json`, BEEP_HOST_RUN: file }
          })
        )
      )
      expect(seen.again).toEqual(seen.push)
      expect(seen.after).toEqual([])
    })
  )

  it.effect(
    "joins the host with the peak earlier pushes held, though its recording starts later",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
      const told = yield* inTree(
        {},
        Effect.gen(function* () {
          const repo = yield* Repo
          const built = yield* Layer.build(HostBudget.layer)
          const host = Context.get(built, HostBudget)
          const peak = yield* Ref.make(O.none<number>())
          const joined = Effect.service(ExpectedPeak).pipe(
            Effect.flatMap((expected) => Ref.set(peak, expected)),
            Effect.andThen(host.joined)
          )
          const none = yield* Layer.build(CheckRecorder.layerNone)
          const push = RunSubject.cases.Push.make({ via: "Hook", destination: "main", head: "a", base: "b" })
          const lines = [
            startedLine({ id: "push-1", minute: 0, subject: push }),
            endedLine({ id: "push-1", minute: 1, memory: heldMemory(20) }),
            startedLine({ id: "changed-1", minute: 2, subject: RunSubject.cases.Changed.make({ base: O.none() }) }),
            endedLine({ id: "changed-1", minute: 3, memory: heldMemory(30) })
          ]
          const recorder = CheckRecorder.of({
            ...Context.get(none, CheckRecorder),
            lines: Effect.succeed({ lines, unread: 0, file: "", archives: 0 })
          })
          yield* Effect.void.pipe(
            asPush,
            Effect.scoped,
            Effect.provideService(CheckRecorder, recorder),
            Effect.provideService(HostBudget, { ...host, joined }),
            withEnv({ HOME: repo.root })
          )
          return yield* Ref.get(peak)
        })
      )
      expect(told).toEqual(O.some(20 * 1024 * 1024))
    })
  )

  it.effect(
    "a step's runner inside the push's recording writes no record, starts no sampler and writes no run file of its own",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
      const push = `${process.ppid}-push`
      const stepRun = (recordedBy: O.Option<string>) =>
        inTree(
          {
            ".turbo/runs/.keep": "",
            "proc/meminfo": meminfoText({ total: 134217728, available: 104857600, swapTotal: 0, swapFree: 0 }),
            "host/budget.json": json({
              schema: "fleet-host-budget/v1",
              budget: { turbo_concurrency: 4, vitest_max_workers: 4 }
            }),
            [`home/.cache/beep/host-runs/${push}`]: "",
            // A stand-in turbo: it says its words, its workers, and the run files it sees while it runs.
            "bin/turbo": A.join(
              [
                "#!/bin/sh",
                "printf '%s\\n' \"$@\" > words.txt",
                "printf '%s' \"${VITEST_MAX_WORKERS-unset}\" > workers.txt",
                'ls "$HOST_RUNS" > during.txt'
              ],
              "\n"
            )
          },
          Effect.gen(function* () {
            const repo = yield* Repo
            const fs = yield* FileSystem.FileSystem
            yield* fs.chmod(repo.join(repo.root, "bin/turbo"), 0o755)
            const runs = repo.join(repo.root, "home/.cache/beep/host-runs")
            const built = yield* Layer.build(HostBudget.layerAt({ procRoot: repo.join(repo.root, "proc") }))
            const host = Context.get(built, HostBudget)
            const listings = yield* Ref.make(0)
            const records = repo.join(repo.root, "records")
            const recording = yield* Layer.build(
              CheckRecorder.layerAt({ folder: records, host: "test" }).pipe(
                Layer.provide(
                  Layer.provideMerge(ProcessMeter.layerEvery(Duration.millis(10)), tableInMemory(listings))
                ),
                Layer.provide(HostBudget.layer)
              )
            )
            const recorder = Context.get(recording, CheckRecorder)
            const oldPath = yield* Config.String("PATH")
            yield* Effect.acquireUseRelease(
              Effect.sync(() => {
                vi.stubEnv("PATH", `${repo.join(repo.root, "bin")}:${oldPath}`)
                vi.stubEnv("HOST_RUNS", runs)
                vi.stubEnv("VITEST_MAX_WORKERS", "")
              }),
              () =>
                Command.runWith(checkRunCommand, { version: "0.0.0" })(["--", "turbo", "run", "check"]).pipe(
                  Effect.provideService(CheckRecorder, recorder),
                  Effect.provideService(HostBudget, host),
                  // The step's environment as the hook gives it: the clone's home, the push's run and budget file.
                  withEnv({
                    HOME: repo.join(repo.root, "clone-home"),
                    BEEP_HOST_BUDGET: repo.join(repo.root, "host/budget.json"),
                    BEEP_HOST_RUN: repo.join(runs, push),
                    BEEP_TURBO_CEILING: "10",
                    BEEP_VITEST_CEILING: "1",
                    ...O.match(recordedBy, { onNone: () => ({}), onSome: (id) => ({ BEEP_CHECK_RECORDED_BY: id }) })
                  })
                ),
              () => Effect.sync(() => vi.unstubAllEnvs())
            )
            const words = yield* repo.text(repo.join(repo.root, "words.txt"))
            const during = yield* repo.text(repo.join(repo.root, "during.txt"))
            return {
              words: Str.split("\n")(words),
              workers: yield* repo.text(repo.join(repo.root, "workers.txt")),
              during: A.filter(Str.split("\n")(during), Str.isNonEmpty),
              recorded: yield* fs.exists(records),
              sampled: yield* Ref.get(listings),
              cloneHome: yield* fs.exists(repo.join(repo.root, "clone-home/.cache"))
            }
          }).pipe(Effect.scoped)
        )
      const inPush = yield* stepRun(O.some("mi4x-1a2b"))
      // Counted as the push: the push's file is the only one while it runs, none of the clone's home.
      expect(inPush.during).toEqual([push])
      expect(inPush.cloneHome).toBe(false)
      // The real budget file's 4 wide, capped at 1 worker; nothing recorded, nothing sampled.
      expect(A.filter(inPush.words, Str.startsWith("--concurrency"))).toEqual(["--concurrency=4"])
      expect(inPush.workers).toBe("1")
      expect([inPush.recorded, inPush.sampled]).toEqual([false, 0])
      // The same run outside a recording records and samples: the two counts above measure something.
      const alone = yield* stepRun(O.none())
      expect(alone.recorded).toBe(true)
      expect(alone.sampled).toBeGreaterThan(0)
    })
  )
})

describe("the draft path", () => {
  /** What the check's runner prints on standard error when a task fails, as the step captures it. */
  const failed = (input: { readonly cwd: string; readonly task: string; readonly said: string }) =>
    A.join(
      [
        "\nCheck failures",
        checkSentence(
          CheckFinding.cases.TaskFailed.make({
            task: input.task,
            exitCode: O.some(1),
            error: O.none(),
            log: ".turbo/runs/abc.log",
            lines: [
              FixLine.make({
                file: O.some(`${input.cwd}/packages/review/src/Model.ts`),
                line: O.some(12),
                text: input.said
              })
            ],
            shown: 1
          })
        ).text,
        checkSentence(CheckFinding.cases.Counted.make({ attempted: 3, failed: 1 })).text
      ],
      "\n"
    )
  const proofs: PrePushStep = {
    name: "CI model proofs",
    args: ["run", "--silent", "beep", "check", "run", "--", "turbo", "run", "prove", "--summarize"],
    ceilings: Ceilings.make({ turbo: 2, vitest: O.none() })
  }
  const laws: PrePushStep = {
    name: "CI root laws",
    args: ["run", "--silent", "beep", "check", "laws", "--shard", "root"],
    ceilings: Ceilings.make({ turbo: 10, vitest: O.some(1) }),
    draftable: true
  }
  const refusedFor = (name: string) =>
    RepoError.make({
      path: name,
      message: `Draft refused: ${name} did not reproduce the same exit and diagnostic on untouched main 0123abc.`
    })
  const refused = refusedFor("CI root laws")

  it.effect(
    "lets a draft carry only the laws and packages steps, which reached it through the runner before",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
      const plan = yield* planWith({ documents: false, stage: "reached" })
      expect(
        A.map(
          A.filter(plan, (step) => step.draftable === true),
          (step) => step.name
        )
      ).toEqual([
        "CI documentation laws",
        "CI root laws",
        "CI packages (CLI)",
        "CI packages (catalog domain)",
        "CI CLI tests (second set)",
        "CI CLI tests (third set)",
        "CI packages (the app)",
        "CI app tests (the page)",
        "CI packages (app companions and github-actions)",
        "CI packages (the agent record)",
        "CI packages (documentation site)",
        "CI packages (drivers)",
        "CI packages (heaviest modeling packages)",
        "CI packages (modeling packages)",
        "CI packages (the short packages)",
        "CI packages (other workspaces)"
      ])
    })
  )

  it("keeps a laws step that fails the same way on main through the runner, its diagnostic the receipt", () => {
    const verdict = draftVerdict({
      step: laws,
      base: "0123abc",
      merged: {
        cwd: "/m",
        result: { code: 1, stdout: "", stderr: failed({ cwd: "/m", task: "@x/review#lint", said: "x" }) }
      },
      main: {
        cwd: "/b",
        result: { code: 1, stdout: "", stderr: failed({ cwd: "/b", task: "@x/review#lint", said: "x" }) }
      }
    })
    assertSuccess(
      verdict,
      A.join(
        [
          "- CI root laws exited 1 on both the prospective merge and untouched main. Each reported:",
          "",
          "    @x/review#lint (exit 1)",
          "      <checkout>/packages/review/src/Model.ts:12  x"
        ],
        "\n"
      )
    )
  })

  it("refuses a step newly routed through the runner, as before, though main reproduces its failure", () => {
    assertFailure(
      draftVerdict({
        step: proofs,
        base: "0123abc",
        merged: {
          cwd: "/m",
          result: { code: 1, stdout: "", stderr: failed({ cwd: "/m", task: "@x/review#prove", said: "x" }) }
        },
        main: {
          cwd: "/b",
          result: { code: 1, stdout: "", stderr: failed({ cwd: "/b", task: "@x/review#prove", said: "x" }) }
        }
      }),
      refusedFor("CI model proofs")
    )
  })

  it("refuses, naming the step, a failure main does not reproduce, a different diagnostic, or none to compare", () => {
    const merged = {
      cwd: "/m",
      result: { code: 1, stdout: "", stderr: failed({ cwd: "/m", task: "@x/review#lint", said: "x" }) }
    }
    // Main passes the step.
    assertFailure(
      draftVerdict({
        step: laws,
        base: "0123abc",
        merged,
        main: { cwd: "/b", result: { code: 0, stdout: "", stderr: "" } }
      }),
      refused
    )
    // Main fails it with another diagnostic.
    assertFailure(
      draftVerdict({
        step: laws,
        base: "0123abc",
        merged,
        main: {
          cwd: "/b",
          result: { code: 1, stdout: "", stderr: failed({ cwd: "/b", task: "@x/review#lint", said: "y" }) }
        }
      }),
      refused
    )
    // A failure with no runner's summary, as a step that called turbo directly printed: refused before, and still.
    assertFailure(
      draftVerdict({
        step: laws,
        base: "0123abc",
        merged: { cwd: "/m", result: { code: 1, stdout: "", stderr: "turbo: 1 task failed" } },
        main: { cwd: "/b", result: { code: 1, stdout: "", stderr: "turbo: 1 task failed" } }
      }),
      refused
    )
  })
})

describe("the push's widths on this host's budget", () => {
  /** The workstation's budget file (turbo 4, vitest 4) on its 48 CPUs, with a step's ceilings as the step reads them. */
  const hostWith = (step: PrePushStep) => {
    const env = O.match(O.fromNullishOr(step.ceilings), { onNone: () => ({}), onSome: ceilingsEnv })
    return HostReadings.make({
      turboVariable: O.none(),
      vitestVariable: O.none(),
      file: O.some(
        HostBudgetFile.make({
          schema: "fleet-host-budget/v1",
          budget: { turbo_concurrency: 4, vitest_max_workers: 4 }
        })
      ),
      cpus: 48,
      memoryBytes: 128 * 1024 ** 3,
      turboCeiling: R.get(env, "BEEP_TURBO_CEILING"),
      vitestCeiling: R.get(env, "BEEP_VITEST_CEILING")
    })
  }
  /** A step's two widths, beside `runs - 1` other check runs; check laws' root shard splits its part in two lanes. */
  const widthsOf = (input: { readonly step: PrePushStep; readonly runs: number }): string => {
    const { step, runs } = input
    const widths = runWidths({
      args: [],
      host: hostWith(step),
      run: HostRun.make({ runs, file: O.none() }),
      lanes: step.name === "CI root laws" ? 2 : 1
    })
    return `${Width.widthText(widths.turbo)}x${Width.widthText(widths.vitest)}`
  }

  it.effect(
    "never go above the budget file or the step's ceilings, alone or beside one other run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
      const plan = yield* planWith({ documents: false, stage: "reached" })
      const table = A.map(plan, (step) =>
        step.ceilings === undefined && !A.contains(step.args, "turbo")
          ? [step.name, "no turbo", "no turbo"]
          : [step.name, widthsOf({ step, runs: 1 }), widthsOf({ step, runs: 2 })]
      )
      expect(table).toEqual([
        ["CI documentation laws", "2x1", "2x1"],
        // Each of its two turbo runs: 10x1 each before, whatever ran beside it.
        ["CI root laws", "3x1", "2x1"],
        ["CI domain verification", "no turbo", "no turbo"],
        ["CI packages (CLI)", "2x2", "2x2"],
        ["CI packages (catalog domain)", "2x2", "2x2"],
        ["CI CLI tests (second set)", "2x1", "2x1"],
        ["CI CLI tests (third set)", "2x1", "2x1"],
        ["CI packages (the app)", "2x2", "2x2"],
        ["CI app tests (the page)", "2x2", "2x2"],
        ["CI packages (app companions and github-actions)", "2x1", "2x1"],
        ["CI packages (the agent record)", "2x1", "2x1"],
        ["CI packages (documentation site)", "2x1", "2x1"],
        ["CI packages (drivers)", "2x1", "2x1"],
        ["CI packages (heaviest modeling packages)", "2x1", "2x1"],
        ["CI packages (modeling packages)", "2x1", "2x1"],
        ["CI packages (the short packages)", "2x1", "2x1"],
        ["CI packages (other workspaces)", "2x1", "2x1"],
        ["CI static reference", "no turbo", "no turbo"],
        ["CI kit and Result controls", "no turbo", "no turbo"],
        ["CI data grid", "no turbo", "no turbo"],
        ["CI catalog web", "2x1", "2x1"],
        ["CI slow tests (first)", "2x2", "2x2"],
        ["CI slow tests (second)", "2x2", "2x2"],
        ["CI slow tests (third)", "2x2", "2x2"],
        ["CI slow tests (fourth)", "2x2", "2x2"],
        ["CI slow tests (other workspaces)", "2x2", "2x2"],
        ["CI slow tests (CLI and access host)", "2x2", "2x2"],
        ["CI slow tests (app-map attack)", "2x2", "2x2"],
        ["CI two reviewers", "no turbo", "no turbo"],
        ["CI browser accounts", "no turbo", "no turbo"],
        ["CI username", "no turbo", "no turbo"],
        ["CI browser handoff", "no turbo", "no turbo"],
        ["CI import series", "no turbo", "no turbo"],
        // Vitest's own default reached these before: no VITEST_MAX_WORKERS was given them.
        ["CI model proofs", "2x4", "2x2"],
        ["CI model search", "2x4", "2x2"],
        ["CI model fold", "2x4", "2x2"],
        ["CI model fold (second set)", "2x4", "2x2"],
        ["CI model mutants", "2x2", "2x2"],
        ["CI vocabulary reasoner", "4x4", "3x2"],
        ["Fallow audit", "no turbo", "no turbo"],
        ["Fallow test functions", "no turbo", "no turbo"],
        ["Fallow security candidates (advisory findings)", "no turbo", "no turbo"],
        ["Preview production bundle", "2x4", "2x2"],
        ["Preview Wrangler bundle dry run", "no turbo", "no turbo"]
      ])
    })
  )

  it.effect(
    "runs only narrowed tasks in `prePushPlan` and omits `CI static reference` and the CLI's other test sets when excluded",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
      const lintIds: ReadonlyArray<(typeof partitions)[number]["id"]> = [
        "rest-longest",
        "rest-catalog-domain",
        "rest-drivers",
        "rest-modeling-heavy",
        "rest-modeling",
        "rest-others",
        "rest-short",
        "rest-docs",
        "rest-app",
        "rest-app-companions",
        "rest-agent-record",
        "laws-promises",
        "laws-ledgers",
        "laws-scratch",
        "laws-code",
        "laws-heavy",
        "laws-operations",
        "laws-configs",
        "laws-root",
        "web"
      ]
      const narrowedPlan = CiPlan.make({
        event: "pull_request",
        allocated: A.map(lintIds, (partition) =>
          Allocation.make({
            partition,
            why: "lint only",
            tasks: A.contains(
              [
                "rest-longest",
                "rest-catalog-domain",
                "rest-drivers",
                "rest-modeling-heavy",
                "rest-modeling",
                "rest-others",
                "rest-short",
                "rest-docs",
                "rest-app",
                "rest-app-companions",
                "rest-agent-record",
                "web"
              ],
              partition
            )
              ? O.some(["lint"])
              : O.none()
          })
        ),
        leftOut: A.map(
          A.filter(
            A.map(partitions, (partition) => partition.id),
            (id) => !A.contains(lintIds, id)
          ),
          (partition) =>
            LeftOut.make({
              partition,
              reason: LeftOutReason.cases.NotReached.make({ sentence: "not reached" })
            })
        )
      })
      const encoded = yield* CiPlan.FromJson.encodeEffect(narrowedPlan)
      const steps = yield* inTree(
        {
          "bin/bun": '#!/bin/sh\n[ "$4" = "ci" ] && [ "$5" = "plan" ] || exit 1\ncat profile.txt\n',
          "profile.txt": `plan=${encoded}\n`
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          const fs = yield* FileSystem.FileSystem
          yield* fs.chmod(repo.join(repo.root, "bin/bun"), 0o755)
          return yield* prePushPlan({ cwd: repo.root, base: "0123abc", stage: "reached" }).pipe(
            withEnv({ PATH: `${repo.join(repo.root, "bin")}:/usr/bin:/bin` })
          )
        })
      )
      const names = A.map(steps, (step) => step.name)
      expect(names).not.toContain("CI CLI tests (second set)")
      expect(names).not.toContain("CI CLI tests (third set)")
      expect(names).not.toContain("CI static reference")
      const docsStep = A.findFirst(steps, (step) => step.name === "CI packages (documentation site)")
      expect(O.map(docsStep, (step) => checkedWords(step.args))).toEqual(
        O.some(["run", "lint", "--filter=@inventory/docs", "--summarize", "--continue"])
      )
      const webStep = A.findFirst(steps, (step) => step.name === "CI catalog web")
      expect(O.map(webStep, (step) => checkedWords(step.args))).toEqual(
        O.some(["run", "lint", "--filter=@inventory/catalog-web", "--summarize", "--continue"])
      )
    })
  )
})
