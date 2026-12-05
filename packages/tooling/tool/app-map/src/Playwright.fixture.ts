/**
 * Playwright Test's `test` with the target's guard on every browser context. A spec that `map test` runs imports
 * `test` and `expect` from `@beep/app-map/playwright`, never from `@playwright/test`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import { expect, test as base } from "@playwright/test"

import type { Refused } from "./BrowserGuard.task.ts"
import { GuardBypassRefused, workerGuard } from "./GuardLock.task.ts"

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
export const test = base.extend<{ readonly _guardRefusals: void }, { readonly _mapGuard: Array<Refused> }>({
  _mapGuard: [
    async ({}, use) => {
      const guard = workerGuard()
      if (O.isNone(guard))
        throw GuardBypassRefused.make({
          message: "This worker is not guarded: run specs with `bun run beep map test --target <file>`"
        })
      await use(guard.value.refusals)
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
