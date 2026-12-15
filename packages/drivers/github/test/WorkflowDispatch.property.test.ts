import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"

import { WorkflowDispatchOptions, WorkflowInfo, WorkflowRunStatus } from "@beep/github/WorkflowDispatch"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

import { fcRuns } from "./support/fcRuns.ts"

describe("WorkflowDispatch schema property floor", () => {
  roundTrips({ name: "WorkflowInfo", schema: WorkflowInfo })
  roundTrips({ name: "WorkflowRunStatus", schema: WorkflowRunStatus })
  roundTrips({ name: "WorkflowDispatchOptions", schema: WorkflowDispatchOptions })
})

it.effect.prop(
  "WorkflowRunStatus is done exactly when GitHub says completed",
  [Arbitrary.schema(WorkflowRunStatus)],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
    const encoded = yield* WorkflowRunStatus.encodeEffect(value)
    const decoded = yield* WorkflowRunStatus.decodeEffect(encoded)
    assert.strictEqual(decoded.isDone, /^completed$/u.test(value.status))
  }),
  { arbitrary: fcRuns(100) }
)
