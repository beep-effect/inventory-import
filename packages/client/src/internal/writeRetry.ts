/**
 * Retry policy shared by the browser write adapters.
 *
 * @packageDocumentation
 */

import * as Schedule from "effect/Schedule"

import { isTransient } from "../SayError.rules.ts"

/** A write is sent again twice at most, waiting longer each time, only for a failure that may pass. */
export const writeRetry = {
  schedule: Schedule.exponential("400 millis").pipe(Schedule.jittered),
  times: 2,
  while: isTransient
} as const
