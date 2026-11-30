/**
 * The host's own schemas generate only values they accept (docs/standards/schema-first.md, SF-7).
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as Match from "effect/Match"
import * as TestSchema from "effect/testing/TestSchema"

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

const runs = { runs: 50 }

describe("every host schema generates only valid values", () => {
  it("StagePassword", () => new TestSchema.Asserts(StagePassword).arbitrary().verifyGeneration(runs))
  it("MembershipAction", () => new TestSchema.Asserts(MembershipAction).arbitrary().verifyGeneration(runs))
  it("SeededMembershipRow", () => new TestSchema.Asserts(SeededMembershipRow).arbitrary().verifyGeneration(runs))
  it("SeededMembership", () => new TestSchema.Asserts(SeededMembership).arbitrary().verifyGeneration(runs))
  it("SeededAccount", () => new TestSchema.Asserts(SeededAccount).arbitrary().verifyGeneration(runs))
  it("SeedList", () => new TestSchema.Asserts(SeedList).arbitrary().verifyGeneration(runs))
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
        Match.valueTags(membership, {
          LinkExisting: ({ memberId }) => [memberId],
          CreateMembership: ({ memberId, role }) => [memberId, role]
        })
      )
    ).toEqual([["mem_dana"], ["mem_dana_northline", "viewer"]])
  })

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
