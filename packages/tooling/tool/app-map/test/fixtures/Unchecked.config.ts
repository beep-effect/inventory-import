/**
 * The attack test's configuration: `map test`'s own (`testConfig`) with the spec check skipped, so a spec the check
 * would refuse runs, and the worker's guard is all that stands between it and the server.
 *
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node-shared/NodeFileSystem"
import * as NodePath from "@effect/platform-node-shared/NodePath"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import { testConfig } from "../../src/TestConfig.task.ts"

export default await Effect.runPromise(
  testConfig({ checkSpecs: false }).pipe(Effect.provide(Layer.mergeAll(NodeFileSystem.layer, NodePath.layer)))
)
