/**
 * The host's schemas generate only values they accept. Sign-in rows redact secrets and email addresses.
 * {@link RateLimitRow} decodes millisecond counts to instants.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { UnknownValue } from "@beep/schema/Wire"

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

describe("the sign-in rows' boundary values", () => {
  it.effect(
    "decode a token, a hash, a proof and an email to a Redacted that prints none of them, and encode the text back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const stored = {
        id: "acc_secret",
        accountId: "usr_secret",
        providerId: "credential",
        userId: "usr_secret",
        accessToken: "access-hidden",
        refreshToken: null,
        idToken: "id-hidden",
        accessTokenExpiresAt: null,
        refreshTokenExpiresAt: null,
        scope: null,
        password: "salt:hash-hidden",
        createdAt: "2026-11-13T00:00:00.000Z",
        updatedAt: "2026-11-13T00:00:00.000Z"
      }
      const account = yield* AuthAccountRow.decodeEffect(stored)
      expect(O.map(account.password, Redacted.value)).toEqual(O.some("salt:hash-hidden"))
      expect(O.map(account.accessToken, Redacted.value)).toEqual(O.some("access-hidden"))
      expect(account.refreshToken).toEqual(O.none())
      /** Encode the decoded row with {@link UnknownValue}.FromJson as a log line would print it. */
      const printedAccount = yield* UnknownValue.FromJson.encodeEffect(account)
      expect(printedAccount).not.toMatch(/hidden/)
      const encodedAccount = yield* AuthAccountRow.encodeEffect(account)
      expect(encodedAccount).toEqual(stored)

      const session = yield* SessionRow.decodeEffect({
        id: "ses_secret",
        expiresAt: "2026-11-20T00:00:00.000Z",
        token: "token-hidden",
        createdAt: "2026-11-13T00:00:00.000Z",
        updatedAt: "2026-11-13T00:00:00.000Z",
        ipAddress: null,
        userAgent: null,
        userId: "usr_secret",
        activeOrganizationId: null,
        activeTeamId: null,
        impersonatedBy: null,
        impersonatorName: null
      })
      expect(Redacted.value(session.token)).toBe("token-hidden")
      expect(Formatter.format(session.token)).not.toMatch(/hidden/)

      const verification = yield* VerificationRow.decodeEffect({
        id: "ver_secret",
        identifier: "reset-password:token-hidden",
        value: "proof-hidden",
        expiresAt: "2026-11-20T00:00:00.000Z",
        createdAt: "2026-11-13T00:00:00.000Z",
        updatedAt: "2026-11-13T00:00:00.000Z"
      })
      expect([Redacted.value(verification.identifier), Redacted.value(verification.value)]).toEqual([
        "reset-password:token-hidden",
        "proof-hidden"
      ])
      const printedVerification = yield* UnknownValue.FromJson.encodeEffect(verification)
      expect(printedVerification).not.toMatch(/hidden/)

      const user = yield* UserRow.decodeEffect({
        id: "usr_secret",
        name: "Sam Secret",
        username: "sam_hidden",
        email: "sam@hidden.test",
        emailVerified: 1,
        image: null,
        createdAt: "2026-11-13T00:00:00.000Z",
        updatedAt: "2026-11-13T00:00:00.000Z",
        language: null,
        timeZone: null,
        role: null,
        banned: null,
        banReason: null,
        banExpires: null,
        stripeCustomerId: null
      })
      expect(Redacted.value(user.email)).toBe("sam@hidden.test")
      const printedUser = yield* UnknownValue.FromJson.encodeEffect(user)
      expect(printedUser).not.toMatch(/hidden/)
    })
  )

  it.effect(
    "decode rateLimit's last request from milliseconds to a moment and encode it back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const stored = { id: "rl_1", key: "203.0.113.7/sign-in/email", count: 3, lastRequest: 1_763_000_000_123 }
      const row = yield* RateLimitRow.decodeEffect(stored)
      expect(DateTime.toEpochMillis(row.lastRequest)).toBe(1_763_000_000_123)
      const encoded = yield* RateLimitRow.encodeEffect(row)
      expect(encoded).toEqual(stored)
    })
  )
})
