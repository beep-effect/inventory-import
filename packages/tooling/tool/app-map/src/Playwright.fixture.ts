/**
 * Playwright Test's `test` with the target's guard on every browser context. A spec that `map test` runs imports
 * `test` and `expect` from `@beep/app-map/playwright`, never from `@playwright/test`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { test as base, expect } from "@playwright/test"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { WorkerGuard } from "./GuardLock.task.ts"
import { GuardBypassRefused, isLockedClient, workerGuard } from "./GuardLock.task.ts"

/**
 * Playwright Test's `test`, every browser context of the worker guarded by the run's target before it is handed out
 *
 * **Details**
 *
 * The configuration guards the worker before any spec module is evaluated (`guardTestProcess`): Node's network is
 * refused, Playwright's client is locked (`lockedMethods`, `refusedMessages`), and every browser context the worker
 * makes blocks service workers and has its browser intercepted browser-wide before it reaches the spec. A test in a
 * worker the configuration did not guard fails before it starts. The requests the guard refused during a test are
 * attached to it as `guard-refusals.json` and named in an annotation, so the trace viewer and the report show them
 * beside the step that sent them.
 *
 * **Gotchas**
 *
 * The spec check (`checkSpec`) admits only the fixture's names and Playwright's page methods before the spec is
 * loaded; the lock holds even for a spec it would refuse.
 *
 * @category programs
 */
// The refusals attached to a test, as the report shows them.
const RefusalsReport = S.fromJsonString(S.Array(S.Struct({ method: S.String, url: S.String, reason: S.String })), {
  space: 2
}).pipe(withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec) })))

const test = base.extend<{ readonly _guardRefusals: void }, { readonly _mapGuard: WorkerGuard }>({
  _mapGuard: [
    ({ playwright }, use) => {
      const guard = workerGuard()
      if (O.isNone(guard))
        return Promise.reject(
          GuardBypassRefused.make({
            message: "This worker is not guarded: run specs with `bun run beep map test --target <file>`"
          })
        )
      // The client the runner hands specs must be the one the guard locked, not another copy of Playwright.
      if (!isLockedClient(playwright.chromium))
        return Promise.reject(
          GuardBypassRefused.make({
            message:
              "This worker's Playwright is not the copy the mapping guard locked: install one version of Playwright and run again"
          })
        )
      return use(guard.value)
    },
    { scope: "worker", auto: true }
  ],
  _guardRefusals: [
    ({ _mapGuard }, use, testInfo) => {
      const from = _mapGuard.refused().length
      return use().then(() => {
        const refusals = A.drop(_mapGuard.refused(), from)
        if (!A.isReadonlyArrayNonEmpty(refusals)) return
        testInfo.annotations.push({ type: "guard", description: refusals.length + " requests refused by the guard" })
        return Effect.runPromise(RefusalsReport.encodeEffect(refusals)).then((body) =>
          testInfo.attach("guard-refusals.json", { body, contentType: "application/json" })
        )
      })
    },
    { auto: true }
  ]
})

/**
 * Playwright Test's `expect`, from the same copy of the runner as {@link test}.
 *
 * @category programs
 */
export { expect, test }
