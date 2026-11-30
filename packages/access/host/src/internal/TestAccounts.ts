/**
 * LOCAL TEST ACCOUNTS. Five real accounts in the two seeded organizations, all three roles, and one person in both,
 * so nobody who runs the app has to sign up to see it. `bun run dev` writes them into the local database
 * (`bun run db:migrate` applies seeds/accounts.sql, which the app CLI's `db accounts` writes from the list
 * below), and the sign-in page offers them in one click while TEST_ACCOUNTS is on (development; off in a production
 * build). They are ordinary Better Auth accounts with a scrypt password hash: nothing about signing in as one differs
 * from signing in as anyone else.
 *
 * The one thing not to break: the page offers only the accounts the database holds (`Members.testAccounts`), so a
 * database that was never seeded (a deployed one) offers none, whatever the setting says.
 *
 * @packageDocumentation
 */

import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Role } from "@inventory/kernel/Role"
import { DisplayName } from "@inventory/kernel/Text"

import { $AccessHostId } from "./identity.ts"

const $I = $AccessHostId.create("TestAccounts")

/** The one password of every test account. Written in README.md; it opens nothing outside a local database. */
export const testAccountPassword = "local-test-password"

class SeededMembership extends S.Opaque<SeededMembership, { readonly brand: unique symbol }>()(
  S.Struct({
    memberId: MemberId.pipe(S.annotateKey({ description: "The member to link or create" })),
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The member's organization" })),
    role: Role.pipe(
      S.annotateKey({ description: "The new member's role, or null to link an existing member" }),
      S.OptionFromNullOr
    )
  }).pipe($I.annoteSchema("SeededMembership", { description: "A membership linked or created by the account seed" }))
) {}

class SeededAccount extends S.Opaque<SeededAccount, { readonly brand: unique symbol }>()(
  S.Struct({
    userId: UserId.pipe(S.annotateKey({ description: "The user the seed creates" })),
    name: DisplayName.pipe(S.annotateKey({ description: "The account holder's display name" })),
    email: AccountEmail.pipe(S.annotateKey({ description: "The email the account signs in with" })),
    memberships: S.Array(SeededMembership).pipe(S.annotateKey({ description: "The organizations the account joins" }))
  }).pipe($I.annoteSchema("SeededAccount", { description: "A seeded sign-in account and its memberships" }))
) {}

const SeedList = S.Array(SeededAccount).pipe(
  $I.annoteSchema("SeedList", { description: "The local test accounts in sign-in order" })
)

/** The seeded people: user id, name, email and memberships, in the order the sign-in page lists them. */
export const seededAccounts = S.decodeResult(SeedList)([
  {
    userId: "usr_dana",
    name: "Dana Whitfield",
    email: "dana@example-works.test",
    memberships: [
      { memberId: "mem_dana", organizationId: "org_prairie", role: null },
      { memberId: "mem_dana_northline", organizationId: "org_northline", role: "viewer" }
    ]
  },
  {
    userId: "usr_marcus",
    name: "Marcus Oyelaran",
    email: "marcus@example-works.test",
    memberships: [{ memberId: "mem_marcus", organizationId: "org_prairie", role: null }]
  },
  {
    userId: "usr_priya",
    name: "Priya Raman",
    email: "priya@example-works.test",
    memberships: [{ memberId: "mem_priya", organizationId: "org_prairie", role: null }]
  },
  {
    userId: "usr_elena",
    name: "Elena Sokolova",
    email: "elena@sample-supply.test",
    memberships: [{ memberId: "mem_elena", organizationId: "org_northline", role: null }]
  },
  {
    userId: "usr_tom",
    name: "Tom Becker",
    email: "tom@sample-supply.test",
    memberships: [{ memberId: "mem_tom", organizationId: "org_northline", role: null }]
  }
]).pipe(
  Result.flatMap(S.encodeResult(SeedList)),
  Result.getOrThrowWith(() => Invariant.make({ message: "The local test account seed is invalid." }))
)
