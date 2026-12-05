/**
 * How long a deploy of the model's Worker waits for the views and projections it adds or rebuilds to be filled
 * (host-08): one value, given once to the platform every model of the Worker shares (`ModelWorker.main.ts`), since the
 * library keys the shared platform by it (`@alchemy.run/domain/src/Cloudflare/index.ts`, `layerDurableObjects`). Past
 * it the deploy fails with the library's `BackfillStillRunning`, naming how far each fill has got, while the fill goes
 * on: the next deploy waits on it again from where it is.
 *
 * **Details**
 *
 * Thirty minutes, the library's own default, stated so the deploy jobs can be held to it: Benjamin gave the three
 * deploy jobs 45 minutes rather than shorten this wait (2026-11-26, "Deploy jobs to 45 minutes",
 * `explorations/alchemy-domain/DECISIONS.md`), so a job is not cut off before the library says why. The one thing not
 * to break: this stays below every deploy job's `timeout-minutes` less its other steps, which the deploy workflow's
 * test reads from this file (`packages/tooling/tool/cli/test/DeployWorkflow.test.ts`).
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
