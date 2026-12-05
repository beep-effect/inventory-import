/**
 * A daily check observes only active enrollments.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as DateTime from "effect/DateTime"
import type * as Effect from "effect/Effect"
import type * as HttpApiError from "effect/http-api/HttpApiError"

import { $I } from "./identity.ts"

/**
 * The scheduled entry point uses the time supplied by the scheduler.
 *
 * @category services
 */
export interface QuietWatchShape {
  readonly check: (now: DateTime.Utc) => Effect.Effect<void, HttpApiError.InternalServerError>
}

/**
 * The receipt watcher for the ingest bucket.
 *
 * @category services
 */
export class QuietWatch extends Context.Service<QuietWatch, QuietWatchShape>()($I.id("QuietWatch")) {}
