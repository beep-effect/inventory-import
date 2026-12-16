/**
 * The contact verbs on both lanes against an HTTP double: creating and deleting contacts and folders, listing default,
 * folder and child resources, never replaying a contact POST after a throttle, a 503 or a transport failure, a same-
 * mailbox continuation, and refusing app-only `/me` addressing and cross-mailbox pagination. The delegated
 * configuration accepts only the approved read scopes, and absent response fields that arrive as null decode to none.
 *
 * @packageDocumentation
 */

import { describe, it, layer } from "@effect/vitest"
import { assertFalse, assertNone, assertSome, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as S from "effect/Schema"
import * as Str from "effect/String"
import type * as HttpClient from "effect/http/HttpClient"

import {
  M365,
  M365ContactDraft,
  M365CreateContactFolderRequest,
  M365CreateContactRequest,
  M365DeleteContactFolderRequest,
  M365DeleteContactRequest,
  M365ListContactFoldersRequest,
  M365ListContactsRequest,
  M365_CONTACT_SEED_PROPERTY_ID
} from "@beep/m365/M365"
import { M365ConfigInput } from "@beep/m365/M365Config"
import type { M365Error, M365ErrorReason } from "@beep/m365/M365Error"
import { GraphContact, GraphContactProperty } from "@beep/m365/M365Graph"

import { assertRoundTrip } from "./support/codec.ts"
import { fcRuns } from "./support/fcRuns.ts"
import type { Respond } from "./support/graphHttp.ts"
import {
  GRAPH_BASE_URL,
  GraphHttp,
  appOnlyLayer,
  delegatedLayer,
  empty,
  headerOf,
  reasonOf,
  reply,
  routes,
  transportFailure
} from "./support/graphHttp.ts"

const draft = M365ContactDraft.make({
  displayName: "Fixture person",
  emailAddresses: [],
  businessPhones: [],
  categories: ["beep-practice-contacts-seed"],
  singleValueExtendedProperties: [
    GraphContactProperty.make({ id: M365_CONTACT_SEED_PROPERTY_ID, value: "fixture-run" })
  ]
})

const wire = {
  id: "contact-fixture",
  displayName: "Fixture person",
  givenName: null,
  mobilePhone: null,
  emailAddresses: [],
  categories: ["beep-practice-contacts-seed"],
  changeKey: "version-1",
  personalNotes: "Private synthetic backup field"
}

/** What the fixture answers a contact or folder request with. */
const fixturePayload = (input: { readonly method: string; readonly url: string }): unknown =>
  input.method === "POST"
    ? Str.endsWith("contactFolders")(input.url)
      ? { id: "folder-fixture", displayName: "Fixture folder" }
      : wire
    : {
        value:
          Str.includes("contactFolders")(input.url) && !Str.includes("/contacts")(input.url)
            ? [{ id: "folder-fixture", displayName: null }]
            : [wire]
      }

/** The fixture's answers, every one but a delete's carrying the given status. */
const contactsAnswer =
  (status: number): Respond =>
  ({ request, url }) =>
    Effect.succeed(
      request.method === "DELETE"
        ? empty({ status: 204, headers: {} })
        : reply({ body: fixturePayload({ method: request.method, url }), status, headers: { "retry-after": "0" } })
    )

/** One lane: its layer, the mailbox its requests name, and the route those requests reach. */
interface Lane {
  readonly name: string
  readonly layer: (input: {
    readonly maxRetries: number
  }) => Layer.Layer<M365 | GraphHttp | HttpClient.HttpClient, M365Error>
  readonly userId: O.Option<string>
  readonly route: string
}

const lanes: ReadonlyArray<Lane> = [
  { name: "delegated", layer: delegatedLayer, userId: O.none(), route: `${GRAPH_BASE_URL}/me` },
  {
    name: "app-only",
    layer: appOnlyLayer,
    userId: O.some("fixture-mailbox"),
    route: `${GRAPH_BASE_URL}/users/fixture-mailbox`
  }
]

/** A refusal that must not be replayed: the answer that gives it and the reason it ends with. */
interface Refusal {
  readonly name: string
  readonly respond: Respond
  readonly reason: M365ErrorReason
}

const refusals: ReadonlyArray<Refusal> = [
  { name: "a 429", respond: contactsAnswer(429), reason: "Throttled" },
  { name: "a 503", respond: contactsAnswer(503), reason: "AmbiguousWrite" },
  { name: "a transport failure", respond: transportFailure, reason: "AmbiguousWrite" }
]

const options = { buildPerTest: true, timeout: "5 seconds" } as const

describe("contact verbs", () => {
  it.prop(
    "preserves arbitrary contact drafts across the Graph wire codec",
    [Arbitrary.schema(M365ContactDraft)],
    ([contact]) => {
      assertRoundTrip({ schema: M365ContactDraft, value: contact })
    },
    { arbitrary: fcRuns(25) }
  )

  it.effect(
    "accepts only approved delegated read scopes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const config = { tenantId: "common", clientId: "fixture-client" }
      const accepted = yield* M365ConfigInput.decodeUnknownEffect({ ...config, scopes: ["User.Read", "Mail.Read"] })
      const refused = yield* Effect.forEach(
        ["Contacts.ReadWrite", "Mail.Send", "Files.ReadWrite.All", "unlisted-scope"],
        (scope) => Effect.isFailure(M365ConfigInput.decodeUnknownEffect({ ...config, scopes: [scope] })),
        { concurrency: 1 }
      )

      deepStrictEqual(accepted.scopes, ["User.Read", "Mail.Read"])
      deepStrictEqual(refused, [true, true, true, true])
    })
  )

  for (const lane of lanes) {
    layer(lane.layer({ maxRetries: 0 }), options)(`the ${lane.name} lane`, (it) => {
      it.effect(
        `creates and deletes contacts and folders on ${lane.name}`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
          const testHttp = yield* GraphHttp
          yield* testHttp.respondWith(contactsAnswer(200))
          const m365 = yield* M365
          const contact = yield* m365.createContact(
            M365CreateContactRequest.make({ userId: lane.userId, contact: draft, folderId: O.some("folder-fixture") })
          )
          const folder = yield* m365.createContactFolder(
            M365CreateContactFolderRequest.make({ userId: lane.userId, displayName: "Fixture folder" })
          )
          yield* m365.deleteContact(
            M365DeleteContactRequest.make({
              userId: lane.userId,
              folderId: O.some(folder.id),
              contactId: contact.id,
              changeKey: O.some("version-1")
            })
          )
          yield* m365.deleteContactFolder(
            M365DeleteContactFolderRequest.make({ userId: lane.userId, folderId: folder.id })
          )
          const captures = yield* testHttp.captures

          assertNone(contact.givenName)
          assertNone(contact.mobilePhone)
          assertSome(contact.changeKey, "version-1")
          assertSome(contact.rawJson, wire)
          deepStrictEqual(routes(captures), [
            `POST ${lane.route}/contactFolders/folder-fixture/contacts`,
            `POST ${lane.route}/contactFolders`,
            `DELETE ${lane.route}/contactFolders/folder-fixture/contacts/contact-fixture`,
            `DELETE ${lane.route}/contactFolders/folder-fixture`
          ])
          assertSome(A.head(captures).pipe(O.flatMap((captured) => captured.json)), {
            displayName: "Fixture person",
            emailAddresses: [],
            businessPhones: [],
            categories: ["beep-practice-contacts-seed"],
            singleValueExtendedProperties: [{ id: M365_CONTACT_SEED_PROPERTY_ID, value: "fixture-run" }]
          })
          assertSome(A.head(captures).pipe(O.flatMap(headerOf("content-type"))), "application/json")
          assertSome(A.get(captures, 2).pipe(O.flatMap(headerOf("if-match"))), 'W/"version-1"')
        })
      )

      it.effect(
        `lists default, folder and child resources on ${lane.name}`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
          const testHttp = yield* GraphHttp
          yield* testHttp.respondWith(contactsAnswer(200))
          const m365 = yield* M365
          const contacts = yield* m365.listContacts(
            M365ListContactsRequest.make({ userId: lane.userId, expandMarker: true })
          )
          const folders = yield* m365.listContactFolders(
            M365ListContactFoldersRequest.make({ userId: lane.userId, parentFolderId: O.some("parent-fixture") })
          )
          yield* m365.listContacts(
            M365ListContactsRequest.make({ userId: lane.userId, folderId: O.some("folder-fixture") })
          )
          const captures = yield* testHttp.captures
          const first = new URL(O.getOrThrow(A.head(captures)).url)

          strictEqual(A.length(contacts.value), 1)
          assertNone(O.getOrThrow(A.head(folders.value)).displayName)
          strictEqual(first.pathname, `${new URL(lane.route).pathname}/contacts`)
          strictEqual(
            first.searchParams.get("$expand"),
            `singleValueExtendedProperties($filter=id eq '${M365_CONTACT_SEED_PROPERTY_ID}')`
          )
          assertSome(
            A.get(captures, 1).pipe(O.map((captured) => captured.url)),
            `${lane.route}/contactFolders/parent-fixture/childFolders`
          )
          assertSome(
            A.get(captures, 2).pipe(O.map((captured) => captured.url)),
            `${lane.route}/contactFolders/folder-fixture/contacts`
          )
        })
      )
    })

    layer(lane.layer({ maxRetries: 3 }), options)(`the ${lane.name} lane with retries`, (it) => {
      for (const refusal of refusals) {
        it.effect(
          `never replays a ${lane.name} contact POST after ${refusal.name}`,
          Effect.fnUntraced(function* (): Effect.fn.Return<void, never, GraphHttp | M365> {
            const testHttp = yield* GraphHttp
            yield* testHttp.respondWith(refusal.respond)
            const m365 = yield* M365
            const reason = yield* reasonOf(
              m365.createContact(M365CreateContactRequest.make({ userId: lane.userId, contact: draft }))
            )
            const captures = yield* testHttp.captures

            assertSome(reason, refusal.reason)
            strictEqual(A.length(captures), 1)
          })
        )
      }
    })
  }

  layer(
    appOnlyLayer({ maxRetries: 0 }),
    options
  )((it) => {
    it.effect(
      "accepts same-mailbox continuation with equivalent path encoding",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        yield* testHttp.respondWith(contactsAnswer(200))
        const m365 = yield* M365
        const page = yield* m365.listContacts(
          M365ListContactsRequest.make({
            userId: O.some("fixture@example.test"),
            nextLink: O.some(`${GRAPH_BASE_URL}/users/fixture@example.test/contacts?$skiptoken=fixture-page`)
          })
        )
        const captures = yield* testHttp.captures

        strictEqual(A.length(page.value), 1)
        strictEqual(A.length(captures), 1)
      })
    )

    it.effect(
      "refuses all app-only /me addressing and cross-mailbox pagination",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        const reasons = yield* Effect.all(
          [
            reasonOf(m365.createContact(M365CreateContactRequest.make({ contact: draft }))),
            reasonOf(m365.createContactFolder(M365CreateContactFolderRequest.make({ displayName: "Fixture folder" }))),
            reasonOf(m365.listContacts(M365ListContactsRequest.make({}))),
            reasonOf(m365.listContactFolders(M365ListContactFoldersRequest.make({}))),
            reasonOf(m365.deleteContact(M365DeleteContactRequest.make({ contactId: "fixture" }))),
            reasonOf(
              m365.listContacts(
                M365ListContactsRequest.make({
                  userId: O.some("fixture-mailbox"),
                  nextLink: O.some(`${GRAPH_BASE_URL}/users/other-fixture/contacts`)
                })
              )
            ),
            reasonOf(
              m365.listContacts(
                M365ListContactsRequest.make({
                  userId: O.some("fixture-mailbox"),
                  nextLink: O.some(`${GRAPH_BASE_URL}/me/contacts`)
                })
              )
            )
          ],
          { concurrency: 1 }
        )
        const captures = yield* testHttp.captures

        deepStrictEqual<ReadonlyArray<O.Option<M365ErrorReason>>>(reasons, A.replicate(O.some("RequestEncoding"), 7))
        strictEqual(A.length(captures), 0)
      })
    )
  })

  it.effect(
    "round-trips null-safe response models",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const contact = yield* GraphContact.decodeUnknownEffect(wire)
      const encoded = yield* GraphContact.encodeEffect(contact)

      assertFalse(P.hasProperty(encoded, "givenName"))
      assertNone(contact.givenName)
    })
  )
})
