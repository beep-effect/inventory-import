/**
 * Proves {@link AddingMember}, the decision behind `AddMember`, for every state of the organization, the member,
 * the sender and the account's claim and every input: no operator or agent adding a member, only an admin in the
 * record, only to a founded organization, only under a member id no one joined under, only an account no member
 * holds there, the member in with the account and the role asked and holding the account's claim, the count of
 * admins following the role, and every rule of the three aggregates it records on. A rule that is no longer proved
 * fails here by name. What it holds is what must never happen; that a valid add is taken is a story's
 * (`Adding.story.test.ts`).
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"

import * as Prove from "@alchemy.run/domain/Prove"

import { AddingMember } from "../src/People/AddingMember.decision.ts"
import { decisionFailures, notProved, ruleNames } from "./proving.ts"

layer(NodeServices.layer)("AddingMember", (it) => {
  it.effect(
    "keeps every rule of the organization, of the member and its own, for every state and every input",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Prove.ProveError, FileSystem.FileSystem | Path.Path> {
      const report = yield* Prove.decisionReport(AddingMember, {
        source: new URL("../src/People/AddingMember.decision.ts", import.meta.url)
      })
      const said = Prove.renderDecision(report)
      // Ours, because `Prove` takes no lock: what is not proved, by name, with what the solver found.
      expect(notProved(report), said).toEqual([])
      // The rules it keeps: the aggregates' under their names, then its own.
      expect(ruleNames(report), said).toEqual([
        "AJoinedMemberHoldsTheAccountsClaim",
        "AJoinedMemberIsInTheOrganizationAndIdAsked",
        "AnAccountJoinsAnOrganizationOnce",
        "Member.AMemberKeepsItsOrganizationAndAccount",
        "MemberAccount.AClaimChangesHolderOnlyThroughFree",
        "NoAgentAddsAMember",
        "NoOperatorAddsAMember",
        "OnlyAFoundedOrganizationIsAddedTo",
        "OnlyAMemberWhoNeverJoinedJoins",
        "OnlyAnAdminInTheRecordAddsAMember",
        "Organization.AFoundedOrganizationStaysFounded",
        "Organization.AnOrganizationKeepsAnAdmin",
        "TheAdminCountMovesOnlyWithTheMembersRole",
        "TheCountedJoinNamesTheAccountClaimed",
        "TheMemberIsInAsTheAccountAndRoleAsked"
      ])
      // The rest of its report: the states it leaves, that it records, that it never dies, its paths, its checks.
      expect(decisionFailures(report), said).toEqual([])
    }),
    1_500_000
  )
})
