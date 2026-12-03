/**
 * The published API document describes every field of the session and the people requests (decision 2026-12-01, the
 * published API document applies all 14 fixes): read from the document the access groups generate, each field names
 * what it is, not only the shared schema it points at. The email components and every field named `email` are pinned
 * as they were while an email was a plain string: an email held as a `Redacted` still travels as that string, so the
 * document must not change.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as HttpApi from "effect/http-api/HttpApi"
import * as OpenApi from "effect/http-api/OpenApi"

import { IdentityApi, PeopleApi } from "@inventory/access-contract/Access.contract"
import { emailDescription } from "@inventory/access-contract/People/values/EmailToFind.value"

import { $AccessContractId } from "../src/internal/identity.ts"

const $I = $AccessContractId.create("AccessOpenApiTest")

const document = OpenApi.fromApi(HttpApi.make("access").add(IdentityApi).add(PeopleApi))

/** A field's own description. */
class Described extends S.Opaque<Described, { readonly brand: unique symbol }>()(
  S.Struct({ description: S.NonEmptyString }).pipe(
    $I.annoteSchema("Described", { description: "A field of the document with its own description" })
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
    $I.annoteSchema("AllOf", { description: "A field of the document made of the schemas it lists" })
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
    $I.annoteSchema("WithProperties", { description: "An object schema of the document, by its fields" })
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
    $I.annoteSchema("Alternatives", { description: "A schema of the document that is one of several object schemas" })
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

/** A field's description, found by the end of its schema's component name and its key. */
const fieldDescription = (field: { readonly schema: string; readonly key: string }): O.Option<string> =>
  R.findFirst(
    document.components.schemas,
    (_, name) => P.isString(name) && Str.endsWith(`_${field.schema}`)(name)
  ).pipe(
    O.flatMap(([, found]) => fieldsOf(found)),
    O.flatMap(R.get(field.key)),
    O.flatMap(descriptionOf)
  )

describe("the access groups' API document", () => {
  it.each([
    { schema: "SessionState_SignedOut", key: "status", says: "This session's state: nobody is signed in" },
    {
      schema: "SessionState_NoOrganization",
      key: "status",
      says: "This session's state: signed in, with no organization to act in"
    },
    { schema: "SessionState_Ready", key: "status", says: "This session's state: a member is ready to act" },
    {
      schema: "SessionState_Ready",
      key: "actor",
      says: "The member this session acts as: the same member the me endpoint answers"
    },
    ...A.map(["SessionState_SignedOut", "SessionState_NoOrganization", "SessionState_Ready"], (schema) => ({
      schema,
      key: "features",
      says: "The sign-in features the settings turned on or off, as the browser needs them in every state"
    })),
    { schema: "SessionState_Membership", key: "role", says: "The account's role in this organization" },
    { schema: "People_AddPersonProblem", key: "kind", says: "Why the person could not be added" },
    {
      schema: "People_AddPerson",
      key: "role",
      says: "The role the person being added is given in this organization"
    },
    {
      schema: "People_ChangeRole",
      key: "role",
      says: "The role the member is given in this organization, in place of the one they have"
    },
    {
      schema: "People_AddPersonOutcomeEncoded",
      key: "success",
      says: "The person added, or already in the organization with that role"
    },
    {
      schema: "People_AddPersonOutcomeEncoded",
      key: "failure",
      says: "Why the person could not be added, shown beside the email typed"
    }
  ])("describes $schema's $key", ({ schema, key, says }) => {
    assertSome(fieldDescription({ schema, key }), says)
  })
})

/** A component's name in the document, from the identifier its schema is annotated with. */
const componentOf = (identifier: string): string => Str.replace(/[@/]/g, "_")(identifier)

const $Session = $AccessContractId.create("Session/SessionState")
const $People = $AccessContractId.create("People/People")
const accountEmail = componentOf($Session.make("AccountEmail"))
const emailToFind = `${componentOf($People.make("EmailToFind"))}Encoded`
const person = componentOf($AccessContractId.create("People/Person").make("Person"))
const reference = (component: string) => ({ $ref: `#/components/schemas/${component}` })

/** Every field named `email` in the document, by the component that holds it. */
const emailFields = R.getSomes(
  R.map(document.components.schemas, (schema) => O.flatMap(fieldsOf(schema), R.get("email")))
)

describe("the email fields of the access groups' API document", () => {
  it("has the two email components it had, and no other", () => {
    expect(A.sort(A.filter(R.keys(document.components.schemas), Str.includes("Email")), Str.Order)).toEqual(
      A.sort([emailToFind, accountEmail], Str.Order)
    )
    expect(R.get(document.components.schemas, accountEmail)).toEqual(
      O.some({
        type: "string",
        maxLength: 254,
        title: "AccountEmail",
        description: "The email an account signs in with"
      })
    )
    expect(R.get(document.components.schemas, emailToFind)).toEqual(
      O.some({ type: "string", description: emailDescription, examples: ["elena@sample-supply.test"] })
    )
  })

  it("writes every email field as it did", () => {
    const personEmail = {
      anyOf: [reference(accountEmail), { type: "null" }],
      allOf: [{ description: "The email of the person's account; null for a member with no account" }]
    }
    const signedIn = { allOf: [reference(accountEmail), { description: "The email of the signed-in account" }] }
    expect(emailFields).toEqual({
      [person]: personEmail,
      [`${person}_1`]: personEmail,
      [componentOf($People.make("AddPerson"))]: reference(emailToFind),
      [componentOf($Session.make("Ready"))]: signedIn,
      [componentOf($Session.make("NoOrganization"))]: signedIn,
      [componentOf($Session.make("TestAccount"))]: {
        allOf: [reference(accountEmail), { description: "The email the account signs in with" }]
      }
    })
  })
})
