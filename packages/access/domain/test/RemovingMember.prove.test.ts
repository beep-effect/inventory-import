/**
 * Proves {@link RemovingMember}, the decision behind `RemoveMember`, for every state of the organization, the
 * member, the sender and the account's claim and every input: no operator or agent removing a member, only an admin
 * in the record, only a member who is in and under the account named, the count of admins following the role, the
 * member removed, their account's claim released and another member's left held, and every rule of the three
 * aggregates it records on. A rule that is no longer proved fails here by name. What it holds is what must never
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
import { decisionFailures, notProved, ruleNames } from "./proving.ts"

layer(NodeServices.layer)("RemovingMember", (it) => {
  it.effect(
    "keeps every rule of the organization, of the member and its own, for every state and every input",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Prove.ProveError, FileSystem.FileSystem | Path.Path> {
      const report = yield* Prove.decisionReport(RemovingMember, {
        source: new URL("../src/People/RemovingMember.decision.ts", import.meta.url)
      })
      const said = Prove.renderDecision(report)
      // Ours, because `Prove` takes no lock: what is not proved, by name, with what the solver found.
      expect(notProved(report), said).toEqual([])
      // The rules it keeps: the aggregates' under their names, then its own.
      expect(ruleNames(report), said).toEqual([
        "AClaimOfAnotherMemberStaysHeld",
        "ARemovedMemberIsRemoved",
        "Member.AMemberKeepsItsOrganizationAndAccount",
        "MemberAccount.AClaimChangesHolderOnlyThroughFree",
        "NoAgentChangesAMember",
        "NoOperatorChangesAMember",
        "OnlyAMemberWhoIsInIsChanged",
        "OnlyAnAdminInTheRecordChangesAMember",
        "Organization.AFoundedOrganizationStaysFounded",
        "Organization.AnOrganizationKeepsAnAdmin",
        "TheAccountNamedIsTheMembers",
        "TheAdminCountMovesOnlyWithTheMembersRole",
        "TheRemovedMembersAccountIsFree"
      ])
      // The rest of its report: the states it leaves, that it records, that it never dies, its paths, its checks.
      expect(decisionFailures(report), said).toEqual([])
    }),
    1_500_000
  )
})
