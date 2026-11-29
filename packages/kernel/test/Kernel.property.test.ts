/**
 * Every exported schema generates only values it accepts (schema-first rule SF-7), and the role order is a total
 * order consistent with `Role`'s list.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { CrossSiteRequest, Forbidden, NotSignedIn, TooManyRequests } from "@inventory/kernel/AccessError"
import { Activity } from "@inventory/kernel/Activity"
import { AgentRun } from "@inventory/kernel/AgentRun"
import { ActivityId, MemberId, OrganizationId, RequestId, UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { Role, hasRole } from "@inventory/kernel/Role"
import { RequestSource } from "@inventory/kernel/SameOrigin"
import { SessionVerdict } from "@inventory/kernel/SessionLookup"
import { DisplayName, Instant, Sentence } from "@inventory/kernel/Text"

const runs = { arbitrary: { runs: 50 } }
const schemas: Readonly<Record<string, S.Top>> = {
  OrganizationId,
  MemberId,
  UserId,
  ActivityId,
  RequestId,
  Role,
  DisplayName,
  Sentence,
  Instant,
  Member,
  AgentRun,
  Activity,
  ActivityJson: Activity.json,
  RequestSource,
  SessionVerdict,
  NotSignedIn,
  Forbidden,
  CrossSiteRequest,
  TooManyRequests
}

describe("every schema generates only valid values", () => {
  for (const [name, schema] of R.toEntries(schemas)) {
    it.prop(
      name,
      [Arbitrary.schema(schema)],
      ([value]) => {
        expect(S.is(schema)(value)).toBe(true)
      },
      runs
    )
  }
})

describe("hasRole", () => {
  const order = ["viewer", "editor", "admin"] as const
  it.prop(
    "agrees with the order of Role's list",
    [Arbitrary.schema(Role), Arbitrary.schema(Role)],
    ([a, b]) => {
      const rankA = A.findFirstIndex(order, (r) => r === a)
      const rankB = A.findFirstIndex(order, (r) => r === b)
      assertSome(
        O.zipWith(rankA, rankB, (actual, minimum) => actual >= minimum),
        hasRole(a, b)
      )
    },
    runs
  )
  it("lets a role do what lower roles can, and refuses one below the minimum", () => {
    expect(A.map(order, (role) => A.map(order, (minimum) => hasRole(role, minimum)))).toEqual([
      [true, false, false],
      [true, true, false],
      [true, true, true]
    ])
  })
})

describe("text bounds", () => {
  it.each([
    { name: "DisplayName", schema: DisplayName, maximum: 200 },
    { name: "Sentence", schema: Sentence, maximum: 1_000 }
  ])("$name refuses blank and overlong text", ({ schema, maximum }) => {
    const accepts = S.is(schema)
    expect(accepts("")).toBe(false)
    expect(accepts(" \t\n")).toBe(false)
    expect(accepts(Str.repeat(maximum)("x"))).toBe(true)
    expect(accepts(Str.repeat(maximum + 1)("x"))).toBe(false)
  })
})

describe("ids", () => {
  it("are bounded", () => {
    expect(S.is(OrganizationId)("org_prairie")).toBe(true)
    expect(S.is(MemberId)(Str.repeat(64)("x"))).toBe(true)
    expect(S.is(MemberId)(Str.repeat(65)("x"))).toBe(false)
    expect(S.is(MemberId)("mem dana")).toBe(false)
    expect(S.is(MemberId)("")).toBe(false)
  })
})
