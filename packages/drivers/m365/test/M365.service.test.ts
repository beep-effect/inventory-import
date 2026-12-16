/**
 * The delegated Graph service against an HTTP double: the wire shapes of its models, each read verb with a bearer
 * token, a reply's plain-text authored body, `$select`, an auth failure before any request, a refused untrusted delta
 * link and path-segment injection, a file download that never forwards the token, a skipped encrypted file, and
 * throttling with and without `Retry-After`. No test calls Graph.
 *
 * @packageDocumentation
 */

import { describe, it, layer } from "@effect/vitest"
import { assertInclude, assertNone, assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import {
  M365,
  M365DeltaDriveItemsRequest,
  M365DownloadDriveItemContentRequest,
  M365DriveItemDownload,
  M365GetEventRequest,
  M365GetListItemRequest,
  M365GetMessageRequest,
  M365GetSiteRequest,
  M365ListDriveItemVersionsRequest,
  M365ListDrivesRequest,
  M365ListEventsRequest,
  M365ListMessagesRequest,
  M365ListSitesRequest
} from "@beep/m365/M365"
import type { M365AuthShape } from "@beep/m365/M365Auth"
import { M365Auth } from "@beep/m365/M365Auth"
import { M365ConfigInput } from "@beep/m365/M365Config"
import { M365Error } from "@beep/m365/M365Error"
import { GraphDrive, GraphDriveItem, GraphFolder, GraphQuota } from "@beep/m365/M365Graph"

import { assertEncoded, assertRoundTrip, assertWire } from "./support/codec.ts"
import { fcRuns } from "./support/fcRuns.ts"
import type { Respond } from "./support/graphHttp.ts"
import {
  GRAPH_BASE_URL,
  GraphHttp,
  TOKEN,
  bytesReply,
  delegatedLayer,
  failureOf,
  graphHttpLayer,
  headerOf,
  json,
  reasonOf,
  reply
} from "./support/graphHttp.ts"

const SITE_ID = "contoso.sharepoint.com,site-guid,web-guid"
const DRIVE_ID = "b!drive"
const ITEM_ID = "01ABC"
const DOWNLOAD_URL = "https://download.example.test/memo.docx"
const METADATA_URL = `${GRAPH_BASE_URL}/drives/${DRIVE_ID}/items/${ITEM_ID}?$select=id%2Cname%2Csize%2Cfile%2Cfolder%2C%40microsoft.graph.downloadUrl`

/** A Graph address the fixture answers, and its answer. */
interface FixtureRoute {
  readonly url: string
  readonly body: unknown
}

const fixtureRoutes: ReadonlyArray<FixtureRoute> = [
  { url: `${GRAPH_BASE_URL}/sites/${SITE_ID}/drives`, body: { value: [{ id: DRIVE_ID, name: "Documents" }] } },
  { url: `${GRAPH_BASE_URL}/sites?search=legal%20docs`, body: { value: [{ displayName: "Legal Docs", id: SITE_ID }] } },
  { url: `${GRAPH_BASE_URL}/sites/${SITE_ID}`, body: { displayName: "Legal Docs", id: SITE_ID } },
  {
    url: `${GRAPH_BASE_URL}/drives/${DRIVE_ID}/root/delta`,
    body: {
      "@odata.deltaLink": `${GRAPH_BASE_URL}/drives/${DRIVE_ID}/root/delta?token=abc`,
      value: [
        {
          file: { mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
          id: ITEM_ID,
          name: "memo.docx"
        }
      ]
    }
  },
  {
    url: `${GRAPH_BASE_URL}/sites/${SITE_ID}/lists/list-id/items/7?$expand=fields`,
    body: { fields: { Client: "Example Co", Matter: "M-100" }, id: "7" }
  },
  {
    url: `${GRAPH_BASE_URL}/drives/${DRIVE_ID}/items/${ITEM_ID}/versions`,
    body: { value: [{ id: "1.0", size: 128 }] }
  },
  {
    url: `${GRAPH_BASE_URL}/me/messages?$filter=receivedDateTime%20ge%202026-01-01&$top=2`,
    body: { value: [{ id: "message-id", subject: "Status" }] }
  },
  { url: `${GRAPH_BASE_URL}/me/messages/message-id`, body: { id: "message-id", subject: "Status" } },
  {
    url: `${GRAPH_BASE_URL}/users/user-id/events?$top=3`,
    body: { value: [{ id: "event-id", subject: "Hearing" }] }
  },
  { url: `${GRAPH_BASE_URL}/users/user-id/events/event-id`, body: { id: "event-id", subject: "Hearing" } }
]

/** The fixture's answer for an address, or a 404 naming the address it lacks. */
const routeFixture: Respond = ({ url }) =>
  Effect.succeed(
    A.findFirst(fixtureRoutes, (route) => route.url === url).pipe(
      O.match({
        onNone: () => reply({ body: { error: "missing fixture", url }, status: 404, headers: {} }),
        onSome: (route) => json(route.body)
      })
    )
  )

/** The delegated lane whose token provider always refuses. */
const authFailureLayer = M365.makeLayer(
  M365ConfigInput.make({ clientId: "client-id", tenantId: "common", maxRetries: S.Natural.make(0) })
).pipe(
  Layer.provide(
    Layer.sync(M365Auth, () => {
      const acquireToken: M365AuthShape["acquireToken"] = Effect.fail(M365Error.fromReason("Auth", {}))
      return M365Auth.of({ acquireToken })
    })
  ),
  Layer.provideMerge(graphHttpLayer)
)

const options = { buildPerTest: true, timeout: "5 seconds" } as const

describe("@beep/m365 service", () => {
  it("keeps encoded schema wire shapes byte-identical", () => {
    const configWire = {
      authority: "https://login.microsoftonline.com/common",
      clientId: "client-id",
      graphBaseUrl: GRAPH_BASE_URL,
      maxRetries: 3,
      redirectUri: "http://localhost",
      scopes: ["User.Read", "Files.Read.All"],
      tenantId: "common",
      tokenCachePath: ".cache/m365.json"
    }
    const quotaWire = { remaining: 12, total: 24, used: 12 }
    const messagesWire = { filter: "receivedDateTime ge 2026-01-01", top: 2, userId: "user-id" }

    assertWire({ schema: M365ConfigInput, input: configWire, encoded: configWire })
    const drive = assertWire({
      schema: GraphDrive,
      input: { id: DRIVE_ID, quota: quotaWire },
      encoded: { id: DRIVE_ID, quota: quotaWire }
    })
    assertEncoded({ schema: GraphQuota, value: O.getOrThrow(drive.quota), encoded: quotaWire })
    assertWire({ schema: GraphFolder, input: { childCount: 2 }, encoded: { childCount: 2 } })
    assertWire({
      schema: GraphDriveItem,
      input: { folder: { childCount: 2 }, id: ITEM_ID, size: 3 },
      encoded: { folder: { childCount: 2 }, id: ITEM_ID, size: 3 }
    })
    assertWire({ schema: M365ListMessagesRequest, input: messagesWire, encoded: messagesWire })
    assertWire({ schema: M365ListSitesRequest, input: {}, encoded: { search: "*" } })
    const throttled = M365Error.fromReason("Throttled", {
      resource: "drives",
      retryAfterSeconds: 12,
      status: 429,
      url: `${GRAPH_BASE_URL}/me/drives`
    })
    deepStrictEqual(Struct.omit(throttled.pipe(M365Error.encodeResult, Result.getOrThrow), ["_tag"]), {
      reason: "Throttled",
      resource: "drives",
      retryAfterSeconds: 12,
      status: 429,
      url: `${GRAPH_BASE_URL}/me/drives`
    })
  })

  it.prop(
    "round-trips schema-derived m365 models through their encoded shape",
    [
      Arbitrary.schema(M365ConfigInput),
      Arbitrary.schema(M365Error),
      Arbitrary.schema(GraphDriveItem),
      Arbitrary.schema(M365ListMessagesRequest),
      Arbitrary.schema(M365DriveItemDownload)
    ],
    ([config, error, item, request, download]) => {
      assertRoundTrip({ schema: M365ConfigInput, value: config })
      assertRoundTrip({ schema: M365Error, value: error })
      assertRoundTrip({ schema: GraphDriveItem, value: item })
      assertRoundTrip({ schema: M365ListMessagesRequest, value: request })
      assertRoundTrip({ schema: M365DriveItemDownload, value: download })
    },
    { arbitrary: fcRuns(50) }
  )

  layer(
    delegatedLayer({ maxRetries: 0 }),
    options
  )((it) => {
    it.effect(
      "decodes Graph fixtures for each read verb and sends bearer auth to Graph",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        yield* testHttp.respondWith(routeFixture)
        const m365 = yield* M365

        const drives = yield* m365.listDrives(M365ListDrivesRequest.make({ siteId: O.some(SITE_ID) }))
        const sites = yield* m365.listSites(M365ListSitesRequest.make({ search: "legal docs" }))
        const site = yield* m365.getSite(M365GetSiteRequest.make({ siteId: SITE_ID }))
        const delta = yield* m365.deltaDriveItems(M365DeltaDriveItemsRequest.make({ driveId: DRIVE_ID }))
        const listItem = yield* m365.getListItem(
          M365GetListItemRequest.make({ itemId: "7", listId: "list-id", siteId: SITE_ID })
        )
        const versions = yield* m365.listDriveItemVersions(
          M365ListDriveItemVersionsRequest.make({ driveId: DRIVE_ID, itemId: ITEM_ID })
        )
        const messages = yield* m365.listMessages(
          M365ListMessagesRequest.make({ filter: O.some("receivedDateTime ge 2026-01-01"), top: O.some(2) })
        )
        const message = yield* m365.getMessage(M365GetMessageRequest.make({ messageId: "message-id" }))
        const events = yield* m365.listEvents(M365ListEventsRequest.make({ top: O.some(3), userId: O.some("user-id") }))
        const event = yield* m365.getEvent(M365GetEventRequest.make({ eventId: "event-id", userId: O.some("user-id") }))
        const captures = yield* testHttp.captures

        assertSome(A.head(drives.value).pipe(O.map((drive) => drive.id)), DRIVE_ID)
        assertSome(A.head(sites.value).pipe(O.map((found) => found.id)), SITE_ID)
        strictEqual(site.id, SITE_ID)
        assertSome(A.head(delta.value).pipe(O.map((item) => item.id)), ITEM_ID)
        strictEqual(listItem.id, "7")
        assertSome(A.head(versions.value).pipe(O.map((version) => version.id)), "1.0")
        assertSome(A.head(messages.value).pipe(O.map((found) => found.id)), "message-id")
        strictEqual(message.id, "message-id")
        assertSome(A.head(events.value).pipe(O.map((found) => found.id)), "event-id")
        strictEqual(event.id, "event-id")
        deepStrictEqual(
          A.map(captures, (captured) => captured.url),
          A.map(fixtureRoutes, (route) => route.url)
        )
        deepStrictEqual(
          A.map(captures, headerOf("authorization")),
          A.replicate(O.some(`Bearer ${TOKEN}`), A.length(fixtureRoutes))
        )
        deepStrictEqual(
          A.map(captures, headerOf("accept")),
          A.replicate(O.some("application/json"), A.length(fixtureRoutes))
        )
      })
    )

    it.effect(
      "reads a reply's plain-text uniqueBody through $select and a text Prefer header",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        yield* testHttp.respondWith(() =>
          Effect.succeed(
            json({
              "@odata.context": "https://graph.microsoft.com/v1.0/$metadata#users('me')/messages(...)/$entity",
              "@odata.etag": 'W/"CQAAABYAAAA"',
              id: "AAMkAGI2",
              internetMessageId: "<CAF=reply@mail.example.com>",
              receivedDateTime: "2026-10-06T12:00:00Z",
              from: { emailAddress: { name: "Attorney", address: "attorney@example.com" } },
              sender: { emailAddress: { name: "Attorney", address: "attorney@example.com" } },
              uniqueBody: {
                contentType: "text",
                content: "Approved, see line below.\r\nI approve design-figure sheet set abc for filing.\r\n"
              }
            })
          )
        )
        const m365 = yield* M365
        const message = yield* m365.getMessageAuthoredText(M365GetMessageRequest.make({ messageId: "message-id" }))
        const captures = yield* testHttp.captures
        const url = A.head(captures).pipe(O.map((captured) => captured.url))

        assertInclude(message.uniqueBody.content, "I approve design-figure sheet set abc for filing.")
        strictEqual(message.from.emailAddress.address, "attorney@example.com")
        strictEqual(A.length(captures), 1)
        assertSome(O.map(url, Str.includes("/me/messages/message-id?")), true)
        assertSome(
          O.map(url, (text) =>
            Str.includes("$select=id,internetMessageId,receivedDateTime,from,sender,uniqueBody")(
              decodeURIComponent(text)
            )
          ),
          true
        )
        assertSome(A.head(captures).pipe(O.flatMap(headerOf("prefer"))), 'outlook.body-content-type="text"')
      })
    )

    it.effect(
      "refuses an HTML uniqueBody instead of falling back",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        yield* testHttp.respondWith(() =>
          Effect.succeed(
            json({
              id: "AAMkAGI2",
              internetMessageId: "<CAF=reply@mail.example.com>",
              receivedDateTime: "2026-10-06T12:00:00Z",
              from: { emailAddress: { address: "attorney@example.com" } },
              sender: { emailAddress: { address: "attorney@example.com" } },
              uniqueBody: { contentType: "html", content: "<p>I approve</p>" }
            })
          )
        )
        const m365 = yield* M365
        const reason = yield* reasonOf(
          m365.getMessageAuthoredText(M365GetMessageRequest.make({ messageId: "message-id" }))
        )

        assertSome(reason, "ResponseDecoding")
      })
    )

    it.effect(
      "reads only the selected fields of one message through $select, and nothing more without one",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        yield* testHttp.respondWith(() =>
          Effect.succeed(
            json({
              id: "AAMkAGI2",
              subject: "Office action response",
              receivedDateTime: "2026-10-06T12:00:00Z",
              from: { emailAddress: { address: "examiner@example.com" } },
              webLink: "https://outlook.example.com/mail/AAMkAGI2"
            })
          )
        )
        const m365 = yield* M365
        const message = yield* m365.getMessage(
          M365GetMessageRequest.make({
            messageId: "message-id",
            select: O.some("subject,from,receivedDateTime,webLink"),
            userId: O.some("user-id")
          })
        )
        yield* m365.getMessage(M365GetMessageRequest.make({ messageId: "message-id" }))
        const captures = yield* testHttp.captures

        assertSome(message.subject, "Office action response")
        deepStrictEqual(
          A.map(captures, (captured) => decodeURIComponent(captured.url)),
          [
            `${GRAPH_BASE_URL}/users/user-id/messages/message-id?$select=subject,from,receivedDateTime,webLink`,
            `${GRAPH_BASE_URL}/me/messages/message-id`
          ]
        )
      })
    )

    it.effect(
      "rejects untrusted deltaLink values before sending signed continuation requests",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const untrustedDeltaLink = `${GRAPH_BASE_URL}.evil.tld/drives/${DRIVE_ID}/root/delta?token=abc`
        const testHttp = yield* GraphHttp
        yield* testHttp.respondWith(({ url }) =>
          Effect.succeed(
            url === `${GRAPH_BASE_URL}/drives/${DRIVE_ID}/root/delta`
              ? json({ "@odata.deltaLink": untrustedDeltaLink, value: [] })
              : reply({ body: { error: "unexpected continuation fetch", url }, status: 500, headers: {} })
          )
        )
        const m365 = yield* M365
        const firstPage = yield* m365.deltaDriveItems(M365DeltaDriveItemsRequest.make({ driveId: DRIVE_ID }))
        const reason = yield* reasonOf(
          m365.deltaDriveItems(
            M365DeltaDriveItemsRequest.make({ deltaLink: O.some(untrustedDeltaLink), driveId: DRIVE_ID })
          )
        )
        const captures = yield* testHttp.captures

        assertSome(firstPage["@odata.deltaLink"], untrustedDeltaLink)
        assertSome(reason, "RequestEncoding")
        strictEqual(A.length(captures), 1)
      })
    )

    it.effect(
      "rejects path-segment injection in Graph identifier request fields before HTTP",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const m365 = yield* M365
        const testHttp = yield* GraphHttp
        // Each request is built with its checks off, so the service's own guard is what refuses the segment.
        const unchecked = { disableChecks: true } as const
        const requests = A.flatMap(
          ["../../me", "%2E%2E"],
          (injected): ReadonlyArray<Effect.Effect<unknown, M365Error>> => [
            m365.listDrives(M365ListDrivesRequest.make({ siteId: O.some(injected) }, unchecked)),
            m365.getSite(M365GetSiteRequest.make({ siteId: injected }, unchecked)),
            m365.deltaDriveItems(M365DeltaDriveItemsRequest.make({ driveId: injected }, unchecked)),
            m365.downloadDriveItemContent(
              M365DownloadDriveItemContentRequest.make({ driveId: injected, itemId: ITEM_ID }, unchecked)
            ),
            m365.downloadDriveItemContent(
              M365DownloadDriveItemContentRequest.make({ driveId: DRIVE_ID, itemId: injected }, unchecked)
            ),
            m365.getListItem(
              M365GetListItemRequest.make({ itemId: injected, listId: "list-id", siteId: SITE_ID }, unchecked)
            ),
            m365.getListItem(
              M365GetListItemRequest.make({ itemId: "7", listId: injected, siteId: SITE_ID }, unchecked)
            ),
            m365.getListItem(
              M365GetListItemRequest.make({ itemId: "7", listId: "list-id", siteId: injected }, unchecked)
            ),
            m365.listDriveItemVersions(
              M365ListDriveItemVersionsRequest.make({ driveId: injected, itemId: ITEM_ID }, unchecked)
            ),
            m365.listDriveItemVersions(
              M365ListDriveItemVersionsRequest.make({ driveId: DRIVE_ID, itemId: injected }, unchecked)
            ),
            m365.listMessages(M365ListMessagesRequest.make({ userId: O.some(injected) }, unchecked)),
            m365.getMessage(M365GetMessageRequest.make({ messageId: injected }, unchecked)),
            m365.getMessage(
              M365GetMessageRequest.make({ messageId: "message-id", userId: O.some(injected) }, unchecked)
            ),
            m365.listEvents(M365ListEventsRequest.make({ userId: O.some(injected) }, unchecked)),
            m365.getEvent(M365GetEventRequest.make({ eventId: injected }, unchecked)),
            m365.getEvent(M365GetEventRequest.make({ eventId: "event-id", userId: O.some(injected) }, unchecked))
          ]
        )

        const reasons = yield* Effect.forEach(requests, reasonOf, { concurrency: 1 })
        const captures = yield* testHttp.captures

        deepStrictEqual(reasons, A.replicate(O.some("RequestEncoding"), A.length(requests)))
        strictEqual(A.length(captures), 0)
      })
    )

    it.effect(
      "downloads file content from the preauthenticated URL without forwarding Authorization",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        yield* testHttp.respondWith(({ url }) =>
          Effect.succeed(
            url === METADATA_URL
              ? json({
                  "@microsoft.graph.downloadUrl": DOWNLOAD_URL,
                  file: { mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
                  id: ITEM_ID,
                  name: "memo.docx",
                  size: 3
                })
              : url === DOWNLOAD_URL
                ? bytesReply(new Uint8Array([1, 2, 3]))
                : reply({ body: { error: "missing fixture", url }, status: 404, headers: {} })
          )
        )
        const m365 = yield* M365
        const result = yield* m365.downloadDriveItemContent(
          M365DownloadDriveItemContentRequest.make({ driveId: DRIVE_ID, itemId: ITEM_ID })
        )
        const captures = yield* testHttp.captures
        const bytes = M365DriveItemDownload.guards.M365DownloadedContent(result)
          ? O.some(A.fromIterable(result.bytes))
          : O.none()

        assertSome(bytes, [1, 2, 3])
        deepStrictEqual(
          A.map(captures, (captured) => captured.url),
          [METADATA_URL, DOWNLOAD_URL]
        )
        assertSome(A.get(captures, 0).pipe(O.flatMap(headerOf("authorization"))), `Bearer ${TOKEN}`)
        assertNone(A.get(captures, 1).pipe(O.flatMap(headerOf("authorization"))))
      })
    )

    it.effect(
      "skips protected/encrypted items by extension without fetching content",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        yield* testHttp.respondWith(({ url }) =>
          Effect.succeed(
            url === METADATA_URL
              ? json({
                  "@microsoft.graph.downloadUrl": DOWNLOAD_URL,
                  file: { mimeType: "application/octet-stream" },
                  id: ITEM_ID,
                  name: "sealed.pfile",
                  size: 512
                })
              : reply({ body: { error: "unexpected content fetch", url }, status: 500, headers: {} })
          )
        )
        const m365 = yield* M365
        const result = yield* m365.downloadDriveItemContent(
          M365DownloadDriveItemContentRequest.make({ driveId: DRIVE_ID, itemId: ITEM_ID })
        )
        const captures = yield* testHttp.captures

        assertTrue(M365DriveItemDownload.guards.M365SkippedEncryptedItem(result))
        strictEqual(A.length(captures), 1)
      })
    )

    it.effect(
      "maps Retry-After throttles to typed driver errors",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        yield* testHttp.respondWith(() =>
          Effect.succeed(
            reply({ body: { error: { code: "TooManyRequests" } }, status: 429, headers: { "retry-after": "12" } })
          )
        )
        const m365 = yield* M365
        const failure = yield* failureOf(m365.listDrives(M365ListDrivesRequest.make({})))

        assertSome(
          O.map(failure, (error) => error.reason),
          "Throttled"
        )
        assertSome(
          O.flatMap(failure, (error) => error.retryAfterSeconds),
          12
        )
        assertSome(
          O.flatMap(failure, (error) => error.status),
          429
        )
      })
    )
  })

  layer(
    authFailureLayer,
    options
  )((it) => {
    it.effect(
      "preserves auth failures before HTTP execution",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const m365 = yield* M365
        const testHttp = yield* GraphHttp
        const reason = yield* reasonOf(m365.listDrives(M365ListDrivesRequest.make({ siteId: O.some(SITE_ID) })))
        const captures = yield* testHttp.captures

        assertSome(reason, "Auth")
        strictEqual(A.length(captures), 0)
      })
    )
  })

  layer(
    delegatedLayer({ maxRetries: 1 }),
    options
  )((it) => {
    it.effect(
      "retries throttled requests after Retry-After within the configured budget",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        yield* testHttp.respondWith(({ index }) =>
          Effect.succeed(
            index === 0
              ? reply({ body: { error: { code: "TooManyRequests" } }, status: 429, headers: { "retry-after": "0" } })
              : json({ value: [{ id: DRIVE_ID, name: "Documents" }] })
          )
        )
        const m365 = yield* M365
        const drives = yield* m365.listDrives(M365ListDrivesRequest.make({}))
        const captures = yield* testHttp.captures

        assertSome(A.head(drives.value).pipe(O.map((drive) => drive.id)), DRIVE_ID)
        strictEqual(A.length(captures), 2)
      })
    )

    it.effect(
      "retries throttled requests with a default delay when Retry-After is absent",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        yield* testHttp.respondWith(({ index }) =>
          Effect.succeed(
            index === 0
              ? reply({ body: { error: { code: "TooManyRequests" } }, status: 429, headers: {} })
              : json({ value: [{ id: DRIVE_ID, name: "Documents" }] })
          )
        )
        const m365 = yield* M365
        const fiber = yield* m365.listDrives(M365ListDrivesRequest.make({})).pipe(Effect.forkChild)
        yield* TestClock.adjust(Duration.seconds(1))
        const drives = yield* Fiber.join(fiber)
        const captures = yield* testHttp.captures

        assertSome(A.head(drives.value).pipe(O.map((drive) => drive.id)), DRIVE_ID)
        strictEqual(A.length(captures), 2)
      })
    )
  })
})
