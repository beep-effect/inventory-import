import { assert, describe, it, vi } from "@effect/vitest"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import type * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"
import * as TestClock from "effect/testing/TestClock"

import type { GitHubClientShape } from "@beep/github/GitHubClient"
import { GitHubClient } from "@beep/github/GitHubClient"
import { GitHubError } from "@beep/github/GitHubError"
import { Repo } from "@beep/github/Repo"
import { RetryPolicy } from "@beep/github/Resilience"
import type { PageOptions } from "@beep/github/Rest"
import type { WorkflowDispatchShape } from "@beep/github/WorkflowDispatch"
import { WorkflowDispatch, WorkflowInfo, WorkflowRunStatus } from "@beep/github/WorkflowDispatch"
import { providedBy } from "@beep/layer-tests/ProvidedBy"

import type { Reply, ScriptedFetch } from "./support/fixtures.ts"
import { scriptedFetch } from "./support/fixtures.ts"
import { REPO, harness } from "./support/harness.ts"
import { callAt, runOverScript } from "./support/services.ts"

/** What a scripted run varies: its id and status, and optionally its conclusion, path and event. */
interface RunFields {
  readonly id: number
  readonly status: string
  readonly conclusion?: string
  readonly path?: string
  readonly event?: string
}

const runReply = (run: RunFields): R.ReadonlyRecord<string, unknown> => ({
  path: ".github/workflows/ci.yml",
  workflow_id: 123,
  event: "workflow_dispatch",
  head_branch: "main",
  created_at: "1970-01-01T00:00:00Z",
  html_url: `https://example.test/runs/${run.id}`,
  ...run
})

const runsReply = (run: unknown): Reply => ({ status: 200, body: { total_count: 1, workflow_runs: [run] } })

const poll = { interval: Duration.seconds(1), timeout: Duration.seconds(3) }

const completed = runReply({ id: 42, status: "completed", conclusion: "success" })

const isExactCall = (request: Request): boolean => {
  const url = new URL(request.url)
  return (
    Str.endsWith("/dispatches")(url.pathname) ||
    (/^\/repos\/acme\/widget\/actions\/workflows\/ci\.yml\/runs$/u.test(url.pathname) &&
      /^workflow_dispatch$/u.test(`${url.searchParams.get("event")}`))
  )
}

const discover = Effect.fnUntraced(function* (
  conflicting: unknown
): Effect.fn.Return<{ readonly value: WorkflowRunStatus; readonly script: ScriptedFetch }, GitHubError> {
  const exact = scriptedFetch([{ status: 204 }, runsReply(completed)])
  const unrelated = scriptedFetch([runsReply(conflicting)])
  const fetch = vi.fn<typeof globalThis.fetch>()
  fetch.mockImplementation((input, init) =>
    (isExactCall(new Request(input, init)) ? exact : unrelated).fetch(input, init)
  )
  const base = Layer.merge(
    GitHubClient.layerFromToken({ token: Redacted.make("ghs_test"), fetch, retry: RetryPolicy.none }),
    Repo.layer(REPO)
  )
  const value = yield* Effect.flatMap(WorkflowDispatch, (workflows) =>
    workflows.dispatchAndWait("ci.yml", "main", { poll })
  ).pipe(providedBy(WorkflowDispatch.layer.pipe(Layer.provideMerge(base))))
  assert.strictEqual(unrelated.count(), 0, "a repository-wide or unfiltered query would receive the conflicting run")
  return { value, script: exact }
})

describe("WorkflowDispatch dispatch discovery", () => {
  it.effect(
    "accepts a numeric workflow ID without matching it against the filename",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const { value, script } = yield* runOverScript({
        service: WorkflowDispatch.layer,
        replies: [{ status: 204 }, runsReply(completed)],
        effect: Effect.flatMap(WorkflowDispatch, (workflows) => workflows.dispatchAndWait("123", "main", { poll }))
      })
      assert.strictEqual(value.id, 42)
      assert.strictEqual(callAt(script, 1).path, "/repos/acme/widget/actions/workflows/123/runs")
      assert.strictEqual(script.queryOf(1).get("event"), "workflow_dispatch")
    })
  )

  it.effect(
    "takes the workflow last in the data-last form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const { value, script } = yield* runOverScript({
        service: WorkflowDispatch.layer,
        replies: [{ status: 204 }, runsReply(completed)],
        effect: Effect.flatMap(WorkflowDispatch, (workflows) => workflows.dispatchAndWait("main", { poll })("ci.yml"))
      })
      assert.strictEqual(value.id, 42)
      assert.strictEqual(callAt(script, 0).path, "/repos/acme/widget/actions/workflows/ci.yml/dispatches")
    })
  )

  it.effect(
    "uses the exact workflow route so release-ci.yml cannot collide with ci.yml",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const { value, script } = yield* discover(
        runReply({ id: 99, status: "completed", path: ".github/workflows/release-ci.yml" })
      )
      assert.strictEqual(value.id, 42)
      assert.strictEqual(callAt(script, 1).path, "/repos/acme/widget/actions/workflows/ci.yml/runs")
      assert.strictEqual(script.queryOf(1).get("branch"), "main")
      assert.strictEqual(script.queryOf(1).get("created"), ">=1970-01-01T00:00:00.000Z")
      assert.strictEqual(script.queryOf(1).get("per_page"), "10")
    })
  )

  it.effect(
    "filters out unrelated push events at the GitHub query boundary",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const { value, script } = yield* discover(runReply({ id: 99, status: "completed", event: "push" }))
      assert.strictEqual(value.id, 42)
      assert.strictEqual(value.conclusion, "success")
      assert.strictEqual(script.queryOf(1).get("event"), "workflow_dispatch")
    })
  )

  it.effect(
    "retains the selected run ID rather than rediscovering a newer run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const fiber = yield* runOverScript({
        service: WorkflowDispatch.layer,
        replies: [
          { status: 204 },
          runsReply(runReply({ id: 42, status: "queued" })),
          { status: 200, body: runReply({ id: 42, status: "in_progress" }) },
          { status: 200, body: completed }
        ],
        effect: Effect.flatMap(WorkflowDispatch, (workflows) =>
          workflows.dispatchAndWait("ci.yml", "main", {
            poll: { interval: poll.interval, timeout: Duration.seconds(10) }
          })
        )
      }).pipe(Effect.forkChild)
      yield* TestClock.adjust(Duration.seconds(2))
      const { value, script } = yield* Fiber.join(fiber)
      assert.strictEqual(value.id, 42)
      assert.isTrue(value.isDone)
      assert.strictEqual(script.count(), 4)
      assert.strictEqual(callAt(script, 2).path, "/repos/acme/widget/actions/runs/42")
      assert.strictEqual(callAt(script, 3).path, "/repos/acme/widget/actions/runs/42")
    })
  )
})

const blockedUntilStarted = (started: Deferred.Deferred<void>): Effect.Effect<never> =>
  Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never))

describe("WorkflowDispatch polling deadline", () => {
  it.effect(
    "rejects a zero interval with a typed 422 before dispatching",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const { value: error, script } = yield* runOverScript({
        service: WorkflowDispatch.layer,
        replies: [],
        effect: Effect.flatMap(WorkflowDispatch, (workflows) =>
          workflows
            .dispatchAndWait("ci.yml", "main", { poll: { interval: Duration.zero, timeout: poll.timeout } })
            .pipe(Effect.flip)
        )
      })
      assert.instanceOf(error, GitHubError)
      assert.strictEqual(error.kind, "Rejected")
      assert.strictEqual(error.status, 422)
      assert.strictEqual(error.operation, "WorkflowDispatch.dispatchAndWait")
      assert.strictEqual(error.reason, "polling interval must be positive")
      assert.strictEqual(script.count(), 0)
    })
  )

  it.effect(
    "bounds a blocked dispatch request by the polling deadline",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const started = yield* Deferred.make<void>()
      const client = GitHubClient.layerTest({
        request: dual(2, (_route: string, _params: unknown) => blockedUntilStarted(started))
      })
      const fiber = yield* Effect.flatMap(WorkflowDispatch, (workflows) =>
        workflows.dispatchAndWait("ci.yml", "main", { poll })
      ).pipe(
        providedBy(WorkflowDispatch.layer.pipe(Layer.provideMerge(Layer.merge(client, Repo.layer(REPO))))),
        Effect.flip,
        Effect.forkChild
      )
      yield* Deferred.await(started)
      yield* TestClock.adjust(Duration.seconds(3))
      const error = yield* Fiber.join(fiber)
      assert.instanceOf(error, GitHubError)
      assert.strictEqual(error.kind, "Rejected")
      assert.strictEqual(error.status, 408)
      assert.strictEqual(error.operation, "WorkflowDispatch.dispatchAndWait")
      assert.include(error.reason, "did not finish within")
    })
  )

  it.effect(
    "bounds a blocked discovery request as well as sleeps",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const started = yield* Deferred.make<void>()
      const { base } = harness([{ status: 204 }])
      const blockedClient = Layer.effect(
        GitHubClient,
        GitHubClient.pipe(
          Effect.map((client) => {
            const graphql: GitHubClientShape["graphql"] = client.graphql
            const paginate: GitHubClientShape["paginate"] = dual(
              3,
              (_route: string, _params: unknown, _options: PageOptions) => blockedUntilStarted(started)
            )
            const paginateStream: GitHubClientShape["paginateStream"] = client.paginateStream
            const rateLimit: GitHubClientShape["rateLimit"] = client.rateLimit
            const request: GitHubClientShape["request"] = client.request
            const requestDecoded: GitHubClientShape["requestDecoded"] = client.requestDecoded
            return GitHubClient.of({ graphql, paginate, paginateStream, rateLimit, request, requestDecoded })
          })
        )
      ).pipe(Layer.provide(base))
      const fiber = yield* Effect.flatMap(WorkflowDispatch, (workflows) =>
        workflows.dispatchAndWait("ci.yml", "main", { poll })
      ).pipe(
        providedBy(WorkflowDispatch.layer.pipe(Layer.provideMerge(Layer.merge(blockedClient, Repo.layer(REPO))))),
        Effect.flip,
        Effect.forkChild
      )
      yield* Deferred.await(started)
      yield* TestClock.adjust(Duration.seconds(3))
      const error = yield* Fiber.join(fiber)
      assert.instanceOf(error, GitHubError)
      assert.strictEqual(error.status, 408)
      assert.strictEqual(error.operation, "WorkflowDispatch.dispatchAndWait")
    })
  )

  it.effect(
    "expires at the deadline while discovery keeps returning no runs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const fiber = yield* runOverScript({
        service: WorkflowDispatch.layer,
        replies: [{ status: 204 }, { status: 200, body: { total_count: 0, workflow_runs: [] } }],
        effect: Effect.flatMap(WorkflowDispatch, (workflows) =>
          workflows.dispatchAndWait("ci.yml", "main", { poll }).pipe(Effect.flip)
        )
      }).pipe(Effect.forkChild)
      yield* TestClock.adjust(Duration.seconds(3))
      const { value: error, script } = yield* Fiber.join(fiber)
      assert.strictEqual(error.kind, "Rejected")
      assert.strictEqual(error.status, 408)
      assert.isAtLeast(script.count(), 2)
      assert.isAtMost(script.count(), 4)
    })
  )
})

const workflowWire = { id: 1, name: "CI", path: ".github/workflows/ci.yml", state: "active" }

describe("WorkflowInfo return-model compatibility", () => {
  it.effect(
    "decodes and lists the same plain object with all four required fields",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const wire = { id: 123, name: "CI", path: ".github/workflows/ci.yml", state: "disabled_manually" }
      const workflow = WorkflowInfo.make(wire)
      const { value } = yield* runOverScript({
        service: WorkflowDispatch.layer,
        replies: [{ status: 200, body: { total_count: 1, workflows: [wire] } }],
        effect: Effect.flatMap(WorkflowDispatch, (workflows) => workflows.list)
      })
      assert.deepStrictEqual(value, [workflow])
      const decoded = yield* WorkflowInfo.decodeEffect(wire)
      assert.deepStrictEqual(decoded, workflow)
      const encoded = yield* WorkflowInfo.encodeEffect(workflow)
      assert.deepStrictEqual(encoded, wire)
      assert.isTrue(A.every(value, WorkflowInfo.is))
      assert.isFalse(WorkflowInfo.is({ id: 123, name: "CI", path: ".github/workflows/ci.yml" }))
    })
  )
})

/** One malformed run field, and the run that carries it. */
interface MalformedRun {
  readonly field: string
  readonly run: unknown
}

const malformedRuns: ReadonlyArray<MalformedRun> = [
  { field: "id", run: { ...completed, id: 1.5 } },
  { field: "status", run: { ...completed, status: {} } },
  { field: "conclusion", run: { ...completed, conclusion: 7 } },
  { field: "url", run: { ...completed, html_url: null } }
]

/** Where a malformed run is read: by discovery after a dispatch, or directly. */
interface RunReader {
  readonly label: string
  readonly operation: string
  readonly replies: (run: unknown) => ReadonlyArray<Reply>
  readonly read: (workflows: WorkflowDispatchShape) => Effect.Effect<WorkflowRunStatus, GitHubError, Repo>
  readonly calls: number
}

const runReaders: ReadonlyArray<RunReader> = [
  {
    label: "direct reads",
    operation: "WorkflowDispatch.runStatus",
    replies: (run) => [{ status: 200, body: run }],
    read: (workflows) => workflows.runStatus(42),
    calls: 1
  },
  {
    label: "discovery",
    operation: "WorkflowDispatch.dispatchAndWait",
    replies: (run) => [{ status: 204 }, { status: 200, body: { total_count: 1, workflow_runs: [run] } }],
    read: (workflows) => workflows.dispatchAndWait("ci.yml", "main", { poll }),
    calls: 2
  }
]

describe("WorkflowDispatch response decoding", () => {
  for (const { field, run } of malformedRuns) {
    for (const reader of runReaders) {
      it.effect(
        `reports malformed run ${field} in ${reader.label} as a typed failure`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
          const { value: error, script } = yield* runOverScript({
            service: WorkflowDispatch.layer,
            replies: reader.replies(run),
            effect: Effect.flatMap(WorkflowDispatch, (workflows) => Effect.flip(reader.read(workflows)))
          })
          assert.instanceOf(error, GitHubError)
          assert.strictEqual(error.kind, "Decode")
          assert.strictEqual(error.operation, reader.operation)
          assert.strictEqual(script.count(), reader.calls)
        })
      )
    }
  }

  it.effect(
    "preserves unknown status and omitted conclusion defaults",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const { value } = yield* runOverScript({
        service: WorkflowDispatch.layer,
        replies: [{ status: 200, body: { id: 42, status: null, conclusion: null, html_url: "run" } }],
        effect: Effect.flatMap(WorkflowDispatch, (workflows) => workflows.runStatus(42))
      })
      assert.isTrue(WorkflowRunStatus.is(value))
      assert.strictEqual(value.status, "unknown")
      assert.strictEqual(value.conclusion, undefined)
      assert.deepStrictEqual(value, WorkflowRunStatus.make({ id: 42, status: "unknown", url: "run" }))
    })
  )

  const malformedWorkflows: ReadonlyArray<MalformedRun> = [
    { field: "id", run: { ...workflowWire, id: null } },
    { field: "name", run: { ...workflowWire, name: 42 } },
    { field: "path", run: { ...workflowWire, path: null } },
    { field: "state", run: { ...workflowWire, state: {} } }
  ]
  for (const { field, run } of malformedWorkflows) {
    it.effect(
      `list reports malformed workflow ${field} as a typed decode failure`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const { value: error } = yield* runOverScript({
          service: WorkflowDispatch.layer,
          replies: [{ status: 200, body: { total_count: 2, workflows: [workflowWire, run] } }],
          effect: Effect.flatMap(WorkflowDispatch, (workflows) => Effect.flip(workflows.list))
        })
        assert.instanceOf(error, GitHubError)
        assert.strictEqual(error.kind, "Decode")
        assert.strictEqual(error.operation, "WorkflowDispatch.list")
      })
    )
  }

  it.effect(
    "list preserves order and selects plain workflow fields",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const secondWire = { ...workflowWire, id: 2, state: "disabled_manually" }
      const { value } = yield* runOverScript({
        service: WorkflowDispatch.layer,
        replies: [
          {
            status: 200,
            body: {
              total_count: 2,
              workflows: [
                { ...secondWire, ignored: "metadata" },
                { ...workflowWire, ignored: "metadata" }
              ]
            }
          }
        ],
        effect: Effect.flatMap(WorkflowDispatch, (workflows) => workflows.list)
      })
      assert.isTrue(A.every(value, WorkflowInfo.is))
      assert.deepStrictEqual(value, [WorkflowInfo.make(secondWire), WorkflowInfo.make(workflowWire)])
    })
  )
})
