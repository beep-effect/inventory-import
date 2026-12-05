/**
 * Playwright Test's `test` with the target's guard on every browser context. A spec that `map test` runs imports
 * `test` and `expect` from `@beep/app-map/playwright`, never from `@playwright/test`.
 *
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node-shared/NodeFileSystem"
import * as NodePath from "@effect/platform-node-shared/NodePath"
import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"

import { expect, test as base } from "@playwright/test"

import { guardBrowser } from "./GuardLock.task.ts"
import type { Refused } from "./ReadGuard.task.ts"
import type { Target } from "./Target.schema.ts"
import { readTarget } from "./TargetFile.task.ts"
import { TestRunJson, testRunVariable } from "./TestRun.schema.ts"

const runTarget = Effect.fn("Map.runTarget")(function* (): Effect.fn.Return<Target, string> {
  const encoded = yield* Config.String(testRunVariable).pipe(
    Effect.mapError(() => "Run specs with `bun run beep map test --target <file>`, which sets " + testRunVariable)
  )
  const run = yield* S.decodeEffect(TestRunJson)(encoded).pipe(Effect.mapError(() => "Invalid " + testRunVariable))
  const { target } = yield* readTarget(run.target).pipe(
    Effect.mapError((cause) => (typeof cause === "string" ? cause : "Could not read the target file")),
    Effect.provide(Layer.mergeAll(NodeFileSystem.layer, NodePath.layer))
  )
  return target
})

/**
 * Playwright Test's `test`, every browser context of the worker guarded by the run's target before it is handed out
 *
 * **Details**
 *
 * The guard is installed on each browser context the worker makes, the test's own and any a spec opens itself,
 * before the context reaches the spec, and every context blocks service workers. What would send a request from Node
 * or take the guard off is locked on its class's prototype (`guardBrowser`, the methods of `lockedMethods`): an API
 * request context's requests, `route.fetch`, a route a spec adds or removes, and a Chrome DevTools Protocol session.
 * The requests the guard refused during a test are attached to it as `guard-refusals.json` and named in an
 * annotation, so the trace viewer and the report show them beside the step that sent them.
 *
 * **Gotchas**
 *
 * A spec is code run in Node: a `fetch` of its own leaves no browser and meets no guard. The spec check
 * (`checkSpec`) admits only the fixture's names and Playwright's page methods before the spec is loaded.
 *
 * @category programs
 */
export const test = base.extend<{ readonly _guardRefusals: void }, { readonly _mapGuard: Array<Refused> }>({
  _mapGuard: [
    async ({ browser }, use) => {
      const target = await Effect.runPromise(runTarget())
      const refusals: Array<Refused> = []
      const stop = await Effect.runPromise(
        guardBrowser({ browser, target, onRefusal: (refused) => refusals.push(refused) })
      )
      await use(refusals)
      await Effect.runPromise(stop)
    },
    { scope: "worker", auto: true }
  ],
  _guardRefusals: [
    async ({ _mapGuard }, use, testInfo) => {
      const from = _mapGuard.length
      await use()
      const refusals = A.drop(_mapGuard, from)
      if (A.isReadonlyArrayNonEmpty(refusals)) {
        testInfo.annotations.push({ type: "guard", description: refusals.length + " requests refused by the guard" })
        await testInfo.attach("guard-refusals.json", {
          body: JSON.stringify(refusals, null, 2),
          contentType: "application/json"
        })
      }
    },
    { auto: true }
  ]
})

/**
 * Playwright Test's `expect`, from the same copy of the runner as {@link test}.
 *
 * @category programs
 */
export { expect }
