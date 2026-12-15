import { assert, describe, it } from "@effect/vitest"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as TestClock from "effect/testing/TestClock"

import type { GitHubError } from "@beep/github/GitHubError"
import { Repo } from "@beep/github/Repo"
import type { WorkflowDispatchAndWaitOptions, WorkflowDispatchOptions } from "@beep/github/WorkflowDispatch"
import { WorkflowDispatch, WorkflowInfo, WorkflowRunStatus } from "@beep/github/WorkflowDispatch"

import { defectMessage } from "./support/fixtures.ts"
import { REPO } from "./support/harness.ts"
import { callAt, runOverScript } from "./support/services.ts"

const ciWorkflow = WorkflowInfo.make({ id: 1, name: "CI", path: "ci.yml", state: "active" })

describe("WorkflowDispatch test doubles", () => {
  it.effect(
    "unstubbed methods name the member when they run, the list included",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const service = WorkflowDispatch.makeTest()
      const inRepo = Repo.provide(REPO)
      const dispatch = yield* service.dispatch("ci.yml", "main", {}).pipe(inRepo, defectMessage)
      assert.match(dispatch, /dispatch\(\) was called but not stubbed/)
      const runStatus = yield* service.runStatus(1).pipe(inRepo, defectMessage)
      assert.match(runStatus, /runStatus\(\) was called but not stubbed/)
      const dispatchAndWait = yield* service.dispatchAndWait("ci.yml", "main", {}).pipe(inRepo, defectMessage)
      assert.match(dispatchAndWait, /dispatchAndWait\(\) was called but not stubbed/)
      const list = yield* service.list.pipe(inRepo, defectMessage)
      assert.match(list, /list\(\) was called but not stubbed/)
    })
  )

  const run = WorkflowRunStatus.make({ id: 1, status: "completed", url: "run/1" })
  it.layer(
    Layer.mergeAll(
      WorkflowDispatch.layerTest({
        dispatch: dual(3, (workflow: string, ref: string, _options: WorkflowDispatchOptions.Encoded) =>
          Effect.sync(() => assert.deepStrictEqual([workflow, ref], ["ci.yml", "main"]))
        ),
        runStatus: (id: number) =>
          Effect.sync(() => {
            assert.strictEqual(id, 1)
            return run
          }),
        list: Effect.succeed([ciWorkflow]),
        dispatchAndWait: dual(3, (_workflow: string, _ref: string, _options: WorkflowDispatchAndWaitOptions.Encoded) =>
          Effect.succeed(run)
        )
      }),
      Repo.layer(REPO)
    ),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "test layers retain every supplied method and result",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, WorkflowDispatch | Repo> {
        const service = yield* WorkflowDispatch
        yield* service.dispatch("ci.yml", "main", {})
        const status = yield* service.runStatus(1)
        assert.strictEqual(status, run)
        const listed = yield* service.list
        assert.deepStrictEqual(listed, [ciWorkflow])
        const waited = yield* service.dispatchAndWait("ci.yml", "main", {})
        assert.strictEqual(waited, run)
      })
    )
  })

  it.layer(Layer.mergeAll(WorkflowDispatch.layerTest(), Repo.layer(REPO)), { timeout: "30 seconds" })((it) => {
    it.effect(
      "the default test layer defers the list defect until it runs",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, WorkflowDispatch | Repo> {
        const service = yield* WorkflowDispatch
        const repo = yield* Repo
        const message = yield* service.list.pipe(Repo.provide(repo), defectMessage)
        assert.match(message, /list\(\) was called but not stubbed/)
      })
    )
  })
})

describe("WorkflowDispatch defaults", () => {
  it.effect(
    "missing run status becomes unknown and a null conclusion is omitted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const { value } = yield* runOverScript({
        service: WorkflowDispatch.layer,
        replies: [{ status: 200, body: { id: 1, status: null, conclusion: null, html_url: "run/1" } }],
        effect: Effect.flatMap(WorkflowDispatch, (service) => service.runStatus(1))
      })
      assert.strictEqual(value.status, "unknown")
      assert.strictEqual(value.conclusion, undefined)
      assert.isFalse(value.isDone)
    })
  )

  it.effect(
    "default polling discovers a completed run without polling options",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const { value, script } = yield* runOverScript({
        service: WorkflowDispatch.layer,
        replies: [
          { status: 204 },
          {
            status: 200,
            body: {
              total_count: 1,
              workflow_runs: [{ id: 7, status: "completed", conclusion: "failure", html_url: "run/7" }]
            }
          }
        ],
        effect: Effect.flatMap(WorkflowDispatch, (service) => service.dispatchAndWait("ci.yml", "main", {}))
      })
      assert.strictEqual(value.id, 7)
      assert.strictEqual(value.conclusion, "failure")
      assert.isTrue(value.isDone)
      assert.strictEqual(callAt(script, 0).body, '{"ref":"main"}')
    })
  )

  it.effect(
    "an empty discovery retries then returns the newly discovered run with inputs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const fiber = yield* runOverScript({
        service: WorkflowDispatch.layer,
        replies: [
          { status: 204 },
          { status: 200, body: { total_count: 0, workflow_runs: [] } },
          {
            status: 200,
            body: { total_count: 1, workflow_runs: [{ id: 9, status: "completed", html_url: "run/9" }] }
          }
        ],
        effect: Effect.flatMap(WorkflowDispatch, (service) =>
          service.dispatchAndWait("ci.yml", "main", {
            inputs: { mode: "test" },
            poll: { timeout: Duration.seconds(30) }
          })
        )
      }).pipe(Effect.forkChild)
      yield* TestClock.adjust(Duration.seconds(10))
      const { value, script } = yield* Fiber.join(fiber)
      assert.strictEqual(value.id, 9)
      assert.strictEqual(script.count(), 3)
      assert.strictEqual(callAt(script, 0).body, '{"ref":"main","inputs":{"mode":"test"}}')
    })
  )
})
