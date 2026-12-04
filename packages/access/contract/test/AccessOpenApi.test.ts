/**
 * The published API document describes every field of the session and the people requests (decision 2026-12-01, the
 * published API document applies all 14 fixes): read from the document the access groups generate, each field names
 * what it is, not only the shared schema it points at.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as HttpApi from "effect/http-api/HttpApi"
import * as OpenApi from "effect/http-api/OpenApi"

import { IdentityApi, PeopleApi } from "@inventory/access-contract/Access.contract"

import { $I } from "../src/internal/identity.ts"

const document = OpenApi.fromApi(HttpApi.make("access").add(IdentityApi).add(PeopleApi))

/** A field's own description. */
class Described extends S.Opaque<Described, { readonly brand: unique symbol }>()(
  S.Struct({ description: S.NonEmptyString }).pipe(
    $I.annotate("Described", { description: "A field of the document with its own description" })
  )
) {}
declare namespace Described {
  export interface Encoded {
    readonly description: string
  }
}

/** A field that points at a shared schema, with its description beside it (`allOf: [{ $ref }, { description }]`). */
class AllOf extends S.Opaque<AllOf, { readonly brand: unique symbol }>()(
  S.Struct({ allOf: S.Array(S.Unknown) }).pipe(
    $I.annotate("AllOf", { description: "A field of the document made of the schemas it lists" })
  )
) {}
declare namespace AllOf {
  export interface Encoded {
    readonly allOf: ReadonlyArray<unknown>
  }
}

/** An object schema of the document, by its fields. */
class WithProperties extends S.Opaque<WithProperties, { readonly brand: unique symbol }>()(
  S.Struct({ properties: S.Record(S.String, S.Unknown) }).pipe(
    $I.annotate("WithProperties", { description: "An object schema of the document, by its fields" })
  )
) {}
declare namespace WithProperties {
  export interface Encoded {
    readonly properties: Readonly<Record<string, unknown>>
  }
}

/** A schema of the document that is one of several object schemas (`anyOf`), as a `Result` is written. */
class Alternatives extends S.Opaque<Alternatives, { readonly brand: unique symbol }>()(
  S.Struct({ anyOf: S.Array(WithProperties) }).pipe(
    $I.annotate("Alternatives", { description: "A schema of the document that is one of several object schemas" })
  )
) {}
declare namespace Alternatives {
  export interface Encoded {
    readonly anyOf: ReadonlyArray<WithProperties.Encoded>
  }
}

const isDescribed = S.is(S.toType(Described))
const isAllOf = S.is(S.toType(AllOf))
const isWithProperties = S.is(S.toType(WithProperties))
const isAlternatives = S.is(S.toType(Alternatives))

const descriptionOf = (property: unknown): O.Option<string> =>
  isDescribed(property)
    ? O.some(property.description)
    : isAllOf(property)
      ? A.findFirst(property.allOf, isDescribed).pipe(O.map((one) => one.description))
      : O.none()

/** The fields of one schema of the document: an object's, or every alternative's of an `anyOf`. */
const fieldsOf = (schema: unknown): O.Option<Readonly<Record<string, unknown>>> =>
  isWithProperties(schema)
    ? O.some(schema.properties)
    : isAlternatives(schema)
      ? O.some(R.fromEntries(A.flatMap(schema.anyOf, (one) => R.toEntries(one.properties))))
      : O.none()

/** A field's description, found by its schema's component name and its key. */
const fieldDescription = (field: { readonly schema: string; readonly key: string }): O.Option<string> =>
  R.get(document.components.schemas, `_inventory_access-contract_${field.schema}`).pipe(
    O.flatMap(fieldsOf),
    O.flatMap(R.get(field.key)),
    O.flatMap(descriptionOf)
  )

describe("the access groups' API document", () => {
  it("describes the encoded account email and its length limit", () => {
    expect(document.components.schemas["_inventory_access-contract_AccountEmail"]).toMatchObject({
      type: "string",
      description: "The email an account signs in with",
      maxLength: 254
    })
  })

  it("publishes the session account's member id as an optional organization field", () => {
    expect(document.components.schemas["_inventory_access-contract_OrganizationChoice"]).toMatchObject({
      required: ["id", "name"],
      properties: { memberId: expect.anything() }
    })
    assertSome(
      fieldDescription({ schema: "OrganizationChoice", key: "memberId" }),
      "The signed-in account's own membership, used to clear browser progress"
    )
  })

  it.each([
    { schema: "SignedOut", key: "status", says: "This session's state: nobody is signed in" },
    {
      schema: "NoOrganization",
      key: "status",
      says: "This session's state: signed in, with no organization to act in"
    },
    { schema: "Ready", key: "status", says: "This session's state: a member is ready to act" },
    {
      schema: "Ready",
      key: "actor",
      says: "The member this session acts as: the same member the me endpoint answers"
    },
    ...A.map(["SignedOut", "NoOrganization", "Ready"], (schema) => ({
      schema,
      key: "features",
      says: "The sign-in features the settings turned on or off, as the browser needs them in every state"
    })),
    { schema: "Membership", key: "role", says: "The account's role in this organization" },
    { schema: "AddPersonProblem", key: "kind", says: "Why the person could not be added" },
    {
      schema: "AddPerson",
      key: "role",
      says: "The role the person being added is given in this organization"
    },
    {
      schema: "ChangeRole",
      key: "role",
      says: "The role the member is given in this organization, in place of the one they have"
    },
    {
      schema: "AddPersonOutcomeEncoded",
      key: "success",
      says: "The person added, or already in the organization with that role"
    },
    {
      schema: "AddPersonOutcomeEncoded",
      key: "failure",
      says: "Why the person could not be added, shown beside the email typed"
    }
  ])("describes $schema's $key", ({ schema, key, says }) => {
    assertSome(fieldDescription({ schema, key }), says)
  })
})
