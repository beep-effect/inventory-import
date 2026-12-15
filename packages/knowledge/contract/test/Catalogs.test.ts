/**
 * Every review outcome has words, even when a probe could not run.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"

it("8. gives each case its own words and distinguishes an unavailable probe", async () => {
  const { englishReason } = await import("../src/Reason.catalog.ts")
  const { englishReturnReason } = await import("../src/ReturnReason.catalog.ts")
  const { englishProposalStatus } = await import("../src/ProposalStatus.catalog.ts")
  const { englishWorkItemAnswer } = await import("../src/WorkItemAnswer.catalog.ts")
  const { englishAuthorship } = await import("../src/Authorship.catalog.ts")
  const { englishCorrection } = await import("../src/Correction.catalog.ts")
  const { englishProbeAnswer } = await import("../src/ProbeAnswer.catalog.ts")
  const words = [
    englishReason({ _tag: "WaitsOnPullRequest", number: 704 }),
    englishReason({ _tag: "WaitsOnGoal", goal: "forms" }),
    englishReason({ _tag: "WaitsOnStep", goal: "forms", step: 7 }),
    englishReason({ _tag: "WaitsOnDecision", decision: "review" }),
    englishReason({ _tag: "CheckFailing", check: "build" }),
    englishReason({ _tag: "WaitsOnBenjamin" }),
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
  for (const word of words) expect(word.trim()).not.toBe("")
  expect(englishProbeAnswer("NotChecked")).toBe("Could not check")
})
