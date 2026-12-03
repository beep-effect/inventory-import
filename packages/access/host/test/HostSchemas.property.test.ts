/**
 * The host's own schemas generate only values they accept (docs/standards/schema-first.md, SF-7).
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as TestSchema from "effect/testing/TestSchema"

import { InvalidAuthBaseUrl } from "@inventory/access-host/AuthOptions"
import { StagePassword } from "@inventory/access-host/Config"
import {
  MembershipAction,
  SeedList,
  SeededAccount,
  SeededMembership,
  SeededMembershipRow,
  decodedSeededAccounts,
  seededAccounts
} from "@inventory/access-host/TestAccounts"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

import {
  AuthAccountRow,
  InvitationRow,
  MemberRow,
  OrganizationRow,
  RateLimitRow,
  SessionRow,
  UserRow,
  VerificationRow
} from "../src/internal/authRows.ts"

const runs = { runs: 50 }

describe("every host schema generates only valid values", () => {
  it("StagePassword", () => new TestSchema.Asserts(StagePassword).arbitrary().verifyGeneration(runs))
  it("InvalidAuthBaseUrl", () => new TestSchema.Asserts(InvalidAuthBaseUrl).arbitrary().verifyGeneration(runs))
  it("MembershipAction", () => new TestSchema.Asserts(MembershipAction).arbitrary().verifyGeneration(runs))
  it("SeededMembershipRow", () => new TestSchema.Asserts(SeededMembershipRow).arbitrary().verifyGeneration(runs))
  it("SeededMembership", () => new TestSchema.Asserts(SeededMembership).arbitrary().verifyGeneration(runs))
  it("SeededAccount", () => new TestSchema.Asserts(SeededAccount).arbitrary().verifyGeneration(runs))
  it("SeedList", () => new TestSchema.Asserts(SeedList).arbitrary().verifyGeneration(runs))
  it("OrganizationRow", () => new TestSchema.Asserts(OrganizationRow).arbitrary().verifyGeneration(runs))
  it("MemberRow", () => new TestSchema.Asserts(MemberRow).arbitrary().verifyGeneration(runs))
  it("UserRow", () => new TestSchema.Asserts(UserRow).arbitrary().verifyGeneration(runs))
  it("SessionRow", () => new TestSchema.Asserts(SessionRow).arbitrary().verifyGeneration(runs))
  it("AuthAccountRow", () => new TestSchema.Asserts(AuthAccountRow).arbitrary().verifyGeneration(runs))
  it("VerificationRow", () => new TestSchema.Asserts(VerificationRow).arbitrary().verifyGeneration(runs))
  it("InvitationRow", () => new TestSchema.Asserts(InvitationRow).arbitrary().verifyGeneration(runs))
  it("RateLimitRow", () => new TestSchema.Asserts(RateLimitRow).arbitrary().verifyGeneration(runs))
})

describe("the test account seed", () => {
  it("decodes Dana's memberships as a link followed by a new membership", () => {
    const memberships = pipe(
      decodedSeededAccounts,
      A.filter((account) => account.userId === "usr_dana"),
      A.flatMap((account) => account.memberships)
    )
    expect(
      A.map(memberships, (membership) =>
        MembershipAction.match(membership, {
          LinkExisting: ({ memberId }) => [memberId],
          CreateMembership: ({ memberId, role }) => [memberId, role]
        })
      )
    ).toEqual([["mem_dana"], ["mem_dana_northline", "viewer"]])
  })

  it.effect(
    "converts each CLI role to a create action and null to a link, and encodes each back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(SeededMembership)
      const membership = {
        memberId: MemberId.make("mem_dana"),
        organizationId: OrganizationId.make("org_prairie")
      }
      for (const role of Role.literals) {
        const row = { ...membership, role }
        const action = MembershipAction.cases.CreateMembership.make(row)
        yield* asserts.decoding().succeedEffect(row, action)
        yield* asserts.encoding().succeedEffect(action, row)
      }
      const row = { ...membership, role: null }
      const action = MembershipAction.cases.LinkExisting.make(membership)
      yield* asserts.decoding().succeedEffect(row, action)
      yield* asserts.encoding().succeedEffect(action, row)
    })
  )

  it("preserves account order and the CLI's nullable-role rows", () => {
    const seededUserIds = A.map(decodedSeededAccounts, (account) => account.userId)
    expect(seededUserIds).toEqual(["usr_dana", "usr_marcus", "usr_priya", "usr_elena", "usr_tom"])
    expect(A.map(seededAccounts, (account) => account.userId)).toEqual(seededUserIds)
    expect(A.map(seededAccounts, (account) => account.memberships)).toEqual([
      [
        { memberId: "mem_dana", organizationId: "org_prairie", role: null },
        { memberId: "mem_dana_northline", organizationId: "org_northline", role: "viewer" }
      ],
      [{ memberId: "mem_marcus", organizationId: "org_prairie", role: null }],
      [{ memberId: "mem_priya", organizationId: "org_prairie", role: null }],
      [{ memberId: "mem_elena", organizationId: "org_northline", role: null }],
      [{ memberId: "mem_tom", organizationId: "org_northline", role: null }]
    ])
  })
})
