/**
 * Playwright Test's `test` with the target's guard on every browser context. A spec that `map test` runs imports
 * `test` and `expect` from `@beep/app-map/playwright`, never from `@playwright/test`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import { test as base, expect } from "@playwright/test"

import type { WorkerGuard } from "./GuardLock.task.ts"
import { GuardBypassRefused, isLockedClient, workerGuard } from "./GuardLock.task.ts"
import { GuardRefusal } from "./GuardRefusal.schema.ts"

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
export const test = base.extend<{ readonly _guardRefusals: void }, { readonly _mapGuard: WorkerGuard }>({
  _mapGuard: [
    ({ playwright }, use) =>
      Effect.runPromise(
        workerGuard().pipe(
          Effect.fromOption,
          Effect.mapError(() =>
            GuardBypassRefused.make({
              message: "This worker is not guarded: run specs with `bun run beep map test --target <file>`"
            })
          ),
          // The client the runner hands specs must be the one the guard locked, not another copy of Playwright.
          Effect.filterOrFail(
            () => isLockedClient(playwright.chromium),
            () =>
              GuardBypassRefused.make({
                message:
                  "This worker's Playwright is not the copy the mapping guard locked: install one version of Playwright and run again"
              })
          ),
          Effect.flatMap((guard) => Effect.promise(() => use(guard)))
        )
      ),
    { scope: "worker", auto: true }
  ],
  _guardRefusals: [
    ({ _mapGuard }, use, testInfo) => {
      const from = _mapGuard.refused().length
      return Effect.runPromise(
        Effect.promise(() => use()).pipe(
          Effect.andThen(() => {
            const refusals = A.drop(_mapGuard.refused(), from)
            if (!A.isReadonlyArrayNonEmpty(refusals)) return Effect.void
            testInfo.annotations.push({
              type: "guard",
              description: refusals.length + " requests refused by the guard"
            })
            return GuardRefusal.ListJson.encodeEffect(A.map(refusals, (refused) => GuardRefusal.make(refused))).pipe(
              Effect.flatMap((body) =>
                Effect.promise(() => testInfo.attach("guard-refusals.json", { body, contentType: "application/json" }))
              )
            )
          })
        )
      )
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
