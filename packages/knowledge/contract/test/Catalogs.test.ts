/**
 * Every review outcome has words, even when a probe could not run.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"

import { englishAuthorship } from "../src/Authorship.catalog.ts"
import { englishCorrection } from "../src/Correction.catalog.ts"
import { englishProbeAnswer } from "../src/ProbeAnswer.catalog.ts"
import { englishProposalStatus } from "../src/ProposalStatus.catalog.ts"
import { englishReason } from "../src/Reason.catalog.ts"
import { englishReturnReason } from "../src/ReturnReason.catalog.ts"
import { englishWorkItemAnswer } from "../src/WorkItemAnswer.catalog.ts"
import { Reason } from "../src/values/Reason.value.ts"

it("8. gives each case its own words and distinguishes an unavailable probe", () => {
  const words = [
    englishReason(Reason.cases.WaitsOnPullRequest.make({ number: 704 })),
    englishReason(Reason.cases.WaitsOnGoal.make({ goal: "forms" })),
    englishReason(Reason.cases.WaitsOnStep.make({ goal: "forms", step: 7 })),
    englishReason(Reason.cases.WaitsOnDecision.make({ decision: "review" })),
    englishReason(Reason.cases.CheckFailing.make({ check: "build" })),
    englishReason(Reason.cases.WaitsOnBenjamin.make({})),
    englishReturnReason("EvidenceDoesNotSay"),
    englishReturnReason("WrongStep"),
    englishReturnReason("WrongStart"),
    englishReturnReason("AlreadyPublished"),
    englishReturnReason("NotABlocker"),
    englishReturnReason("NeedsAnotherReason"),
    englishProposalStatus("Pending"),
    englishProposalStatus("Accepted"),
    englishProposalStatus("Rejected"),
    englishWorkItemAnswer("Blocked"),
    englishWorkItemAnswer("Cleared"),
    englishWorkItemAnswer("NotKnown"),
    englishWorkItemAnswer("Withdrawn"),
    englishAuthorship("Independent"),
    englishAuthorship("SelfSourced"),
    englishAuthorship("AuthorUnknown"),
    englishCorrection("Changed"),
    englishCorrection("Refuted"),
    englishProbeAnswer("Holds"),
    englishProbeAnswer("Fails"),
    englishProbeAnswer("NotChecked")
  ]
  for (const word of words) expect(word).toMatch(/\S/)
  expect(englishReason(Reason.cases.WaitsOnStep.make({ goal: "forms", step: 7 }))).toBe("Waits on step forms#7")
  expect(englishReason(Reason.cases.WaitsOnPullRequest.make({ number: 704 }))).toBe("Waits on pull request 704")
  expect(englishProbeAnswer("NotChecked")).toBe("Could not check")
})
