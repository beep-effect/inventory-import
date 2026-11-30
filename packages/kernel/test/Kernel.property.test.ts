/**
 * Every exported schema generates only values it accepts (schema-first rule SF-7), and the role order is a total
 * order consistent with `Role`'s list.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSome, assertSuccess } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import type { Brand } from "effect/Brand"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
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
  ActivityInsert: Activity.insert,
  ActivityUpdate: Activity.update,
  ActivityJson: Activity.json,
  ActivityJsonCreate: Activity.jsonCreate,
  ActivityJsonUpdate: Activity.jsonUpdate,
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
  it.prop(
    "agrees with the order of Role's list",
    [Arbitrary.schema(Role), Arbitrary.schema(Role)],
    ([a, b]) => {
      const rankA = A.findFirstIndex(Role.literals, (r) => r === a)
      const rankB = A.findFirstIndex(Role.literals, (r) => r === b)
      assertSome(
        O.zipWith(rankA, rankB, (actual, minimum) => actual >= minimum),
        hasRole(a, b)
      )
    },
    runs
  )
  it("lets a role do what lower roles can, and refuses one below the minimum", () => {
    const order = ["viewer", "editor", "admin"] as const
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

  const uuid = "8f0c4d2e-1a2b-4c3d-8e9f-0a1b2c3d4e5f"
  const invalid: unknown = "not-a-uuid"
  const uuidSchemas = [
    { name: "RequestId", schema: RequestId },
    { name: "ActivityId", schema: ActivityId }
  ]
  it.each(uuidSchemas)("$name decodes a UUID", ({ schema }) => {
    assertSuccess(S.decodeResult(schema)(uuid), schema.make(uuid))
  })
  it.effect.each(uuidSchemas)(
    "$name refuses non-UUID text",
    Effect.fnUntraced(function* ({
      schema
    }): Effect.fn.Return<void, (string & Brand<"RequestId">) | (string & Brand<"ActivityId">)> {
      const refused = yield* S.decodeUnknownEffect(schema)(invalid).pipe(Effect.flip)
      expect(SchemaIssue.makeFormatterStandardSchemaV1()(refused.issue).issues).toStrictEqual([
        { path: [], message: "Expected a UUID" }
      ])
    })
  )
})
