/**
 * Limits how long deployment waits for new or rebuilt model views to fill. All models share one platform and wait
 * setting. When the wait expires, the platform reports progress and the fill continues. A subsequent deployment
 * resumes waiting on the same fill.
 *
 * **Details**
 *
 * decision: 2026-11-26-model-view-backfill-wait
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"

/**
 * The longest a deploy waits for the Worker's new views to be filled.
 *
 * @category constants
 */
export const backfillWait = Duration.minutes(30)
