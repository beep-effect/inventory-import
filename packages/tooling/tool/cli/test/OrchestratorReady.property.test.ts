/**
 * The schemas of `orchestrator ready` generate only valid values (SF-7), and whatever a pull request's facts are, a
 * part GitHub did not give keeps it from being ready.
 *
 * @packageDocumentation
 */

import { expect, prop } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import { blockersOf, checksOf } from "../src/commands/Orchestrator/Ready.rules.ts"
import {
  FrozenFiles,
  OrchestratorReady,
  ReadyBlocker,
  ReadyCheck,
  ReadyPull,
  ReadyQueueState,
  ReadyRow,
  ReadySubmission,
  ReadySuite
} from "../src/commands/Orchestrator/Ready.schema.ts"
import type { SweepRunState } from "../src/commands/Orchestrator/Sweep.schema.ts"
import { WorkflowRunOnWire } from "../src/commands/Orchestrator/TellGitHub.service.ts"
import { mainRedFor, mendsOf } from "../src/commands/Pr/PrMerge.rules.ts"
import { MainRun } from "../src/commands/Pr/PrMerge.schema.ts"
import { generates } from "./support/properties.ts"

generates({ name: "WorkflowRunOnWire", schema: WorkflowRunOnWire })
generates({ name: "ReadyQueueState", schema: ReadyQueueState })
generates({ name: "ReadyCheck", schema: ReadyCheck })
generates({ name: "ReadySuite", schema: ReadySuite })
generates({ name: "ReadyPull", schema: ReadyPull })
generates({ name: "FrozenFiles", schema: FrozenFiles })
generates({ name: "ReadyBlocker", schema: ReadyBlocker })
generates({ name: "ReadyRow", schema: ReadyRow })
generates({ name: "OrchestratorReady", schema: OrchestratorReady })
generates({ name: "ReadySubmission", schema: ReadySubmission })

prop(
  "names a blocker for each part GitHub did not give, any check that has not passed, any open thread and a red main",
  [Arbitrary.schema(ReadyPull), Arbitrary.schema(MainRun)],
  ([pull, run]) => {
    const now = DateTime.makeUnsafe("2026-12-26T12:00:00Z")
    const blockers = blockersOf({ pull, frozen: [], now, main: Result.succeed({ push: run, night: run }) })
    const stands = (state: SweepRunState) => A.some(checksOf(pull), (check) => check.state === state)
    expect(A.filter(blockers, ReadyBlocker.guards.NotKnown)).toHaveLength(A.length(pull.unread))
    expect(A.some(blockers, ReadyBlocker.guards.ThreadsOpen)).toBe(pull.unresolved > 0)
    expect(A.some(blockers, ReadyBlocker.guards.ChecksRed)).toBe(stands("Red"))
    expect(A.some(blockers, ReadyBlocker.guards.ChecksCancelled)).toBe(stands("Cancelled"))
    expect(A.some(blockers, ReadyBlocker.guards.ChecksRunning)).toBe(stands("Running"))
    expect(A.some(blockers, ReadyBlocker.guards.MainRed)).toBe(
      O.isSome(mainRedFor({ main: run, night: run, number: pull.number, mends: mendsOf(pull.body) }))
    )
  }
)
