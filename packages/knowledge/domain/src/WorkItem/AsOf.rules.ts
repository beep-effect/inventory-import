/**
 * Historical answers for one goal step.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import * as F from "effect/Function"

import type { WorkItemAnswer } from "@inventory/knowledge-contract/values/WorkItemAnswer.value"

import type { WorkItemState } from "./WorkItem.state.ts"

/**
 * Read the claim valid at one instant using only history known by the other instant.
 *
 * @category getters
 */
export const answerAt = (_state: WorkItemState, _validAt: DateTime.Utc, _knownAt: DateTime.Utc): WorkItemAnswer =>
  F.hole<WorkItemAnswer>()
