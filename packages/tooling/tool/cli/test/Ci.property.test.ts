/**
 * The `ci` steps' schemas generate only valid values (SF-7), and the ledgers' base is always one the shell would have
 * named: a candidate HEAD holds, a meeting of one with HEAD, or none.
 *
 * @packageDocumentation
 */

import { expect, prop } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { ledgerBase, stagingTurn, stagingTurnOutput } from "../src/commands/Ci/Ci.rules.ts"
import {
  BaseCandidate,
  CacheSettings,
  IssueComment,
  LedgerBase,
  OpenIssue,
  ReleaseHead,
  RobotPin,
  RunnerLine,
  SecurityFinding,
  SecurityReport,
  StagingFacts,
  StagingTurn
} from "../src/commands/Ci/Ci.schema.ts"
import { FallowGroup } from "../src/commands/Ci/FallowGroup.schema.ts"
import { ScanPart } from "../src/commands/Ci/SimilarCode.task.ts"
import { generates } from "./support/properties.ts"

generates({ name: "RunnerLine", schema: RunnerLine })
generates({ name: "BaseCandidate", schema: BaseCandidate })
generates({ name: "LedgerBase", schema: LedgerBase })
generates({ name: "CacheSettings", schema: CacheSettings })
generates({ name: "RobotPin", schema: RobotPin })
generates({ name: "SecurityFinding", schema: SecurityFinding })
generates({ name: "SecurityReport", schema: SecurityReport })
generates({ name: "StagingFacts", schema: StagingFacts })
generates({ name: "StagingTurn", schema: StagingTurn })
generates({ name: "ReleaseHead", schema: ReleaseHead })
generates({ name: "OpenIssue", schema: OpenIssue })
generates({ name: "IssueComment", schema: IssueComment })
generates({ name: "FallowGroup", schema: FallowGroup })
generates({ name: "ScanPart", schema: ScanPart })

prop(
  "the ledgers' base is a candidate that holds the ledgers and HEAD holds, else a meeting of one that holds them, else none",
  [BaseCandidate.pipe(S.Array, Arbitrary.schema)],
  ([candidates]) => {
    LedgerBase.match(ledgerBase(candidates), {
      Candidate: ({ commit }) => {
        expect(A.some(candidates, (one) => one.commit === commit && BaseCandidate.guards.InHistory(one))).toBe(true)
      },
      Joined: ({ candidate, commit }) => {
        expect(A.some(candidates, BaseCandidate.guards.InHistory)).toBe(false)
        expect(
          A.some(
            A.filter(candidates, BaseCandidate.guards.Apart),
            (one) => one.commit === candidate && one.joined.pipe(A.fromOption, A.contains(commit))
          )
        ).toBe(true)
      },
      LawsOwn: () => {
        expect(A.some(candidates, BaseCandidate.guards.InHistory)).toBe(false)
        expect(A.some(A.filter(candidates, BaseCandidate.guards.Apart), (one) => O.isSome(one.joined))).toBe(false)
      }
    })
  }
)

prop(
  "staging deploys exactly when the checked commit holds the last one that passed, and never when a newer one passed",
  [Arbitrary.schema(StagingFacts)],
  ([facts]) => {
    const turn = stagingTurn(facts)
    const deploys = A.some(stagingTurnOutput(turn), (line) => line.name === "deploy" && line.value === "true")
    expect(deploys).toBe(O.isSome(facts.passed) && facts.behind)
    expect(StagingTurn.guards.Passed(turn)).toBe(O.isSome(facts.passed) && !facts.behind && facts.ahead)
  }
)
