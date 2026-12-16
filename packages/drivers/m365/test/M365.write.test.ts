/**
 * The app-only lane and the write verbs against an HTTP double: traversal-safe Graph path segments, the app-only scope
 * and authority, token providers built without a network call, all-day windows, events created with an idempotency key
 * and never replayed after a transport failure or a 503, `/me` refused on the app-only lane and kept on the delegated
 * one, conditional patches and deletes, events found by key, message categories, master categories, trusted paging,
 * attachments, mail folders by well-known name, and absent fields that arrive as null. No test calls Graph.
 *
 * @packageDocumentation
 */

import { describe, it, layer } from "@effect/vitest"
import { assertFalse, assertNone, assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import {
  GraphPathSegment,
  M365,
  M365CreateEventRequest,
  M365DeleteEventRequest,
  M365DownloadMessageAttachmentRequest,
  M365EnsureMasterCategoriesRequest,
  M365EventDraft,
  M365EventPatch,
  M365FindEventsByIdempotencyKeyRequest,
  M365GetMailFolderRequest,
  M365ListDrivesRequest,
  M365ListMessageAttachmentsRequest,
  M365ListMessagesRequest,
  M365MasterCategoryDraft,
  M365UpdateEventRequest,
  M365UpdateMessageCategoriesRequest,
  M365_IDEMPOTENCY_KEY_PROPERTY_ID,
  m365AllDayWindow
} from "@beep/m365/M365"
import { M365Auth } from "@beep/m365/M365Auth"
import {
  M365AppOnlyConfigInput,
  M365CertificateCredential,
  M365ClientSecretCredential,
  m365AppOnlyScope,
  resolveM365AppOnlyAuthority
} from "@beep/m365/M365Config"
import type { M365Error, M365ErrorReason } from "@beep/m365/M365Error"
import { GraphEvent } from "@beep/m365/M365Graph"
import { LocalDate, addDays, diffInDays } from "@beep/schema/LocalDate"

import { assertRoundTrip } from "./support/codec.ts"
import { fcRuns } from "./support/fcRuns.ts"
import type { Captured } from "./support/graphHttp.ts"
import {
  GRAPH_BASE_URL,
  GraphHttp,
  TOKEN,
  appOnlyLayer,
  bytesReply,
  delegatedLayer,
  empty,
  failureOf,
  headerOf,
  json,
  reasonOf,
  reply,
  routes,
  transportFailure
} from "./support/graphHttp.ts"

const MAILBOX = "mailbox-id"
const MAILBOX_URL = `${GRAPH_BASE_URL}/users/${MAILBOX}`
const KEY = "docket:0f3a9c2b7d11"

/** The address of the first request the double answered. */
const firstUrl = (captures: ReadonlyArray<Captured>): URL => new URL(O.getOrThrow(A.head(captures)).url)

const clientSecretConfig = M365AppOnlyConfigInput.make({
  clientId: "client-id",
  credential: M365ClientSecretCredential.make({ clientSecret: Redacted.make("fixture-secret") }),
  maxRetries: S.Natural.make(0),
  tenantId: "tenant-id"
})

const dueDate = LocalDate.make({ year: 2030, month: 1, day: 31 })

const dueWindow = m365AllDayWindow(dueDate, "UTC")

const draft = M365EventDraft.make({
  start: dueWindow.start,
  end: dueWindow.end,
  categories: ["Docket - unverified"],
  isAllDay: true,
  showAs: O.some("tentative"),
  subject: "[UNVERIFIED] Response due"
})

const createRequest = M365CreateEventRequest.make({
  event: draft,
  idempotencyKey: O.some(KEY),
  userId: O.some(MAILBOX)
})

const eventResponse = { categories: ["Docket - unverified"], id: "event-id", transactionId: KEY }

/** A day offset that keeps the due date inside the four-digit years. */
const DayOffset = S.Int.check(S.isBetween({ maximum: 40_000, minimum: -40_000 }))

const options = { buildPerTest: true, timeout: "10 seconds" } as const

describe("@beep/m365 app-only lane and write verbs", () => {
  it("rejects URL-normalized traversal in Graph path identifiers", () => {
    assertTrue(GraphPathSegment.is("event-id"))
    deepStrictEqual(
      A.map(
        [".\t.\\messages\\message-id", "event\\other", "event\nother", "event?other", "event#other"],
        GraphPathSegment.is
      ),
      [false, false, false, false, false]
    )
  })

  it("derives the app-only scope and authority from configuration", () => {
    strictEqual(m365AppOnlyScope(GRAPH_BASE_URL), "https://graph.microsoft.com/.default")
    strictEqual(resolveM365AppOnlyAuthority(clientSecretConfig), "https://login.microsoftonline.com/tenant-id")
  })

  layer(M365Auth.makeAppOnlyLayer(clientSecretConfig), { timeout: "10 seconds" })((it) => {
    it.effect(
      "builds the app-only token provider from a client-secret credential without any network call",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, M365Auth> {
        const auth = yield* M365Auth

        assertTrue(Effect.isEffect(auth.acquireToken))
      })
    )
  })

  layer(
    M365Auth.makeAppOnlyLayer(
      M365AppOnlyConfigInput.make({
        clientId: "client-id",
        credential: M365CertificateCredential.make({
          privateKey: Redacted.make("fixture-key-material"),
          thumbprintSha256: "AB12CD34"
        }),
        tenantId: "tenant-id"
      })
    ),
    { timeout: "10 seconds" }
  )((it) => {
    it.effect(
      "builds the app-only token provider from a certificate credential without any network call",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, M365Auth> {
        const auth = yield* M365Auth

        assertTrue(Effect.isEffect(auth.acquireToken))
      })
    )
  })

  it.prop(
    "an all-day window starts on the date and ends exactly one day later",
    [Arbitrary.schema(DayOffset)],
    ([offset]) => {
      const date = addDays(dueDate, offset)
      const window = m365AllDayWindow(date, "UTC")

      strictEqual(window.start.dateTime, `${date.toISOString()}T00:00:00`)
      strictEqual(window.end.dateTime, `${addDays(date, 1).toISOString()}T00:00:00`)
      strictEqual(diffInDays(addDays(date, 1), date), 1)
      strictEqual(window.start.timeZone, window.end.timeZone)
    },
    { arbitrary: fcRuns(100) }
  )

  it.prop(
    "round-trips write models through their encoded shape",
    [Arbitrary.schema(M365EventPatch), Arbitrary.schema(M365EventDraft), Arbitrary.schema(M365MasterCategoryDraft)],
    ([patch, eventDraft, categoryDraft]) => {
      assertRoundTrip({ schema: M365EventPatch, value: patch })
      assertRoundTrip({ schema: M365EventDraft, value: eventDraft })
      assertRoundTrip({ schema: M365MasterCategoryDraft, value: categoryDraft })
    },
    { arbitrary: fcRuns(25) }
  )

  layer(
    appOnlyLayer({ maxRetries: 0 }),
    options
  )((it) => {
    it.effect(
      "creates an event with the idempotency key in both places",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        yield* testHttp.respondWith(() => Effect.succeed(reply({ body: eventResponse, status: 201, headers: {} })))

        const event = yield* m365.createEvent(createRequest)
        const captures = yield* testHttp.captures
        const captured = A.head(captures)

        deepStrictEqual(routes(captures), [`POST ${MAILBOX_URL}/events`])
        strictEqual(event.id, "event-id")
        assertSome(event.transactionId, KEY)
        assertSome(O.flatMap(captured, headerOf("authorization")), `Bearer ${TOKEN}`)
        assertSome(O.flatMap(captured, headerOf("content-type")), "application/json")
        assertSome(
          O.flatMap(captured, (request) => request.json),
          {
            categories: ["Docket - unverified"],
            end: { dateTime: "2030-02-01T00:00:00", timeZone: "UTC" },
            isAllDay: true,
            showAs: "tentative",
            singleValueExtendedProperties: [{ id: M365_IDEMPOTENCY_KEY_PROPERTY_ID, value: KEY }],
            start: { dateTime: "2030-01-31T00:00:00", timeZone: "UTC" },
            subject: "[UNVERIFIED] Response due",
            transactionId: KEY
          }
        )
      })
    )

    it.effect(
      "refuses every /me route before any HTTP call",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365

        const reasons = yield* Effect.all(
          [
            reasonOf(m365.createEvent(M365CreateEventRequest.make({ event: draft }))),
            reasonOf(m365.listMessages(M365ListMessagesRequest.make({}))),
            reasonOf(m365.listDrives(M365ListDrivesRequest.make({}))),
            reasonOf(
              m365.updateMessageCategories(M365UpdateMessageCategoriesRequest.make({ categories: [], messageId: "m" }))
            )
          ],
          { concurrency: 1 }
        )
        const captures = yield* testHttp.captures

        deepStrictEqual<ReadonlyArray<O.Option<M365ErrorReason>>>(reasons, A.replicate(O.some("RequestEncoding"), 4))
        strictEqual(A.length(captures), 0)
      })
    )

    it.effect(
      "patches only the supplied event fields and conditionally deletes by id",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        yield* testHttp.respondWith(({ request }) =>
          Effect.succeed(request.method === "DELETE" ? empty({ status: 204, headers: {} }) : json(eventResponse))
        )

        yield* m365.updateEvent(
          M365UpdateEventRequest.make({
            eventId: "event-id",
            patch: M365EventPatch.make({ categories: O.some(["Docket - verified"]), showAs: O.some("free") }),
            userId: O.some(MAILBOX)
          })
        )
        yield* m365.deleteEvent(
          M365DeleteEventRequest.make({ changeKey: O.some("ck-1"), eventId: "event-id", userId: O.some(MAILBOX) })
        )
        const captures = yield* testHttp.captures

        deepStrictEqual(routes(captures), [
          `PATCH ${MAILBOX_URL}/events/event-id`,
          `DELETE ${MAILBOX_URL}/events/event-id`
        ])
        assertSome(
          O.flatMap(A.get(captures, 0), (captured) => captured.json),
          { categories: ["Docket - verified"], showAs: "free" }
        )
        assertNone(A.get(captures, 1).pipe(O.flatMap((captured) => captured.bytes)))
        assertSome(O.flatMap(A.get(captures, 1), headerOf("if-match")), 'W/"ck-1"')
      })
    )

    it.effect(
      "finds events by idempotency key and rejects keys that could alter the filter",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        yield* testHttp.respondWith(() => Effect.succeed(json({ value: [eventResponse] })))

        const found = yield* m365.findEventsByIdempotencyKey(
          M365FindEventsByIdempotencyKeyRequest.make({ idempotencyKey: KEY, userId: O.some(MAILBOX) })
        )
        // The key is built with its checks off, so the service's own guard is what refuses it.
        const rejected = yield* reasonOf(
          m365.findEventsByIdempotencyKey(
            M365FindEventsByIdempotencyKeyRequest.make(
              { idempotencyKey: "x' or 1 eq 1 or '", userId: O.some(MAILBOX) },
              { disableChecks: true }
            )
          )
        )
        const captures = yield* testHttp.captures
        const url = firstUrl(captures)

        strictEqual(A.length(found.value), 1)
        strictEqual(A.length(captures), 1)
        strictEqual(url.pathname, `/v1.0/users/${MAILBOX}/events`)
        strictEqual(
          url.searchParams.get("$filter"),
          `singleValueExtendedProperties/Any(ep: ep/id eq '${M365_IDEMPOTENCY_KEY_PROPERTY_ID}' and ep/value eq '${KEY}')`
        )
        strictEqual(
          url.searchParams.get("$expand"),
          `singleValueExtendedProperties($filter=id eq '${M365_IDEMPOTENCY_KEY_PROPERTY_ID}')`
        )
        assertSome(rejected, "RequestEncoding")
      })
    )

    it.effect(
      "replaces message categories conditionally on the change key",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        yield* testHttp.respondWith(({ index }) =>
          Effect.succeed(
            index === 0
              ? json({ categories: ["Docket - entered", "M: fixture"], changeKey: "ck-2", id: "message-id" })
              : reply({ body: {}, status: 412, headers: {} })
          )
        )
        const request = M365UpdateMessageCategoriesRequest.make({
          categories: ["Docket - entered", "M: fixture"],
          changeKey: O.some("ck-1"),
          messageId: "message-id",
          userId: O.some(MAILBOX)
        })

        const message = yield* m365.updateMessageCategories(request)
        const stale = yield* failureOf(m365.updateMessageCategories(request))
        const captures = yield* testHttp.captures
        const captured = A.head(captures)

        assertSome(message.categories, ["Docket - entered", "M: fixture"])
        assertSome(message.changeKey, "ck-2")
        assertSome(
          O.map(captured, (request) => `${request.method} ${request.url}`),
          `PATCH ${MAILBOX_URL}/messages/message-id`
        )
        assertSome(O.flatMap(captured, headerOf("if-match")), 'W/"ck-1"')
        assertSome(
          O.flatMap(captured, (request) => request.json),
          { categories: ["Docket - entered", "M: fixture"] }
        )
        assertSome(
          O.map(stale, (error) => error.reason),
          "ResponseStatus"
        )
        assertSome(
          O.flatMap(stale, (error) => error.status),
          412
        )
      })
    )

    it.effect(
      "ensures master categories without touching existing ones",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        // The existing category is read first, then the two missing ones are created in order: the second races.
        yield* testHttp.respondWith(({ index }) =>
          Effect.succeed(
            index === 0
              ? json({ value: [{ color: "preset3", displayName: "docket - UNVERIFIED" }] })
              : index === 1
                ? reply({
                    body: { color: "preset1", displayName: "Docket - reminder", id: "new-id" },
                    status: 201,
                    headers: {}
                  })
                : reply({ body: {}, status: 409, headers: {} })
          )
        )

        const result = yield* m365.ensureMasterCategories(
          M365EnsureMasterCategoriesRequest.make({
            categories: [
              M365MasterCategoryDraft.make({ displayName: "Docket - unverified" }),
              M365MasterCategoryDraft.make({ color: "preset1", displayName: "Docket - reminder" }),
              M365MasterCategoryDraft.make({ displayName: "Docket - raced" })
            ],
            userId: O.some(MAILBOX)
          })
        )
        const captures = yield* testHttp.captures

        deepStrictEqual(
          A.map(result.created, (category) => category.displayName),
          ["Docket - reminder"]
        )
        deepStrictEqual(result.existing, ["Docket - unverified", "Docket - raced"])
        deepStrictEqual(routes(captures), [
          `GET ${MAILBOX_URL}/outlook/masterCategories`,
          `POST ${MAILBOX_URL}/outlook/masterCategories`,
          `POST ${MAILBOX_URL}/outlook/masterCategories`
        ])
        assertSome(
          O.flatMap(A.get(captures, 1), (captured) => captured.json),
          { color: "preset1", displayName: "Docket - reminder" }
        )
      })
    )

    it.effect(
      "pages messages in order and follows only trusted next links",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        const nextLink = `${MAILBOX_URL}/messages?$skiptoken=opaque`
        yield* testHttp.respondWith(({ index }) =>
          Effect.succeed(
            index === 0
              ? json({
                  "@odata.nextLink": nextLink,
                  value: [{ categories: ["P: USPTO"], id: "m1", parentFolderId: "inbox-id" }]
                })
              : json({ value: [{ id: "m2" }] })
          )
        )

        const first = yield* m365.listMessages(
          M365ListMessagesRequest.make({
            bodyContentType: O.some("text"),
            filter: O.some("receivedDateTime ge 2026-07-01T00:00:00Z"),
            orderby: O.some("receivedDateTime asc"),
            userId: O.some(MAILBOX)
          })
        )
        const second = yield* m365.listMessages(
          M365ListMessagesRequest.make({ nextLink: first["@odata.nextLink"], userId: O.some(MAILBOX) })
        )
        const untrusted = yield* reasonOf(
          m365.listMessages(
            M365ListMessagesRequest.make({
              nextLink: O.some("https://graph.example.test/v1.0/users/x/messages"),
              userId: O.some(MAILBOX)
            })
          )
        )
        const captures = yield* testHttp.captures
        const url = firstUrl(captures)

        strictEqual(A.length(captures), 2)
        strictEqual(url.searchParams.get("$orderby"), "receivedDateTime asc")
        strictEqual(url.searchParams.get("$filter"), "receivedDateTime ge 2026-07-01T00:00:00Z")
        deepStrictEqual(A.map(captures, headerOf("prefer")), [O.some('outlook.body-content-type="text"'), O.none()])
        assertSome(
          O.map(A.get(captures, 1), (captured) => captured.url),
          nextLink
        )
        assertSome(
          O.flatMap(A.head(first.value), (message) => message.parentFolderId),
          "inbox-id"
        )
        assertSome(
          O.flatMap(A.head(first.value), (message) => message.categories),
          ["P: USPTO"]
        )
        deepStrictEqual(
          A.map(second.value, (message) => message.id),
          ["m2"]
        )
        assertSome(untrusted, "RequestEncoding")
      })
    )

    it.effect(
      "lists attachment metadata without bytes and downloads one attachment signed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        yield* testHttp.respondWith(({ index }) =>
          Effect.succeed(
            index === 0
              ? json({
                  value: [
                    {
                      "@odata.type": "#microsoft.graph.fileAttachment",
                      contentType: "application/pdf",
                      id: "attachment-id",
                      isInline: false,
                      name: "fixture.pdf",
                      size: 3
                    }
                  ]
                })
              : bytesReply(new Uint8Array([1, 2, 3]))
          )
        )

        const attachments = yield* m365.listMessageAttachments(
          M365ListMessageAttachmentsRequest.make({ messageId: "message-id", userId: O.some(MAILBOX) })
        )
        const content = yield* m365.downloadMessageAttachment(
          M365DownloadMessageAttachmentRequest.make({
            attachmentId: "attachment-id",
            messageId: "message-id",
            userId: O.some(MAILBOX)
          })
        )
        const captures = yield* testHttp.captures

        assertSome(
          O.flatMap(A.head(attachments.value), (attachment) => attachment["@odata.type"]),
          "#microsoft.graph.fileAttachment"
        )
        strictEqual(
          firstUrl(captures).searchParams.get("$select"),
          "id,name,contentType,size,isInline,lastModifiedDateTime"
        )
        deepStrictEqual(content.bytes, new Uint8Array([1, 2, 3]))
        assertSome(
          O.map(A.get(captures, 1), (captured) => captured.url),
          `${MAILBOX_URL}/messages/message-id/attachments/attachment-id/$value`
        )
        assertSome(O.flatMap(A.get(captures, 1), headerOf("authorization")), `Bearer ${TOKEN}`)
      })
    )

    it.effect(
      "reads a mail folder by well-known name and refuses a name that could change the path",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        yield* testHttp.respondWith(() =>
          Effect.succeed(json({ childFolderCount: 0, displayName: "Fixture folder", id: "folder-id" }))
        )

        const folder = yield* m365.getMailFolder(
          M365GetMailFolderRequest.make({ folder: "deleteditems", userId: O.some(MAILBOX) })
        )
        // The folder is built with its checks off, so the service's own guard is what refuses it.
        const rejected = yield* reasonOf(
          m365.getMailFolder(
            M365GetMailFolderRequest.make(
              { folder: "inbox/childFolders", userId: O.some(MAILBOX) },
              { disableChecks: true }
            )
          )
        )
        const withoutMailbox = yield* reasonOf(
          m365.getMailFolder(M365GetMailFolderRequest.make({ folder: "junkemail" }))
        )
        const captures = yield* testHttp.captures

        strictEqual(folder.id, "folder-id")
        assertSome(folder.displayName, "Fixture folder")
        deepStrictEqual(routes(captures), [`GET ${MAILBOX_URL}/mailFolders/deleteditems`])
        assertSome(rejected, "RequestEncoding")
        assertSome(withoutMailbox, "RequestEncoding")
      })
    )

    it.effect(
      "decodes Graph resources whose absent fields arrive as null",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error | S.SchemaError, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        yield* testHttp.respondWith(() =>
          Effect.succeed(
            reply({
              body: {
                ...eventResponse,
                occurrenceId: null,
                onlineMeeting: null,
                onlineMeetingUrl: null,
                recurrence: null,
                seriesMasterId: null
              },
              status: 201,
              headers: {}
            })
          )
        )

        const event = yield* m365.createEvent(createRequest)
        const encoded = yield* GraphEvent.encodeEffect(event)

        strictEqual(event.id, "event-id")
        assertNone(event.seriesMasterId)
        assertFalse(P.hasProperty(encoded, "seriesMasterId"))
      })
    )
  })

  layer(
    delegatedLayer({ maxRetries: 0 }),
    options
  )((it) => {
    it.effect(
      "keeps /me addressing on the delegated lane",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365

        yield* m365.listMessages(M365ListMessagesRequest.make({}))
        const captures = yield* testHttp.captures

        deepStrictEqual(
          A.map(captures, (captured) => captured.url),
          [`${GRAPH_BASE_URL}/me/messages`]
        )
      })
    )
  })

  layer(
    appOnlyLayer({ maxRetries: 2 }),
    options
  )((it) => {
    it.effect(
      "never replays a create after a transport failure",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        yield* testHttp.respondWith(transportFailure)

        const reason = yield* reasonOf(m365.createEvent(createRequest))
        const captures = yield* testHttp.captures

        assertSome(reason, "AmbiguousWrite")
        strictEqual(A.length(captures), 1)
      })
    )

    it.effect(
      "never replays a create after a 503",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        yield* testHttp.respondWith(() =>
          Effect.succeed(reply({ body: {}, status: 503, headers: { "retry-after": "0" } }))
        )

        const failure = yield* failureOf(m365.createEvent(createRequest))
        const captures = yield* testHttp.captures

        assertSome(
          O.map(failure, (error) => error.reason),
          "AmbiguousWrite"
        )
        assertSome(
          O.flatMap(failure, (error) => error.status),
          503
        )
        strictEqual(A.length(captures), 1)
      })
    )

    it.effect(
      "replays a create after an explicit 429 refusal",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        yield* testHttp.respondWith(({ index }) =>
          Effect.succeed(
            index === 0
              ? reply({ body: {}, status: 429, headers: { "retry-after": "0" } })
              : reply({ body: eventResponse, status: 201, headers: {} })
          )
        )

        const event = yield* m365.createEvent(createRequest)
        const captures = yield* testHttp.captures

        strictEqual(event.id, "event-id")
        strictEqual(A.length(captures), 2)
      })
    )
  })
})
