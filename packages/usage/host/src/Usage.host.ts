/**
 * The usage context as the app runs it, with the allowance domain backed by D1.
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"

import { ModelCallsLive } from "@outside-grade/usage-domain/Allowance/ModelCalls.handler"

import { ModelCallStoreD1 } from "./ModelCallStore.adapter.ts"

/** Supply the app's allowance service over its SQL client. */
export const UsageLive = ModelCallsLive.pipe(Layer.provide(ModelCallStoreD1))
