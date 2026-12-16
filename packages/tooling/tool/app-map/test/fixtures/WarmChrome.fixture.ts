/**
 * Start and close the system Chrome once before the slow files, so the first file does not pay a hosted runner's cold
 * Chrome start inside its own test timeout.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as ManagedRuntime from "effect/ManagedRuntime"

import { chromium } from "playwright-core"

import { findSystemChrome } from "@beep/system-chrome/SystemChrome"

const warmChrome = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const executablePath = yield* findSystemChrome((file) => fs.exists(file).pipe(Effect.orElseSucceed(() => false)))
  yield* Effect.acquireUseRelease(
    Effect.promise(() => chromium.launch({ headless: true, executablePath })),
    (browser) =>
      Effect.promise(() => browser.newPage()).pipe(Effect.flatMap((page) => Effect.promise(() => page.close()))),
    (browser) => Effect.promise(() => browser.close())
  )
})

/** Vitest's global setup for the slow project: it starts Chrome once, opens and closes one page, and closes it. */
export default function setup(): Promise<void> {
  return ManagedRuntime.make(NodeServices.layer).runPromise(warmChrome)
}
