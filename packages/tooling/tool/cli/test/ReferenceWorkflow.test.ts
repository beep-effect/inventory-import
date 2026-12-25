/**
 * The reference point's workflow (`reference.yml`), read from the file GitHub runs and parsed as YAML: it starts only
 * on CI's completed run on main, its one job moves the point only after a push run of main in this repository that
 * passed (so a failed or cancelled run moves nothing), it alone may write, and its steps are the checkout of main
 * with its whole history (so the command is main's, whatever commit it is given) and the reference and merge-note commands, in order. What the command does is `Ci.test.ts`'s, run
 * against a real git with a bare origin.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { parse } from "yaml"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { workflowsFolder } from "./support/rootSources.ts"

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

class Step extends S.Opaque<Step, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.optionalKey(S.String),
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
    "runs-on": S.String,
    "timeout-minutes": S.Int,
    permissions: S.Record(S.String, S.String),
    concurrency: S.Struct({ group: S.String, "cancel-in-progress": S.Boolean }),
    steps: S.Array(Step)
  })
) {}

/** Every key the workflow has: one more (a second trigger's settings, a job's `environment`) fails the decode. */
class Workflow extends S.Opaque<Workflow, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String,
    on: S.Unknown,
    permissions: S.Unknown,
    env: S.Record(S.String, S.String),
    jobs: S.Record(S.String, Job)
  })
) {}

/** The caller workflow, parsed. A key the schema does not name is an error, not ignored. */
class CallerJob extends S.Opaque<CallerJob, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String,
    if: S.String,
    uses: S.String,
    permissions: S.Record(S.String, S.String)
  })
) {}

class CallerWorkflow extends S.Opaque<CallerWorkflow, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String,
    on: S.Unknown,
    permissions: S.Unknown,
    jobs: S.Struct({ fleet: CallerJob })
  })
) {}

/** The workflows, parsed. A key the schemas do not name is an error, not ignored. */
const reference = Effect.gen(function* () {
  const repo = yield* Repo
  const callerSource = yield* repo.text(repo.join(repo.root, workflowsFolder, "reference.yml"))
  const calleeSource = yield* repo.text(repo.join(repo.root, workflowsFolder, "fleet-reference.yml"))
  const caller = yield* S.decodeUnknownEffect(CallerWorkflow, { onExcessProperty: "error" })(parse(callerSource))
  const callee = yield* S.decodeUnknownEffect(Workflow, { onExcessProperty: "error" })(parse(calleeSource))
  return { caller, callee }
})

/** One line: a condition written over several lines reads as one. */
const flat = (value: string) => Str.trim(Str.replace(/\s+/g, " ")(value))

const greenMain =
  "github.event_name == 'workflow_run' && github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.event == 'push' && github.event.workflow_run.head_branch == 'main' && github.event.workflow_run.head_repository.full_name == github.repository"

layer(here)("the reference point's workflow", (it) => {
  it.effect(
    "starts only on CI's completed run on main, and may only read the repository but in its one job",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const { caller, callee } = yield* reference
      expect(caller.on).toEqual({
        workflow_run: { workflows: ["CI"], types: ["completed"], branches: ["main"] }
      })
      expect(caller.permissions).toEqual({ contents: "read" })
      expect(caller.jobs.fleet.name).toBe("Fleet")
      expect(caller.jobs.fleet.if).toBe(
        "${{ github.event_name == 'workflow_run' && github.event.workflow_run.head_repository.full_name == github.repository }}"
      )
      expect(caller.jobs.fleet.uses).toBe("beep-effect/inventory-import/.github/workflows/fleet-reference.yml@main")
      expect(caller.jobs.fleet.permissions).toEqual({ contents: "write" })
      expect(callee.on).toEqual({ workflow_call: null })
      expect(callee.permissions).toEqual({ contents: "read" })
      expect(callee.env).toEqual({ GIT_HTTP_LOW_SPEED_LIMIT: "1000000", GIT_HTTP_LOW_SPEED_TIME: "45" })
      expect(R.keys(callee.jobs)).toEqual(["move"])
    })
  )

  it.effect(
    "moves the point only after a push run of main in this repository that passed, one move at a time, with write on that job alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const { callee } = yield* reference
      const move = callee.jobs["move"]
      expect(move).toBeDefined()
      if (move === undefined) return
      expect(flat(move.if)).toBe(greenMain)
      expect(move.permissions).toEqual({ contents: "write" })
      expect(flat(move.concurrency.group)).toBe(
        `\${{ (${greenMain}) && 'reference-point' || format('reference-nothing-{0}', github.run_id) }}`
      )
      expect(move.concurrency["cancel-in-progress"]).toBe(false)
      expect(
        A.map(move.steps, (step) => ({
          name: step.name,
          uses: step.uses,
          run: step.run,
          with: step.with,
          env: step.env
        }))
      ).toEqual([
        // main's own checkout, never the checked commit's, so the command is always main's.
        { uses: "actions/checkout@v7", with: { "fetch-depth": 0 } },
        { uses: "actions/setup-node@v7", with: { "node-version-file": ".tool-versions" } },
        { uses: "oven-sh/setup-bun@v2", with: { "bun-version-file": ".bun-version" } },
        { run: "bun install --frozen-lockfile" },
        {
          name: "Move the reference point to the commit CI passed",
          env: R.singleton("CHECKED", "${{ github.event.workflow_run.head_sha }}"),
          run: 'bun run beep ci reference "$CHECKED"'
        },
        {
          name: "Fetch existing merge records if published",
          run: "git fetch origin 'refs/notes/commit-record*:refs/notes/commit-record*'"
        },
        {
          name: "Record missing merges",
          env: {
            GIT_AUTHOR_NAME: "github-actions[bot]",
            GIT_AUTHOR_EMAIL: "41898282+github-actions[bot]@users.noreply.github.com",
            GIT_COMMITTER_NAME: "github-actions[bot]",
            GIT_COMMITTER_EMAIL: "41898282+github-actions[bot]@users.noreply.github.com"
          },
          run: "bun run beep commits notes"
        },
        {
          name: "Publish merge records without rewriting prior notes",
          run: "git push --no-verify origin refs/notes/commit-record:refs/notes/commit-record"
        }
      ])
    })
  )
})
