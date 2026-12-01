/**
 * The plan the infra tests share for a stage they know is one: `planFor` unwrapped, failing with the refusal's own
 * message when the name is refused.
 *
 * @packageDocumentation
 */

import { assert } from "@effect/vitest"
import { identity } from "effect/Function"
import * as Result from "effect/Result"

import type { StagePlan } from "@beep/infra/Stage"
import { planFor } from "@beep/infra/StagePlan"

/** The plan of a stage the test names, or the test fails with why the name was refused. */
export const planOf = (stage: string): StagePlan =>
  Result.match(planFor(stage), { onSuccess: identity, onFailure: (refused) => assert.fail(refused.message) })
