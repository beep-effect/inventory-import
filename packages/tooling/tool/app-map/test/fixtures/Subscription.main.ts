/**
 * Run the subscription trial with the recorder’s Bun runtime.
 * @packageDocumentation
 */

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as BunServices from "@effect/platform-bun/BunServices"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"

import { subscriptionTrial } from "./Subscription.fixture.ts"

Effect.gen(function* () {
  const origin = yield* Config.String("APP_MAP_FIXTURE_ORIGIN")
  yield* subscriptionTrial(origin)
}).pipe(Effect.scoped, Effect.provide(BunServices.layer), BunRuntime.runMain)
