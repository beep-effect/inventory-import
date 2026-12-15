/**
 * Proves `RemovingMember`, the decision behind `RemoveMember`, for every state of the organization, the member and the sender and every input: no operator or agent removing a member, only an admin in the record, only a member who is in, the count of admins following the role, and the member removed, and every rule of the
 * two aggregates it records on. A rule that is no longer proved fails here by name. What it holds is what must never
 * happen; that a valid act is taken is a story's (`Members.story.test.ts`).
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"

import * as Prove from "@alchemy.run/domain/Prove"

import { RemovingMember } from "../src/People/RemovingMember.decision.ts"
import { notProved, ruleNames, standingOf, standings } from "./proving.ts"

layer(NodeServices.layer)("RemovingMember", (it) => {
  it.effect(
    "keeps every rule of the organization, of the member and its own, for every state and every input",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Prove.ProveError, FileSystem.FileSystem | Path.Path> {
      const report = yield* Prove.decisionReport(RemovingMember, {
        source: new URL("../src/People/RemovingMember.decision.ts", import.meta.url)
      })
      const said = Prove.renderDecision(report)
      // Ours, because `Prove` takes no lock: what is not proved, by name, with what the solver found.
      expect(notProved(standings(report)), said).toEqual([])
      // The rules it keeps: the aggregates' under their names, then its own.
      expect(ruleNames(report), said).toEqual([
        "ARemovedMemberIsRemoved",
        "Member.AMemberKeepsItsOrganizationAndAccount",
        "NoAgentChangesAMember",
        "NoOperatorChangesAMember",
        "OnlyAMemberWhoIsInIsChanged",
        "OnlyAnAdminInTheRecordChangesAMember",
        "Organization.AFoundedOrganizationStaysFounded",
        "Organization.AnOrganizationKeepsAnAdmin",
        "TheAdminCountMovesOnlyWithTheMembersRole"
      ])
      // Every state it leaves is one its aggregate's schema allows.
      expect(standingOf(report.schema), said).toBe("proved")
      // Some state lets it record: it is not proved only because it never does anything.
      expect(report.accepted, said).toBe(true)
      // No input makes the real decide die.
      expect(report.dies, said).toBeUndefined()
      // Past 4,096 paths the prover proves nothing: a rule or a check that adds paths shows here first.
      expect(report.paths, said).toBeLessThanOrEqual(4_096)
      // Every check of every schema is one the prover reads, and the code did what it read.
      expect(report.unread).toEqual([])
      expect(report.unkept).toEqual([])
      expect(report.agreement.differs, said).toEqual([])
    }),
    1_500_000
  )
})
