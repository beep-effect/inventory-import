/**
 * The deploy workflow as decided (the guide "Releasing and deploying"), read from the file GitHub runs and
 * parsed as YAML, so a line that is commented out is not there and a job is found by its name whatever its name is.
 * It holds what starts the workflow, which job runs on which event, in which environment, with which secrets, and
 * every step of every job in order: each action with its version and what it is given, each command and each guard's
 * whole script word for word, and each step's own condition. A step added, moved, swapped or switched off in any job
 * fails here. The shell guard in it (the refusal of every stage but a preview) and the step that shows a deploy's plan
 * are run, not only read. What an action does is not read: its name and version are.
 * No runner is started: `release verify-head`'s own tests hold the guard that the release-tag job runs, and `Ci.test.ts`
 * runs the two that are commands, staging's "unless a newer commit passed" (`ci staging-turn`) and production's "still the release
 * branch's head" after the approval (`ci release-head`), on the cases this file ran them on as shell.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { parse } from "yaml"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { nightRedLabel, recoveredLabel } from "../src/commands/Ci/Ci.rules.ts"
import { fallowGroups } from "../src/commands/Ci/FallowGroups.data.ts"
import { scanParts } from "../src/commands/Ci/SimilarCode.task.ts"
import { TESTED_MAIN_STEP, WORK_STEP } from "../src/commands/Pr/PrMerge.rules.ts"
import { backfillWaitSource, modelRuntimeSource, workflowsFolder } from "./support/rootSources.ts"
import { inTree } from "./support/tree.ts"

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

class Step extends S.Opaque<Step, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.optionalKey(S.String),
    id: S.optionalKey(S.String),
    if: S.optionalKey(S.String),
    uses: S.optionalKey(S.String),
    run: S.optionalKey(S.String),
    with: S.optionalKey(S.Record(S.String, S.Unknown)),
    env: S.optionalKey(S.Record(S.String, S.String))
  })
) {}

class Job extends S.Opaque<Job, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String,
    if: S.String,
    needs: S.optionalKey(S.String),
    "runs-on": S.String,
    "timeout-minutes": S.Int,
    environment: S.optionalKey(S.String),
    permissions: S.optionalKey(S.Record(S.String, S.String)),
    outputs: S.optionalKey(S.Record(S.String, S.String)),
    concurrency: S.optionalKey(S.Struct({ group: S.String, "cancel-in-progress": S.Boolean })),
    env: S.optionalKey(S.Record(S.String, S.String)),
    steps: S.Array(Step)
  })
) {}

/** Every key a workflow of ours has: one more (a `concurrency` for the whole workflow, say) fails the decode. */
class Workflow extends S.Opaque<Workflow, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String,
    on: S.Unknown,
    permissions: S.Unknown,
    jobs: S.Record(S.String, Job)
  })
) {}

class CallerWorkflow extends S.Opaque<CallerWorkflow, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String,
    on: S.Unknown,
    permissions: S.Unknown,
    jobs: S.Struct({
      fleet: S.Struct({
        name: S.String,
        if: S.String,
        uses: S.String,
        permissions: S.Record(S.String, S.String),
        secrets: S.String
      })
    })
  })
) {}

/** A workflow's text, from the repository's root. */
const text = Effect.fn("text")(function* (name: string): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  return yield* repo.text(repo.join(repo.root, workflowsFolder, name))
})

/** The pull request's preview, a job of CI's workflow that its plan starts, parsed alone. */
const ciPreview = Effect.gen(function* () {
  const source = yield* text("fleet-ci.yml")
  const parsed = yield* S.decodeUnknownEffect(S.Struct({ jobs: S.Struct({ preview: S.Unknown }) }))(parse(source))
  return yield* S.decodeUnknownEffect(Job, { onExcessProperty: "error" })(parsed.jobs.preview)
})

/**
 * The deploy workflow, parsed, with the preview's job beside its own: every deploy and its removal, wherever its
 * workflow is. A key the schema does not name is an error, not ignored.
 */
const deploy = Effect.gen(function* () {
  const callerSource = yield* text("deploy.yml")
  const caller = yield* S.decodeUnknownEffect(CallerWorkflow, { onExcessProperty: "error" })(parse(callerSource))
  expect(caller.jobs.fleet.name).toBe("Fleet")
  expect(caller.jobs.fleet.if).toBe(
    "${{ ((github.event_name != 'pull_request' && github.event_name != 'pull_request_target') || github.event.pull_request.head.repo.full_name == github.repository) && (github.event_name != 'workflow_run' || github.event.workflow_run.head_repository.full_name == github.repository) }}"
  )
  expect(caller.jobs.fleet.uses).toBe("beep-effect/inventory-import/.github/workflows/fleet-deploy.yml@main")
  expect(caller.jobs.fleet.permissions).toEqual({ contents: "read", actions: "read" })
  expect(caller.jobs.fleet.secrets).toBe("inherit")
  const calleeSource = yield* text("fleet-deploy.yml")
  const callee = yield* S.decodeUnknownEffect(Workflow, { onExcessProperty: "error" })(parse(calleeSource))
  expect(callee.on).toEqual({ workflow_call: null })
  expect(callee.permissions).toEqual({ contents: "read" })
  const preview = yield* ciPreview
  return { on: caller.on, permissions: caller.permissions, jobs: R.set(callee.jobs, "preview", preview) }
})

/** A step, read only for the command it runs. */
class Command extends S.Opaque<Command, { readonly brand: unique symbol }>()(
  S.Struct({ run: S.optionalKey(S.String) })
) {}

/** What says that a job deploys, or removes what a deploy made: its environment, or a command it runs. */
class DeployingJob extends S.Opaque<DeployingJob, { readonly brand: unique symbol }>()(
  S.Struct({
    if: S.optionalKey(S.Union([S.String, S.Boolean])),
    environment: S.optionalKey(S.String),
    steps: Command.pipe(S.Array, S.optionalKey)
  })
) {}

/** A workflow, read only for the jobs that may deploy. */
class DeployingJobs extends S.Opaque<DeployingJobs, { readonly brand: unique symbol }>()(
  S.Struct({ jobs: S.Record(S.String, DeployingJob) })
) {}

/** Whether an environment is one a deploy uses: any but the shared cache's, whose jobs only write what they built. */
const namesADeployEnvironment = (environment: O.Option<string>): boolean =>
  O.exists(environment, (name) => !Str.includes("'turbo-cache-write'")(name))

/** Whether a job that deploys, or removes what a deploy made, starts on no event; none for any other job. */
const whetherOff = (job: DeployingJob): O.Option<boolean> =>
  namesADeployEnvironment(O.fromUndefinedOr(job.environment)) ||
  A.some(job.steps ?? [], (step) => O.isSome(Str.match(/\b(?:alchemy|wrangler) (?:deploy|destroy)\b/)(step.run ?? "")))
    ? O.some(Str.startsWith(paused)(flat(String(job.if ?? ""))))
    : O.none()

/** Every job of a workflow that deploys or removes a stage, by its file and name, with whether it is off. */
const deployingJobsOf = Effect.fn("deployingJobsOf")(function* (
  file: string
): Effect.fn.Return<ReadonlyArray<readonly [string, boolean]>, RepoError | S.SchemaError, Repo> {
  const source = yield* text(file)
  const { jobs } = yield* S.decodeUnknownEffect(DeployingJobs)(parse(source))
  return A.map(R.toEntries(R.filterMap(jobs, Filter.fromPredicateOption(whetherOff))), ([name, off]) => [
    `${file}: ${name}`,
    off
  ])
})

/** The three jobs that deploy, each of which waits for the model's new views to be filled. */
// literal-case: job names of the deploy workflow
const deploys = ["preview", "staging", "production"] as const

/**
 * How long a deploy waits for a backfill, in seconds, as the model's Worker states it (`backfillWait`, in
 * the model app's `BackfillWait.data.ts`, which its platform is given as `backfillTimeout`); none when it states none.
 */
const statedWait = (source: string) =>
  O.flatMap(Str.match(/export const backfillWait = Duration\.minutes\((\d+)\)/)(source), (found) =>
    O.fromUndefinedOr(found[1]).pipe(
      O.flatMap(Num.parse),
      O.map((minutes) => minutes * 60)
    )
  )

/** For each deploy job, whether its limit is longer than the wait; none for a job not there or a wait not stated. */
const againstTheWait: {
  (wait: O.Option<number>): (jobs: R.ReadonlyRecord<string, Job>) => A.NonEmptyReadonlyArray<O.Option<string>>
  (jobs: R.ReadonlyRecord<string, Job>, wait: O.Option<number>): A.NonEmptyReadonlyArray<O.Option<string>>
} = dual(2, (jobs: R.ReadonlyRecord<string, Job>, wait: O.Option<number>): A.NonEmptyReadonlyArray<O.Option<string>> =>
  A.map(deploys, (name) =>
    R.get(jobs, name).pipe(
      O.zipWith(wait, (job, seconds) => job["timeout-minutes"] * 60 > seconds),
      O.map((longer) => `${name}: ${longer ? "longer than the wait" : "cut off first"}`)
    )
  )
)

/** One line: a condition written over several lines reads as one. */
const flat = (value: string) => Str.trim(Str.replace(/\s+/g, " ")(value))

const greenRelease =
  "github.event_name == 'workflow_run' && github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.event == 'push' && startsWith(github.event.workflow_run.head_branch, 'release/') && github.event.workflow_run.head_repository.full_name == github.repository"
const ownPullRequest = "github.event.pull_request.head.repo.full_name == github.repository"
// Deployments are paused: no job that deploys, removes a stage or clears a release starts on any event until this is
// taken out of its condition.
const paused = "false && "
const greenMain =
  "github.event_name == 'workflow_run' && github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.event == 'push' && github.event.workflow_run.head_branch == 'main' && github.event.workflow_run.head_repository.full_name == github.repository"
const install = "bun install --frozen-lockfile"
const maskEmails = "bun run --silent beep ci mask-deploy-emails"
// Each deploy's plan, shown before it: the tool's answer is the step's, after what it printed is in the log.
const showThePlan = (
  stage: string
) => `bunx alchemy deploy --stage ${stage} --dry-run --yes > "$RUNNER_TEMP/plan.txt" 2>&1 && said=0 || said=$?
cat "$RUNNER_TEMP/plan.txt"
exit "$said"
`
const planGuard = 'bun run beep infra plan-check "$RUNNER_TEMP/plan.txt"'
// The preview's people, seeded after its deploy from the deployment's own public outputs.
const seedThePreview = `ALCHEMY_LOG_LEVEL=error bunx --no-install alchemy state read "inventory/$STAGE/output" > "$RUNNER_TEMP/seed-output.json"
bun run beep app seed --stage "$STAGE" --deployment-file "$RUNNER_TEMP/seed-output.json"
`
const requireStagingCutover = `if [ "$STAGING_DEPLOY_ENABLED" != true ]; then
  echo "::error::Staging is disabled. Verify the isolated staging cutover before setting STAGING_DEPLOY_ENABLED=true in the staging environment."
  exit 1
fi
`
const stagingPlanGuard = `${planGuard} --require-existing-data`
const deployStaging =
  "bunx alchemy deploy --stage staging --yes --retain-protected-resource Database=Cloudflare.D1Database --retain-protected-resource ModelWorker=Cloudflare.Worker --allow-added-storage ModelWorker=Access.Domain --allow-added-storage ModelWorker=Knowledge.Domain"

// The shell guard, word for word as the file has it: a line added to it (a second command after its `esac`, say)
// fails the step list below, whatever the script still exits with.
const refusePreviewOnly = `case "$STAGE" in
  pr-[1-9]|pr-[1-9][0-9]|pr-[1-9][0-9][0-9]|pr-[1-9][0-9][0-9][0-9]|pr-[1-9][0-9][0-9][0-9][0-9]|pr-[1-9][0-9][0-9][0-9][0-9][0-9]) ;;
  *) echo "Refusing to destroy \\"$STAGE\\": only pr-<number> may be destroyed by a workflow." >&2; exit 1 ;;
esac
`
// The two guards that are commands (Ci.command.ts), each told the commit CI checked.
const unlessANewerPassed = 'bun run beep ci staging-turn "$CHECKED"'
const onlyTheBranchsHead = 'bun run beep ci release-head "$BRANCH" "$TAG" "$CHECKED"'

layer(here)("every workflow, while deployments are paused", (it) => {
  it.effect(
    "has these jobs that deploy or remove a stage, and each one is off",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const repo = yield* Repo
      const files = yield* repo.entries(repo.join(repo.root, workflowsFolder))
      const found = yield* Effect.forEach(files, (file) => deployingJobsOf(file.name), { concurrency: 1 })
      expect(R.fromEntries(A.flatten(found))).toEqual({
        "fleet-auth-integration.yml: providers": true,
        "fleet-auth-integration.yml: stage": true,
        "fleet-auth-integration.yml: remove-stage": true,
        "fleet-ci.yml: preview": true,
        "fleet-deploy.yml: cleanup": true,
        "fleet-deploy.yml: staging": true,
        "fleet-deploy.yml: production": true
      })
    })
  )
})

layer(here)("the deploy workflow", (it) => {
  it.effect(
    "starts on pull request close or completed CI on main or a release branch and allows only previews to write pull requests",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const workflow = yield* deploy
      expect(workflow.on).toEqual({
        pull_request: { types: ["closed"] },
        workflow_run: { workflows: ["CI"], types: ["completed"], branches: ["main", "release/**"] }
      })
      expect(workflow.permissions).toEqual({ contents: "read" })
      // Staging's guard asks GitHub for main's last passing run, so that job alone may also read the runs.
      expect(R.map(workflow.jobs, (job) => job.permissions ?? {})).toEqual({
        preview: { contents: "read", "pull-requests": "write" },
        cleanup: {},
        staging: { contents: "read", actions: "read" },
        "release-tag": {},
        production: {}
      })
    })
  )

  it.effect(
    "has five jobs, every one off while deployments are paused, each on its own event once they resume, and production only after the release's guard named a tag",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const { jobs } = yield* deploy
      expect(R.map(jobs, (job) => flat(job.if))).toEqual({
        preview: `${paused}github.event_name == 'pull_request' && github.event.action != 'closed' && ${ownPullRequest} && contains(fromJSON(needs.plan.outputs.started || '[]'), 'preview')`,
        cleanup: `${paused}github.event_name == 'pull_request' && github.event.action == 'closed' && ${ownPullRequest}`,
        staging: `${paused}${greenMain}`,
        "release-tag": `${paused}${greenRelease}`,
        production: `${paused}needs.release-tag.outputs.tag != ''`
      })
      // The tag the guard names is the one its verify step wrote, and nothing else.
      expect(R.map(jobs, (job) => job.outputs ?? {})).toEqual({
        preview: {},
        cleanup: {},
        staging: {},
        "release-tag": { tag: "${{ steps.verify.outputs.tag }}" },
        production: {}
      })
      expect(R.map(jobs, (job) => O.getOrElse(O.fromUndefinedOr(job.needs), () => "nothing"))).toEqual({
        preview: "plan",
        cleanup: "nothing",
        staging: "nothing",
        "release-tag": "nothing",
        production: "release-tag"
      })
    })
  )

  it.effect(
    "gives each job its environment and only that environment's secrets: the model key to production alone, and none to the tag's guard",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const { jobs } = yield* deploy
      expect(R.map(jobs, (job) => O.getOrElse(O.fromUndefinedOr(job.environment), () => "none"))).toEqual({
        preview: "preview",
        cleanup: "preview",
        staging: "staging",
        "release-tag": "none",
        production: "production"
      })
      // Every secret and variable a job reads, in its own settings or a step's.
      const references = (job: Job) =>
        A.flatMap([job.env ?? {}, ...A.map(job.steps, (step) => step.env ?? {})], (settings) =>
          A.flatMap(R.values(settings), (value) =>
            A.flatMap(A.fromIterable(Str.matchAll(/\$\{\{([\s\S]*?)\}\}/g)(value)), (expr) =>
              A.map(
                A.fromIterable(Str.matchAll(/\b(secrets|vars)\.([A-Z_]+)\b/g)(expr[1] ?? "")),
                (found) => `${found[1]}.${found[2]}`
              )
            )
          )
        )
      const read = (job: Job) => A.sort(A.dedupe(references(job)), Str.Order)
      expect(R.map(jobs, read)).toEqual({
        preview: [
          "secrets.AUTH_PREVIEW_FROM",
          "secrets.AUTH_PREVIEW_RESEND_KEY",
          "secrets.CLOUDFLARE_API_TOKEN",
          "secrets.DISCORD_CLIENT_SECRET",
          "secrets.PREVIEW_ACCESS",
          "secrets.PREVIEW_AGENT_CLIENT_ID",
          "secrets.PREVIEW_AGENT_CLIENT_SECRET",
          "secrets.PREVIEW_AGENT_TOKEN_ID",
          "secrets.PREVIEW_TEST_ACCOUNT_PASSWORD",
          "secrets.SEED_OPERATOR_EMAIL",
          "secrets.SEED_OPERATOR_PASSWORD",
          "vars.CLOUDFLARE_ACCOUNT_ID",
          "vars.DISCORD_CLIENT_ID"
        ],
        cleanup: ["secrets.CLOUDFLARE_API_TOKEN", "vars.CLOUDFLARE_ACCOUNT_ID"],
        staging: [
          "secrets.GIT_MIRROR_TOKEN",
          "secrets.KNOWLEDGE_GITHUB_TOKEN",
          "secrets.NEON_API_KEY",
          "secrets.SIGN_UP",
          "secrets.STAGING_CLOUDFLARE_API_TOKEN",
          "secrets.STAGING_TEST_ACCOUNT_PASSWORD",
          "secrets.TELEMETRY_COLLECTOR_AUTHORIZATION",
          "vars.KNOWLEDGE_GITHUB_ORGANIZATION",
          "vars.PREVIEW_CLOUDFLARE_ACCOUNT_ID",
          "vars.PRODUCTION_CLOUDFLARE_ACCOUNT_ID",
          "vars.STAGING_AUTH_NEON_ORG",
          "vars.STAGING_AUTH_STORE",
          "vars.STAGING_CLOUDFLARE_ACCOUNT_ID",
          "vars.STAGING_DEPLOY_ENABLED",
          "vars.TELEMETRY_COLLECTOR_URL",
          "vars.TELEMETRY_TRACE_SAMPLING_RATE"
        ],
        "release-tag": [],
        production: [
          "secrets.AUTH_OPERATOR_EMAILS",
          "secrets.CLOUDFLARE_API_TOKEN",
          "secrets.DEMO_MAIL",
          "secrets.DISCORD_BOT_TOKEN",
          "secrets.DISCORD_CLIENT_SECRET",
          "secrets.KNOWLEDGE_GITHUB_TOKEN",
          "secrets.OPENROUTER_API_KEY",
          "secrets.PROFILE_VERIFICATION_MAIL",
          "secrets.SIGN_UP",
          "secrets.TELEMETRY_COLLECTOR_AUTHORIZATION",
          "secrets.TYPESAFE_AI_API_KEY",
          "vars.CLOUDFLARE_ACCOUNT_ID",
          "vars.DEPLOY_WITHOUT_MODEL_KEY",
          "vars.DISCORD_CLIENT_ID",
          "vars.KNOWLEDGE_GITHUB_ORGANIZATION",
          "vars.TELEMETRY_COLLECTOR_URL",
          "vars.TELEMETRY_TRACE_SAMPLING_RATE"
        ]
      })
      // No secret is read anywhere else in fleet-deploy.yml: not in a command, not in a step's `with`.
      const source = yield* text("fleet-deploy.yml")
      expect(A.length(Str.split("secrets.")(source)) - 1).toBe(
        A.length(
          A.flatMap(R.values(R.map(R.remove(jobs, "preview"), references)), A.filter(Str.startsWith("secrets.")))
        )
      )
    })
  )

  it.effect(
    "runs these commands and no other: production's stage is deployed by the production job alone, and only a preview is ever destroyed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const { jobs } = yield* deploy
      // A step's command as one line each, so the two guards' scripts are named here and run below.
      const commands = (job: Job) =>
        A.flatMap(job.steps, (step) =>
          step.run === undefined ? [] : [step.name === undefined ? step.run : `(${step.name})`]
        )
      expect(R.map(jobs, commands)).toEqual({
        preview: [
          install,
          maskEmails,
          "(The plan holds this job's work)",
          "(Show the plan)",
          "(Stop a plan that loses the database)",
          "(Deploy the preview)",
          "(Seed the preview's people)"
        ],
        cleanup: ["(Refuse any stage but a preview)", install, "(Destroy the preview)"],
        staging: [
          install,
          maskEmails,
          "(Deploy unless a newer commit of main passed)",
          "(Require staging cutover)",
          "(Show the plan)",
          "(Require the existing database and model Worker)",
          "(Deploy staging)",
          "(Mirror the public branches and tags)"
        ],
        "release-tag": ["(Fetch the tags as pushed)", install, "(Refuse a release that is not one)"],
        production: [
          install,
          maskEmails,
          "(Deploy only a release that is still its branch's head)",
          "(Show the plan)",
          "(Stop a plan that loses the database)",
          "(Deploy production)"
        ]
      })
      const named: {
        (name: string): (job: string) => string
        (job: string, name: string): string
      } = dual(2, (job: string, name: string) =>
        R.get(jobs, job).pipe(
          O.flatMap((one) =>
            O.flatMap(
              A.findFirst(one.steps, (step) => step.name === name),
              (step) => O.fromUndefinedOr(step.run)
            )
          ),
          O.getOrElse(() => "no such step")
        )
      )
      expect({
        preview: named("preview", "Deploy the preview"),
        cleanup: named("cleanup", "Destroy the preview"),
        staging: named("staging", "Deploy staging"),
        fetch: named("release-tag", "Fetch the tags as pushed"),
        guard: named("release-tag", "Refuse a release that is not one"),
        production: named("production", "Deploy production")
      }).toEqual({
        preview: 'bunx alchemy deploy --stage "$STAGE" --yes',
        cleanup: 'bunx alchemy destroy --stage "$STAGE" --yes',
        staging: deployStaging,
        fetch: "git fetch --force --tags origin",
        guard: 'bun run beep release verify-head "$BRANCH" "$CHECKED" --output "$GITHUB_OUTPUT"',
        production: "bunx alchemy deploy --stage prod --yes"
      })
      // The stage a preview's two jobs name is the pull request's, and nothing else sets a stage.
      const stages = (job: Job) =>
        A.filterMap(
          [job.env ?? {}, ...A.map(job.steps, (step) => step.env ?? {})],
          Filter.fromPredicateOption((settings) => R.get(settings, "STAGE"))
        )
      expect(R.map(jobs, stages)).toEqual({
        preview: ["pr-${{ github.event.pull_request.number }}"],
        cleanup: ["pr-${{ github.event.pull_request.number }}"],
        staging: [],
        "release-tag": [],
        production: []
      })
    })
  )

  it.effect(
    "checks out what each job is about: CI's commit for staging and for production, and main's code with every branch for the release's guard",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const { jobs } = yield* deploy
      const checkout = (job: Job) =>
        A.flatMap(job.steps, (step) => (step.uses === "actions/checkout@v7" ? [step.with ?? {}] : []))
      expect(R.map(jobs, checkout)).toEqual({
        // The whole history: the plan the preview derives again compares the pull request with its base.
        preview: [{ "fetch-depth": 0 }],
        cleanup: [{}],
        // The whole history: staging's guard asks git which of two commits of main is the newer.
        staging: [{ ref: "${{ github.event.workflow_run.head_sha }}", "fetch-depth": 0 }],
        "release-tag": [{ ref: "main", "fetch-depth": 0 }],
        production: [{ ref: "${{ github.event.workflow_run.head_sha }}" }]
      })
      // The guard is told the branch and the commit as values, and writes the tag as its step's output.
      const verify = R.get(jobs, "release-tag").pipe(
        O.flatMap((job) => A.findFirst(job.steps, (step) => step.name === "Refuse a release that is not one")),
        O.getOrThrow
      )
      expect({ id: verify.id, env: verify.env }).toEqual({
        id: "verify",
        env: {
          BRANCH: "${{ github.event.workflow_run.head_branch }}",
          CHECKED: "${{ github.event.workflow_run.head_sha }}"
        }
      })
      // The refusal is the cleanup's first step, before any code of the pull request is checked out.
      expect(
        A.map(R.get(jobs, "cleanup").pipe(O.getOrThrow).steps, (step) => step.name ?? step.uses ?? step.run)
      ).toEqual([
        "Refuse any stage but a preview",
        "actions/checkout@v7",
        "actions/setup-node@v7",
        "oven-sh/setup-bun@v2",
        install,
        "Destroy the preview"
      ])
      // Everything after staging's "unless a newer commit passed" step waits for its answer. The guard is a command, so the
      // setup and the install before it always run.
      const staging = R.get(jobs, "staging").pipe(O.getOrThrow).steps
      expect(A.map(staging, (step) => `${step.name ?? step.uses ?? step.run}: ${step.if ?? "always"}`)).toEqual([
        "actions/checkout@v7: always",
        "actions/setup-node@v7: always",
        "oven-sh/setup-bun@v2: always",
        `${install}: always`,
        `${maskEmails}: always`,
        "Install GitHub CLI for staging turn check: always",
        "Deploy unless a newer commit of main passed: always",
        "Require staging cutover: steps.head.outputs.deploy == 'true'",
        "Show the plan: steps.head.outputs.deploy == 'true'",
        "Require the existing database and model Worker: steps.head.outputs.deploy == 'true'",
        "Deploy staging: steps.head.outputs.deploy == 'true'",
        "Mirror the public branches and tags: steps.head.outputs.deploy == 'true'"
      ])
      expect(
        A.findFirst(staging, (step) => step.name === "Deploy unless a newer commit of main passed").pipe(O.getOrThrow)
          .id
      ).toBe("head")
    })
  )

  it.effect(
    "every job's steps are these, in this order, and no other: each action with its version and what it is given, each command, each step's own condition",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const { jobs } = yield* deploy
      // An action is told by its `uses`, whatever it is named, so a name cannot stand in for one; a command is its
      // whole text, so a name cannot stand in for a script either.
      const steps = (job: Job) =>
        A.map(job.steps, (step) => ({
          does: step.uses ?? step.run,
          named: step.name ?? "",
          given: step.with ?? {},
          told: step.env ?? {},
          when: step.if ?? "always"
        }))
      const uses: {
        (
          given: Record<string, unknown>,
          options: { readonly when?: string }
        ): (does: string) => {
          readonly does: string | undefined
          readonly named: string
          readonly given: Record<string, unknown>
          readonly told: Record<string, string>
          readonly when: string
        }
        (
          does: string,
          given: Record<string, unknown>,
          options: { readonly when?: string }
        ): {
          readonly does: string | undefined
          readonly named: string
          readonly given: Record<string, unknown>
          readonly told: Record<string, string>
          readonly when: string
        }
      } = dual(3, (does: string, given: Record<string, unknown>, { when = "always" }: { readonly when?: string }) => ({
        does,
        named: "",
        given,
        told: {},
        when
      }))
      const checkout = (given: Record<string, unknown>) => uses("actions/checkout@v7", given, {})
      const node = (when = "always") =>
        uses("actions/setup-node@v7", { "node-version-file": ".tool-versions" }, { when })
      const bun = (when = "always") => uses("oven-sh/setup-bun@v2", { "bun-version-file": ".bun-version" }, { when })
      // What a step is told is part of what it does: a guard given another commit to compare checks nothing.
      const runs: {
        (
          does: string,
          options: { readonly when?: string; readonly told?: Record<string, string> }
        ): (named: string) => {
          readonly does: string | undefined
          readonly named: string
          readonly given: Record<string, unknown>
          readonly told: Record<string, string>
          readonly when: string
        }
        (
          named: string,
          does: string,
          options: { readonly when?: string; readonly told?: Record<string, string> }
        ): {
          readonly does: string | undefined
          readonly named: string
          readonly given: Record<string, unknown>
          readonly told: Record<string, string>
          readonly when: string
        }
      } = dual(
        3,
        (
          named: string,
          does: string,
          { told = {}, when = "always" }: { readonly when?: string; readonly told?: Record<string, string> }
        ) => ({
          does,
          named,
          given: {},
          told,
          when
        })
      )
      const ciBranch = "${{ github.event.workflow_run.head_branch }}"
      const ciSha = "${{ github.event.workflow_run.head_sha }}"
      const onHead = "steps.head.outputs.deploy == 'true'"
      const mirror = { GIT_MIRROR_TOKEN: "${{ secrets.GIT_MIRROR_TOKEN }}" }
      const ciCommit = { ref: "${{ github.event.workflow_run.head_sha }}" }
      const discord = {
        DISCORD_CLIENT_ID: "${{ vars.DISCORD_CLIENT_ID }}",
        DISCORD_CLIENT_SECRET: "${{ secrets.DISCORD_CLIENT_SECRET }}"
      }
      const previewStack = {
        ...discord,
        GITHUB_TOKEN: "${{ github.token }}",
        AUTH_PREVIEW_RESEND_KEY: "${{ secrets.AUTH_PREVIEW_RESEND_KEY }}",
        AUTH_PREVIEW_FROM: "${{ secrets.AUTH_PREVIEW_FROM }}"
      }
      expect(R.map(jobs, steps)).toEqual({
        preview: [
          checkout({ "fetch-depth": 0 }),
          node(),
          bun(),
          runs("", install, {}),
          runs("", maskEmails, {}),
          // CI's plan started the job; it derives the plan again, and its three steps of work then always run.
          runs("The plan holds this job's work", 'bun run beep ci plan --verify preview "$BASE"', {
            when: "always",
            told: { BASE: "HEAD^1", PLAN: "${{ needs.plan.outputs.plan }}" }
          }),
          runs("Show the plan", showThePlan('"$STAGE"'), { told: previewStack }),
          runs("Stop a plan that loses the database", planGuard, {}),
          runs("Deploy the preview", 'bunx alchemy deploy --stage "$STAGE" --yes', { told: previewStack }),
          // The seed reads the operator's password and the Access pair in its own step, and nothing else does.
          runs("Seed the preview's people", seedThePreview, {
            told: {
              SEED_OPERATOR_PASSWORD: "${{ secrets.SEED_OPERATOR_PASSWORD }}",
              PREVIEW_AGENT_CLIENT_ID: "${{ secrets.PREVIEW_AGENT_CLIENT_ID }}",
              PREVIEW_AGENT_CLIENT_SECRET: "${{ secrets.PREVIEW_AGENT_CLIENT_SECRET }}"
            }
          })
        ],
        cleanup: [
          runs("Refuse any stage but a preview", refusePreviewOnly, {}),
          checkout({}),
          node(),
          bun(),
          runs("", install, {}),
          runs("Destroy the preview", 'bunx alchemy destroy --stage "$STAGE" --yes', {})
        ],
        staging: [
          checkout({ ...ciCommit, "fetch-depth": 0 }),
          node(),
          bun(),
          runs("", install, {}),
          runs("", maskEmails, {}),
          {
            does: "./.github/actions/setup-fleet-tools",
            named: "Install GitHub CLI for staging turn check",
            given: { gh: "true" },
            told: {},
            when: "always"
          },
          runs("Deploy unless a newer commit of main passed", unlessANewerPassed, {
            when: "always",
            told: { CHECKED: ciSha, GH_TOKEN: "${{ github.token }}" }
          }),
          runs("Require staging cutover", requireStagingCutover, { when: onHead }),
          runs("Show the plan", showThePlan("staging"), { when: onHead, told: mirror }),
          runs("Require the existing database and model Worker", stagingPlanGuard, { when: onHead }),
          runs("Deploy staging", deployStaging, { when: onHead, told: mirror }),
          runs("Mirror the public branches and tags", "bun run beep ci mirror-source", { when: onHead, told: mirror })
        ],
        "release-tag": [
          checkout({ ref: "main", "fetch-depth": 0 }),
          runs("Fetch the tags as pushed", "git fetch --force --tags origin", {}),
          bun(),
          runs("", install, {}),
          runs(
            "Refuse a release that is not one",
            'bun run beep release verify-head "$BRANCH" "$CHECKED" --output "$GITHUB_OUTPUT"',
            { when: "always", told: { BRANCH: ciBranch, CHECKED: ciSha } }
          )
        ],
        production: [
          checkout(ciCommit),
          node(),
          bun(),
          runs("", install, {}),
          runs("", maskEmails, {}),
          runs("Deploy only a release that is still its branch's head", onlyTheBranchsHead, {
            when: "always",
            told: {
              BRANCH: ciBranch,
              CHECKED: ciSha,
              TAG: "${{ needs.release-tag.outputs.tag }}"
            }
          }),
          runs("Show the plan", showThePlan("prod"), { told: discord }),
          runs("Stop a plan that loses the database", planGuard, {}),
          runs("Deploy production", "bunx alchemy deploy --stage prod --yes", { told: discord })
        ]
      })
      // The only places the files name the deploy tool are those four commands and the three plans before a
      // deploy: fleet-deploy.yml holds five, fleet-ci.yml the preview's two and the read of its outputs for the seed, and
      // no script holds another.
      const source = yield* text("fleet-deploy.yml")
      expect(A.length(Str.split("alchemy")(source)) - 1).toBe(5)
      const ci = yield* text("fleet-ci.yml")
      expect(A.length(Str.split("alchemy")(ci)) - 1).toBe(3)
      // Each job's own variables, by name and by what is written for each: nothing is added to a job unseen.
      const account = {
        CLOUDFLARE_API_TOKEN: "${{ secrets.CLOUDFLARE_API_TOKEN }}",
        CLOUDFLARE_ACCOUNT_ID: "${{ vars.CLOUDFLARE_ACCOUNT_ID }}"
      }
      const password = { PREVIEW_TEST_ACCOUNT_PASSWORD: "${{ secrets.PREVIEW_TEST_ACCOUNT_PASSWORD }}" }
      const stage = { STAGE: "pr-${{ github.event.pull_request.number }}" }
      const telemetry = {
        TELEMETRY_TRACE_SAMPLING_RATE: "${{ vars.TELEMETRY_TRACE_SAMPLING_RATE }}",
        TELEMETRY_COLLECTOR_URL: "${{ vars.TELEMETRY_COLLECTOR_URL }}",
        TELEMETRY_COLLECTOR_AUTHORIZATION: "${{ secrets.TELEMETRY_COLLECTOR_AUTHORIZATION }}"
      }
      expect(R.map(jobs, (job) => job.env ?? {})).toEqual({
        preview: {
          ...account,
          ...password,
          PREVIEW_ACCESS: "${{ secrets.PREVIEW_ACCESS }}",
          PREVIEW_AGENT_TOKEN_ID: "${{ secrets.PREVIEW_AGENT_TOKEN_ID }}",
          SEED_OPERATOR_EMAIL: "${{ secrets.SEED_OPERATOR_EMAIL }}",
          ...stage
        },
        cleanup: { ...account, ...stage },
        staging: {
          STAGING_CLOUDFLARE_API_TOKEN: "${{ secrets.STAGING_CLOUDFLARE_API_TOKEN }}",
          STAGING_CLOUDFLARE_ACCOUNT_ID: "${{ vars.STAGING_CLOUDFLARE_ACCOUNT_ID }}",
          STAGING_TEST_ACCOUNT_PASSWORD: "${{ secrets.STAGING_TEST_ACCOUNT_PASSWORD }}",
          PREVIEW_CLOUDFLARE_ACCOUNT_ID: "${{ vars.PREVIEW_CLOUDFLARE_ACCOUNT_ID }}",
          PRODUCTION_CLOUDFLARE_ACCOUNT_ID: "${{ vars.PRODUCTION_CLOUDFLARE_ACCOUNT_ID }}",
          STAGING_DEPLOY_ENABLED: "${{ vars.STAGING_DEPLOY_ENABLED }}",
          SIGN_UP: "${{ secrets.SIGN_UP }}",
          STAGING_AUTH_STORE: "${{ vars.STAGING_AUTH_STORE || 'D1' }}",
          STAGING_AUTH_NEON_ORG: "${{ vars.STAGING_AUTH_NEON_ORG }}",
          NEON_API_KEY: "${{ secrets.NEON_API_KEY }}",
          KNOWLEDGE_GITHUB_TOKEN: "${{ secrets.KNOWLEDGE_GITHUB_TOKEN }}",
          KNOWLEDGE_GITHUB_ORGANIZATION: "${{ vars.KNOWLEDGE_GITHUB_ORGANIZATION }}",
          ...telemetry
        },
        "release-tag": {},
        production: {
          ...account,
          OPENROUTER_API_KEY: "${{ secrets.OPENROUTER_API_KEY }}",
          TYPESAFE_AI_API_KEY: "${{ secrets.TYPESAFE_AI_API_KEY }}",
          DISCORD_BOT_TOKEN: "${{ secrets.DISCORD_BOT_TOKEN }}",
          DEPLOY_WITHOUT_MODEL_KEY: "${{ vars.DEPLOY_WITHOUT_MODEL_KEY }}",
          REVIEW_OPERATOR_EMAIL: "${{ secrets.AUTH_OPERATOR_EMAILS }}",
          DEMO_MAIL: "${{ secrets.DEMO_MAIL }}",
          PROFILE_VERIFICATION_MAIL: "${{ secrets.PROFILE_VERIFICATION_MAIL }}",
          SIGN_UP: "${{ secrets.SIGN_UP }}",
          KNOWLEDGE_GITHUB_TOKEN: "${{ secrets.KNOWLEDGE_GITHUB_TOKEN }}",
          KNOWLEDGE_GITHUB_ORGANIZATION: "${{ vars.KNOWLEDGE_GITHUB_ORGANIZATION }}",
          ...telemetry
        }
      })
    })
  )

  it.effect(
    "makes each deploy wait in a group of its own: a pull request's, staging's only for a run that deploys, and one for each release tag",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const { jobs } = yield* deploy
      const group = (job: Job) =>
        job.concurrency === undefined
          ? "none"
          : `${flat(job.concurrency.group)}${job.concurrency["cancel-in-progress"] ? ", cancelling" : ""}`
      expect(R.map(jobs, group)).toEqual({
        preview: "deploy-pr-${{ github.event.pull_request.number }}",
        cleanup: "deploy-pr-${{ github.event.pull_request.number }}",
        staging: `\${{ (${greenMain}) && 'deploy-staging' || format('deploy-nothing-{0}', github.run_id) }}`,
        "release-tag": "none",
        production: "deploy-prod-${{ needs.release-tag.outputs.tag }}"
      })
    })
  )

  it.effect(
    "gives each of the three deploy jobs 45 minutes, longer than a deploy waits for the model's views to be filled, and the removal and the release's guard their own",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const { jobs } = yield* deploy
      // Deploy jobs time out at 45 minutes.
      expect(R.map(jobs, (job) => job["timeout-minutes"])).toEqual({
        preview: 45,
        cleanup: 20,
        staging: 45,
        "release-tag": 10,
        production: 45
      })
      // The wait, read from the model Worker's own source (host-08): a job cut off first would end before the
      // library says the fill is still running. A wait that reaches the limit, or a Worker that states none (and so
      // leaves it to the library's default), fails here; a shorter one passes. The time the job's other steps take
      // beside the wait is not held.
      const repo = yield* Repo
      const worker = yield* repo.text(repo.join(repo.root, backfillWaitSource))
      // The value stated is the one the Worker's platform is given.
      const platform = yield* repo.text(repo.join(repo.root, modelRuntimeSource))
      expect(Str.includes("backfillTimeout: backfillWait")(platform)).toBe(true)
      // Whoever reads a deploy that ran out of the wait is told, beside the limits, where the wait is stated and that
      // the job is run again (INVENTORY host-08).
      const workflow = yield* text("fleet-deploy.yml")
      expect(
        A.filter(
          [backfillWaitSource, "BackfillStillRunning", "is run again"],
          (words) => !Str.includes(words)(workflow)
        )
      ).toEqual([])
      const longer = A.map(deploys, (name) => O.some(`${name}: longer than the wait`))
      expect(againstTheWait(jobs, statedWait(worker))).toEqual(longer)
      // The same comparison fails on its own: a wait as long as the limit cuts each job off first, and a source that
      // states no wait is judged for no job.
      expect(againstTheWait(jobs, statedWait("export const backfillWait = Duration.minutes(45)"))).toEqual(
        A.map(deploys, (name) => O.some(`${name}: cut off first`))
      )
      expect(againstTheWait(jobs, statedWait("export const backfillWait = undefined"))).toEqual(
        A.map(deploys, () => O.none())
      )
    })
  )

  it.effect(
    "CI, which staging waits for, is the workflow named CI and checks main, the release branches, pull requests and the merge queue's groups, and runs the night at 03:17 UTC and on request, red on purpose when asked",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const source = yield* text("ci.yml")
      const parsed: unknown = parse(source)
      const ci = yield* S.decodeUnknownEffect(S.Struct({ name: S.String, on: S.Unknown }))(parsed)
      expect(ci).toEqual({
        name: "CI",
        on: {
          push: { branches: ["main", "release/**"] },
          pull_request: null,
          merge_group: null,
          schedule: [{ cron: "17 3 * * *" }],
          workflow_dispatch: {
            inputs: {
              rehearse_red: {
                description: "Fail one job on purpose, to rehearse a red night. It stops merges until a green night.",
                type: "boolean",
                default: false
              },
              rehearse_relevance: {
                description:
                  "Run the weekly relevance report and open or comment on the ci-relevance issue on purpose, without blocking merges.",
                type: "boolean",
                default: false
              },
              relevance_since: {
                description:
                  "Optional ISO 8601 start instant for the relevance rehearsal window (default 7 days before now).",
                type: "string",
                default: ""
              },
              relevance_until: {
                description: "Optional ISO 8601 end instant for the relevance rehearsal window (default now).",
                type: "string",
                default: ""
              }
            }
          }
        }
      })
    })
  )

  it.effect(
    "a pull request's run names the main it tested in a step of the plan job, in the words the merge gate reads",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const source = yield* text("fleet-ci.yml")
      const ci = yield* S.decodeUnknownEffect(
        S.Struct({
          jobs: S.Struct({
            plan: S.Struct({
              steps: S.Array(
                S.Struct({
                  name: S.optionalKey(S.String),
                  id: S.optionalKey(S.String),
                  run: S.optionalKey(S.String)
                })
              )
            })
          })
        })
      )(parse(source))
      const steps = ci.jobs.plan.steps
      const asked = A.findFirstIndex(steps, (step) => step.id === "tested")
      expect(O.map(asked, (index) => steps[index]?.run)).toEqual(O.some("bun run beep ci tested-main"))
      expect(O.flatMap(asked, (index) => O.fromUndefinedOr(steps[index + 1]?.name))).toEqual(
        O.some(`${TESTED_MAIN_STEP}\${{ steps.tested.outputs.main }}`)
      )
    })
  )

  it.effect(
    "the jobs given a check's turbo tasks alone run them in the step the merge gate reads, and keep their times after it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const source = yield* text("fleet-ci.yml")
      const ci = yield* S.decodeUnknownEffect(
        S.Struct({
          jobs: S.Record(
            S.String,
            S.Struct({
              steps: S.Array(S.Struct({ name: S.optionalKey(S.String), if: S.optionalKey(S.String) })).pipe(
                S.optionalKey
              )
            })
          )
        })
      )(parse(source))
      const working = A.flatMap(R.toEntries(ci.jobs), ([job, { steps = [] }]) => {
        const after = A.dropWhile(steps, (step) => step.name !== WORK_STEP)
        const keeps = A.filter(after, (step) => step.name === "Keep turbo's times")
        return A.isReadonlyArrayNonEmpty(after) ? [{ job, kept: A.map(keeps, (step) => step.if) }] : []
      })
      expect(working).toEqual([
        { job: "parts", kept: ["${{ !cancelled() }}"] },
        { job: "model", kept: ["${{ !cancelled() }}"] }
      ])
    })
  )

  it.effect(
    "an upload kept for a later reader only warns when it fails, and is given up after a minute",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const source = yield* text("fleet-ci.yml")
      const ci = yield* S.decodeUnknownEffect(
        S.Struct({
          jobs: S.Record(
            S.String,
            S.Struct({
              steps: S.Array(
                S.Struct({
                  name: S.optionalKey(S.String),
                  uses: S.optionalKey(S.String),
                  "continue-on-error": S.optionalKey(S.Boolean),
                  "timeout-minutes": S.optionalKey(S.Finite)
                })
              ).pipe(S.optionalKey)
            })
          )
        })
      )(parse(source))
      const uploads = A.flatMap(R.values(ci.jobs), ({ steps = [] }) =>
        A.filter(steps, (step) => Str.startsWith("actions/upload-artifact@")(step.uses ?? ""))
      )
      const kept = A.filter(uploads, (step) => Str.startsWith("Keep ")(step.name ?? ""))
      expect(A.map(kept, (step) => step.name)).toEqual([
        "Keep turbo's times",
        "Keep turbo's times",
        "Keep the static reference screenshots",
        "Keep the disposable import evidence",
        "Keep turbo's times",
        "Keep turbo's times"
      ])
      expect(A.every(kept, (step) => step["continue-on-error"] === true && step["timeout-minutes"] === 1)).toBe(true)
    })
  )

  it.effect(
    "the night scans the repository in every part the CLI deals, and is green only when each job it waits for passed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const steps = S.Array(
        S.Struct({
          name: S.optionalKey(S.String),
          run: S.optionalKey(S.String),
          env: S.optionalKey(S.Record(S.String, S.String)),
          "timeout-minutes": S.optionalKey(S.Int),
          "continue-on-error": S.optionalKey(S.Boolean)
        })
      )
      const source = yield* text("fleet-ci.yml")
      const { jobs } = yield* S.decodeUnknownEffect(
        S.Struct({
          jobs: S.Struct({
            night: S.Struct({ needs: S.Array(S.String), steps }),
            "similar-code-review": S.Struct({ name: S.String, if: S.String, needs: S.optionalKey(S.Json) }),
            "similar-code-night": S.Struct({
              name: S.String,
              if: S.String,
              "timeout-minutes": S.Int,
              strategy: S.Struct({
                "fail-fast": S.Boolean,
                "max-parallel": S.Int,
                matrix: S.Struct({ part: S.Array(S.Int) })
              }),
              steps
            })
          })
        })
      )(parse(source))
      const scan = jobs["similar-code-night"]
      const runs = A.flatMap(scan.steps, (step) => O.toArray(O.fromUndefinedOr(step.run)))
      expect(scan.strategy).toEqual({
        "fail-fast": false,
        "max-parallel": 4,
        matrix: { part: A.range(1, scanParts) }
      })
      // A pair it finds and a scan that stops short fail neither the job nor the night. The two steps stop before the job
      // does: a job past its own limit is cancelled, and the merge gate skips that night.
      const limited = A.filter(scan.steps, (step) => step["timeout-minutes"] !== undefined)
      const limits = A.flatMap(limited, (step) => O.toArray(O.fromUndefinedOr(step["timeout-minutes"])))
      expect(A.map(limited, (step) => step["continue-on-error"])).toEqual([true, true])
      expect(limits).toHaveLength(2)
      expect(Num.sumAll(limits)).toBeLessThan(scan["timeout-minutes"])
      expect(scan.name).toBe(`Fallow similar code, part \${{ matrix.part }} of ${scanParts}`)
      expect(runs).toContain('bun run beep ci similar-code-full --part ${{ matrix.part }} "$RUNNER_TEMP/similar-code"')
      expect(runs).toContain('bun run beep ci similar-code --report "$RUNNER_TEMP/similar-code"')
      expect(scan.if).toContain("(github.event_name == 'schedule' || github.event_name == 'workflow_dispatch')")
      expect(jobs["similar-code-review"].name).toBe("Fallow similar code review")
      // The rule on `main` asks for this name. Skipped by its own condition on every event, it counts as passing, and it
      // waits for no job, since one that waited for a cancelled job would be cancelled too.
      expect(jobs["similar-code-review"]).toEqual({ name: "Fallow similar code review", if: "${{ false }}" })
      const waited = A.filter(jobs.night.needs, (job) => job !== "rehearsal")
      const results = A.findFirst(jobs.night.steps, (step) => step.run === "bun run beep ci night-green").pipe(
        O.flatMap((step) => O.fromUndefinedOr(step.env?.NIGHT_RESULTS))
      )
      expect(waited).toContain("similar-code-night")
      expect(results).toEqual(
        O.some(
          A.join(
            A.map(waited, (job) => `\${{ needs.${job}.result }}`),
            ","
          )
        )
      )
      const said = (last: string) =>
        recoveredLabel({ workflow: "CI", results: A.join([...A.map(A.drop(waited, 1), () => "success"), last], ",") })
      assertSome(said("success"), nightRedLabel)
      assertNone(said("failure"))
    })
  )

  it.effect(
    "fallow's nightly mutates every group the CLI deals, a few at a time, and saves only a finished run's answers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const source = yield* text("fleet-fallow.yml")
      const { jobs } = yield* S.decodeUnknownEffect(
        S.Struct({
          jobs: S.Struct({
            mutation: S.Struct({
              strategy: S.Struct({
                "fail-fast": S.Boolean,
                "max-parallel": S.Int,
                matrix: S.Struct({ group: S.Array(S.String) })
              }),
              steps: S.Array(
                S.Struct({
                  id: S.optionalKey(S.String),
                  if: S.optionalKey(S.String),
                  uses: S.optionalKey(S.String),
                  run: S.optionalKey(S.String),
                  "continue-on-error": S.optionalKey(S.Boolean),
                  with: S.optionalKey(S.Record(S.String, S.Unknown))
                })
              )
            })
          })
        })
      )(parse(source))
      const { steps, strategy } = jobs.mutation
      expect(strategy.matrix.group).toEqual(A.map(fallowGroups, (group) => group.id))
      expect(A.dedupe(strategy.matrix.group)).toHaveLength(fallowGroups.length)
      expect(strategy["fail-fast"]).toBe(false)
      expect(strategy["max-parallel"]).toBeLessThan(fallowGroups.length)
      const run = A.findFirst(steps, (step) => step.id === "mutants")
      expect(O.map(run, (step) => [step.run, step["continue-on-error"]])).toEqual(
        O.some(['bun run beep ci fallow-mutation ${{ matrix.group }} "$RUNNER_TEMP/mutation.json"', true])
      )
      const using = (action: string) => A.findFirst(steps, (step) => step.uses === action)
      const saved = using("actions/cache/save@v6")
      expect(O.flatMap(saved, (step) => O.fromUndefinedOr(step.if))).toEqual(
        O.some("steps.mutants.outcome == 'success'")
      )
      expect(
        O.flatMap(using("actions/cache/restore@v6"), (step) => O.fromUndefinedOr(step.with?.["restore-keys"]))
      ).toEqual(O.some("${{ steps.group.outputs.restore }}"))
    })
  )

  it.effect(
    "the weekly relevance report is read in steps every night and rehearsal, none of which can fail the night",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const source = yield* text("fleet-ci.yml")
      const ci = yield* S.decodeUnknownEffect(
        S.Struct({
          jobs: S.Struct({
            night: S.Struct({ needs: S.Array(S.String) }),
            relevance: S.Struct({
              name: S.String,
              if: S.String,
              "runs-on": S.String,
              "timeout-minutes": S.Int,
              strategy: S.Struct({
                "fail-fast": S.Boolean,
                "max-parallel": S.Int,
                matrix: S.Struct({ step: S.Array(S.Int) })
              }),
              outputs: S.Record(S.String, S.String),
              permissions: S.Record(S.String, S.String),
              steps: S.Array(
                S.Struct({
                  name: S.optionalKey(S.String),
                  id: S.optionalKey(S.String),
                  if: S.optionalKey(S.String),
                  uses: S.optionalKey(S.String),
                  run: S.optionalKey(S.String),
                  "continue-on-error": S.optionalKey(S.Boolean),
                  "timeout-minutes": S.optionalKey(S.Int),
                  with: S.optionalKey(S.Record(S.String, S.Unknown)),
                  env: S.optionalKey(S.Record(S.String, S.String))
                })
              )
            }),
            "relevance-report": S.Struct({ name: S.String, needs: S.String, if: S.String }),
            "relevance-unfinished": S.Struct({
              name: S.String,
              needs: S.String,
              if: S.String,
              steps: S.Array(S.Struct({ run: S.String }))
            })
          })
        })
      )(parse(source))
      const reading = ["relevance", "relevance-report", "relevance-unfinished"]
      expect(A.intersection(ci.jobs.night.needs, reading)).toEqual([])
      const job = ci.jobs.relevance
      expect(job.strategy["max-parallel"]).toBe(1)
      expect(job.strategy["fail-fast"]).toBe(false)
      expect(job.strategy.matrix.step).toEqual(A.makeBy(job.strategy.matrix.step.length, Num.increment))
      // A step that fails, or passes its own limit, leaves the job green; a job past its limit would be cancelled.
      expect(A.map(job.steps, (step) => step["continue-on-error"])).toEqual(A.map(job.steps, () => true))
      const limits = A.flatMap(job.steps, (step) => O.toArray(O.fromUndefinedOr(step["timeout-minutes"])))
      expect(limits).toHaveLength(job.steps.length)
      expect(Num.sumAll(limits)).toBeLessThan(job["timeout-minutes"])
      // Only a printed report has the green job; the night without one has the job that says so as an error.
      expect(job.outputs).toEqual({ report: "${{ steps.weekly.outputs.report }}" })
      expect(ci.jobs["relevance-report"]).toEqual({
        name: "Weekly CI relevance",
        needs: "relevance",
        if: "${{ !cancelled() && needs.relevance.outputs.report == 'printed' }}"
      })
      const unfinished = ci.jobs["relevance-unfinished"]
      expect(unfinished.needs).toBe("relevance")
      expect(unfinished.if).toBe(
        "${{ !cancelled() && needs.relevance.result != 'skipped' && needs.relevance.outputs.report != 'printed' }}"
      )
      expect(A.map(unfinished.steps, (step) => Str.startsWith('echo "::error ')(step.run))).toEqual([true])
      expect(job.if).toBe(
        "${{ (github.event_name == 'schedule' || github.event_name == 'workflow_dispatch') && github.ref == 'refs/heads/main' }}"
      )
      expect(job.permissions).toEqual({
        contents: "read",
        actions: "read",
        "pull-requests": "read",
        issues: "write"
      })
      const restore = A.findFirst(job.steps, (step) => step.name === "Restore the relevance cache")
      const run = A.findFirst(job.steps, (step) => step.id === "weekly")
      const save = A.findFirst(job.steps, (step) => step.name === "Save the relevance cache")
      const asked = {
        path: "~/.cache/beep/ci-census\n~/.cache/beep/ci-relevance\n",
        key: "ci-relevance-cache-${{ github.run_id }}-${{ github.run_attempt }}-${{ matrix.step }}",
        "restore-keys": "ci-relevance-cache-${{ github.run_id }}-\nci-relevance-cache-\n"
      }
      expect(O.map(restore, (step) => ({ id: step.id, uses: step.uses, with: step.with }))).toEqual(
        O.some({ id: "restore", uses: "actions/cache/restore@v6", with: asked })
      )
      // The restore succeeds on a failed download too, as if there were no cache. The same question asked again, without
      // the download, tells the two apart: an empty folder is read into and saved only when no cache is there.
      const kept = A.findFirst(job.steps, (step) => step.id === "kept")
      expect(O.map(kept, (step) => ({ if: step.if, uses: step.uses, with: step.with }))).toEqual(
        O.some({
          if: "${{ steps.restore.outcome == 'success' && steps.restore.outputs.cache-matched-key == '' }}",
          uses: "actions/cache/restore@v6",
          with: { ...asked, "lookup-only": true }
        })
      )
      const known =
        "steps.restore.outcome == 'success' && (steps.restore.outputs.cache-matched-key != '' || (steps.kept.outcome == 'success' && steps.kept.outputs.cache-matched-key == ''))"
      expect(
        O.map(run, (step) => ({
          continueOnError: step["continue-on-error"],
          if: step.if,
          run: step.run,
          xdg: step.env?.XDG_CACHE_HOME
        }))
      ).toEqual(
        O.some({
          continueOnError: true,
          if: `\${{ ${known} }}`,
          run: "timeout --kill-after=5s 205s bun run beep ci relevance-weekly --within 180",
          xdg: ""
        })
      )
      expect(
        O.map(save, (step) => ({
          uses: step.uses,
          continueOnError: step["continue-on-error"],
          if: step.if,
          with: step.with
        }))
      ).toEqual(
        O.some({
          uses: "actions/cache/save@v6",
          continueOnError: true,
          if: `\${{ !cancelled() && ${known} }}`,
          with: {
            path: "~/.cache/beep/ci-census\n~/.cache/beep/ci-relevance\n",
            key: "ci-relevance-cache-${{ github.run_id }}-${{ github.run_attempt }}-${{ matrix.step }}"
          }
        })
      )
    })
  )
})

/** A named step's script, from the file. */
const script: {
  (name: string): (job: string) => Effect.Effect<string, RepoError | S.SchemaError, Repo>
  (job: string, name: string): Effect.Effect<string, RepoError | S.SchemaError, Repo>
} = dual(
  2,
  Effect.fn("script")(function* (job: string, name: string): Effect.fn.Return<string, RepoError | S.SchemaError, Repo> {
    const { jobs } = yield* deploy
    return yield* O.flatMap(R.get(jobs, job), (one) =>
      O.flatMap(
        A.findFirst(one.steps, (step) => step.name === name),
        (step) => O.fromUndefinedOr(step.run)
      )
    ).pipe(Effect.fromOption, Effect.orDie)
  })
)

layer(here)("the deploy workflow's shell guards and plan step, run", (it) => {
  it.effect(
    "the staging cutover guard requires the explicit true value",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const guard = yield* script("staging", "Require staging cutover")
      const repo = yield* Repo
      const results = yield* Effect.forEach(
        ["", "false", "TRUE", "true"] as const,
        (value) => repo.run("bash", ["-e", "-c", guard], { env: R.singleton("STAGING_DEPLOY_ENABLED", value) }),
        { concurrency: 1 }
      )
      expect(A.map(results, (result) => result.code)).toEqual([1, 1, 1, 0])
      const first = A.headNonEmpty(results)
      expect(first.stdout).toContain("::error::Staging is disabled.")
    })
  )

  it.effect(
    "the plan step puts what the tool printed in the log and in the file the guard reads, and ends as the tool did",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const step = yield* script("preview", "Show the plan")
      // A stand-in for the tool: it prints what it was started with on both streams and ends with $TOOL_CODE.
      const tool = '#!/bin/sh\necho "out: $*"\necho "err: $STAGE" >&2\nexit "$TOOL_CODE"\n'
      const seen = yield* inTree(
        { "bin/bunx": tool },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* repo.run("chmod", ["+x", repo.join(repo.root, "bin/bunx")])
          const path = yield* Effect.orDie(Config.String("PATH"))
          const ran = Effect.fn("ran")(function* (
            code: string
          ): Effect.fn.Return<{ readonly code: number; readonly log: string; readonly file: string }, RepoError> {
            const answer = yield* repo.run("bash", ["-e", "-c", step], {
              env: {
                PATH: `${repo.join(repo.root, "bin")}:${path}`,
                RUNNER_TEMP: repo.root,
                STAGE: "pr-7",
                TOOL_CODE: code
              }
            })
            const kept = yield* repo.text(repo.join(repo.root, "plan.txt"))
            return { code: answer.code, log: Str.trim(answer.stdout), file: Str.trim(kept) }
          })
          return yield* Effect.all([ran("0"), ran("1")], { concurrency: 1 })
        })
      )
      const printed = "out: alchemy deploy --stage pr-7 --dry-run --yes\nerr: pr-7"
      expect(seen).toEqual([
        { code: 0, log: printed, file: printed },
        { code: 1, log: printed, file: printed }
      ])
    })
  )

  it.effect(
    "the cleanup's refusal lets a preview's stage through and stops every other name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const refusal = yield* script("cleanup", "Refuse any stage but a preview")
      const codes = yield* inTree(
        {},
        Effect.gen(function* () {
          const repo = yield* Repo
          return yield* Effect.forEach(
            [
              "pr-1",
              "pr-42",
              "pr-123456",
              "prod",
              "staging",
              "pr-0",
              "pr-",
              "pr-12x",
              "pr-1234567",
              "test_ben",
              "dev_ben",
              ""
            ],
            (stage) =>
              Effect.map(
                repo.run("bash", ["-e", "-c", refusal], { env: R.singleton("STAGE", stage) }),
                (ran) => `${stage}: ${ran.code}`
              ),
            { concurrency: 1 }
          )
        })
      )
      expect(codes).toEqual([
        "pr-1: 0",
        "pr-42: 0",
        "pr-123456: 0",
        "prod: 1",
        "staging: 1",
        "pr-0: 1",
        "pr-: 1",
        "pr-12x: 1",
        "pr-1234567: 1",
        "test_ben: 1",
        "dev_ben: 1",
        ": 1"
      ])
    })
  )
})
