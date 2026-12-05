/**
 * Playwright Test's configuration for `bun run beep map test` (`testConfig`): the spec check, then in each worker the
 * guard, before any spec is loaded. It reads the run from the `APP_MAP_TEST_RUN` variable that `map test` sets, so it
 * is never run on its own.
 *
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node-shared/NodeFileSystem"
import * as NodePath from "@effect/platform-node-shared/NodePath"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import { testConfig } from "./src/TestConfig.task.ts"

export default await Effect.runPromise(
  testConfig({ checkSpecs: true }).pipe(Effect.provide(Layer.mergeAll(NodeFileSystem.layer, NodePath.layer)))
)
