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
import type { BrowserContext } from "playwright-core"

import type { Refused } from "./ReadGuard.task.ts"
import { installReadGuard } from "./ReadGuard.task.ts"
import { readTarget } from "./TargetFile.task.ts"
import { TestRunJson, testRunVariable } from "./TestRun.schema.ts"

const guardContext = Effect.fn("Map.guardTestContext")(function* (input: {
  readonly context: BrowserContext
  readonly onRefusal: (refused: Refused) => void
}): Effect.fn.Return<void, string> {
  const encoded = yield* Config.String(testRunVariable).pipe(
    Effect.mapError(() => "Run specs with `bun run beep map test --target <file>`, which sets " + testRunVariable)
  )
  const run = yield* S.decodeEffect(TestRunJson)(encoded).pipe(Effect.mapError(() => "Invalid " + testRunVariable))
  const { target } = yield* readTarget(run.target).pipe(
    Effect.mapError((cause) => (typeof cause === "string" ? cause : "Could not read the target file")),
    Effect.provide(Layer.mergeAll(NodeFileSystem.layer, NodePath.layer))
  )
  yield* installReadGuard({ context: input.context, target, onRefusal: input.onRefusal })
})

/**
 * Playwright Test's `test`, its `context` guarded by the run's target before the first page opens
 *
 * **Details**
 *
 * The requests the guard refused are attached to the test as `guard-refusals.json` and named in an annotation, so
 * the trace viewer and the report show them beside the step that sent them.
 *
 * @category programs
 */
export const test = base.extend({
  context: async ({ context }, use, testInfo) => {
    const refusals: Array<Refused> = []
    await Effect.runPromise(guardContext({ context, onRefusal: (refused) => refusals.push(refused) }))
    await use(context)
    if (A.isReadonlyArrayNonEmpty(refusals)) {
      testInfo.annotations.push({ type: "guard", description: refusals.length + " requests refused by the guard" })
      await testInfo.attach("guard-refusals.json", {
        body: JSON.stringify(refusals, null, 2),
        contentType: "application/json"
      })
    }
  }
})

/**
 * Playwright Test's `expect`, from the same copy of the runner as {@link test}.
 *
 * @category programs
 */
export { expect }
