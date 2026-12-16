/**
 * The app-only lane's outbound mail verbs against an HTTP double: a draft with Graph recipient wrappers, a draft read
 * back with every recipient list, an attachment sent whole up to the single-request limit and above it in ranged chunks
 * that carry no bearer token and leave the upload session's token out of every span, a throttled chunk replayed, a
 * send never replayed after a transport failure or a 503 but replayed after a 429, and every mail verb refused without
 * a mailbox before any request. No test calls Graph.
 *
 * @packageDocumentation
 */

import { describe, it, layer } from "@effect/vitest"
import { assertNone, assertSome, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"
import * as Tracer from "effect/Tracer"
import * as Base64 from "effect/encoding/Base64"

import {
  M365,
  M365AddMessageAttachmentRequest,
  M365CreateDraftMessageRequest,
  M365DeleteDraftMessageRequest,
  M365GetMessageRequest,
  M365MailAddress,
  M365MailBody,
  M365MailDraft,
  M365SendDraftMessageRequest,
  M365_ATTACHMENT_MAX_BYTES,
  M365_ATTACHMENT_SINGLE_REQUEST_MAX_BYTES,
  M365_ATTACHMENT_UPLOAD_CHUNK_BYTES
} from "@beep/m365/M365"
import type { M365Error, M365ErrorReason } from "@beep/m365/M365Error"

import { assertRoundTrip } from "./support/codec.ts"
import { fcRuns } from "./support/fcRuns.ts"
import {
  GRAPH_BASE_URL,
  GraphHttp,
  TOKEN,
  appOnlyLayer,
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
const MESSAGE_URL = `${MAILBOX_URL}/messages/message-id`
const UPLOAD_SESSION_TOKEN = "fixture-session-token"
const UPLOAD_URL = `https://outlook.example.test/api/v2.0/Users('mailbox-id')/Messages('message-id')/AttachmentSessions('session-id')?authtoken=${UPLOAD_SESSION_TOKEN}`

/** A tracer that keeps every span it starts, and the spans it kept. */
const makeRecordingTracer = (): {
  readonly spans: ReadonlyArray<Tracer.NativeSpan>
  readonly tracer: Tracer.Tracer
} => {
  const spans: Array<Tracer.NativeSpan> = []
  const tracer = Tracer.make({
    span: (options) => {
      const span = new Tracer.NativeSpan(options)
      spans.push(span)
      return span
    }
  })
  return { spans, tracer }
}

/** Every span's name, and every attribute key and text value. */
const spanTexts = (spans: ReadonlyArray<Tracer.NativeSpan>): ReadonlyArray<string> =>
  A.flatMap(spans, (span) => [
    span.name,
    ...A.flatMap(A.fromIterable(span.attributes), ([key, value]) => (P.isString(value) ? [key, value] : [key]))
  ])

/** A synthetic payload of the given size. */
const syntheticBytes = (size: number): Uint8Array<ArrayBuffer> =>
  Uint8Array.from({ length: size }, (_, index) => index % 251)

const mailDraft = M365MailDraft.make({
  body: M365MailBody.make({ content: "Synthetic body for a fixture.", contentType: "text" }),
  ccRecipients: ["copy@example.test"],
  subject: "Fixture subject",
  toRecipients: ["first@example.test", "second@example.test"]
})

const draftResponse = {
  bccRecipients: [],
  ccRecipients: [{ emailAddress: { address: "copy@example.test" } }],
  hasAttachments: false,
  id: "message-id",
  internetMessageId: "<fixture@example.test>",
  isDraft: true,
  parentFolderId: "drafts-id",
  subject: "Fixture subject",
  toRecipients: [
    { emailAddress: { address: "first@example.test" } },
    { emailAddress: { address: "second@example.test" } }
  ],
  webLink: "https://outlook.example.test/owa/?ItemID=message-id"
}

/** An attachment of the given content for the mailbox's draft. */
const attachmentRequest = (content: Uint8Array): M365AddMessageAttachmentRequest =>
  M365AddMessageAttachmentRequest.make({
    content,
    contentType: "application/pdf",
    messageId: "message-id",
    name: "fixture.pdf",
    userId: O.some(MAILBOX)
  })

const sendRequest = M365SendDraftMessageRequest.make({ messageId: "message-id", userId: O.some(MAILBOX) })

const options = { buildPerTest: true, timeout: "10 seconds" } as const

describe("@beep/m365 mail outbound verbs", () => {
  it("accepts only addresses with one @ and no whitespace", () => {
    deepStrictEqual(A.map(["a@example.test", "first.last+tag@sub.example.test"], M365MailAddress.is), [true, true])
    deepStrictEqual(
      A.map(["", "example.test", "@example.test", "a@", "a@b@example.test", "a b@example.test"], M365MailAddress.is),
      [false, false, false, false, false, false]
    )
  })

  it.prop(
    "round-trips a mail draft through its encoded shape",
    [Arbitrary.schema(M365MailDraft)],
    ([draft]) => {
      assertRoundTrip({ schema: M365MailDraft, value: draft })
    },
    { arbitrary: fcRuns(25) }
  )

  layer(
    appOnlyLayer({ maxRetries: 0 }),
    options
  )((it) => {
    it.effect(
      "creates a draft with Graph recipient wrappers and decodes the stored draft",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        yield* testHttp.respondWith(() => Effect.succeed(reply({ body: draftResponse, status: 201, headers: {} })))

        const message = yield* m365.createDraftMessage(
          M365CreateDraftMessageRequest.make({ draft: mailDraft, userId: O.some(MAILBOX) })
        )
        const captures = yield* testHttp.captures
        const captured = A.head(captures)

        deepStrictEqual(routes(captures), [`POST ${MAILBOX_URL}/messages`])
        assertSome(O.flatMap(captured, headerOf("authorization")), `Bearer ${TOKEN}`)
        assertSome(O.flatMap(captured, headerOf("content-type")), "application/json")
        assertSome(
          O.flatMap(captured, (request) => request.json),
          {
            bccRecipients: [],
            body: { content: "Synthetic body for a fixture.", contentType: "text" },
            ccRecipients: [{ emailAddress: { address: "copy@example.test" } }],
            subject: "Fixture subject",
            toRecipients: [
              { emailAddress: { address: "first@example.test" } },
              { emailAddress: { address: "second@example.test" } }
            ]
          }
        )
        strictEqual(message.id, "message-id")
        assertSome(message.isDraft, true)
        assertSome(message.parentFolderId, "drafts-id")
      })
    )

    it.effect(
      "reads a draft back with every recipient list through getMessage",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        yield* testHttp.respondWith(() =>
          Effect.succeed(
            json({ ...draftResponse, bccRecipients: [{ emailAddress: { address: "hidden@example.test" } }] })
          )
        )

        const message = yield* m365.getMessage(
          M365GetMessageRequest.make({ messageId: "message-id", userId: O.some(MAILBOX) })
        )
        const addresses = O.map(
          message.bccRecipients,
          A.map((recipient) =>
            pipe(
              recipient.emailAddress,
              O.flatMap((emailAddress) => emailAddress.address)
            )
          )
        )
        const captures = yield* testHttp.captures

        deepStrictEqual(routes(captures), [`GET ${MESSAGE_URL}`])
        assertSome(addresses, [O.some("hidden@example.test")])
        assertSome(O.map(message.toRecipients, A.length), 2)
        assertSome(O.map(message.ccRecipients, A.length), 1)
        assertSome(message.subject, "Fixture subject")
        assertSome(message.hasAttachments, false)
        assertSome(message.internetMessageId, "<fixture@example.test>")
        assertSome(message.webLink, "https://outlook.example.test/owa/?ItemID=message-id")
      })
    )

    it.effect(
      "attaches small content in one request as base64",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        const content = syntheticBytes(1024)
        yield* testHttp.respondWith(() =>
          Effect.succeed(
            reply({
              body: {
                "@odata.type": "#microsoft.graph.fileAttachment",
                contentType: "application/pdf",
                id: "attachment-id",
                name: "fixture.pdf",
                size: 1024
              },
              status: 201,
              headers: {}
            })
          )
        )

        const attachment = yield* m365.addMessageAttachment(attachmentRequest(content))
        const captures = yield* testHttp.captures
        const captured = A.head(captures)

        deepStrictEqual(routes(captures), [`POST ${MESSAGE_URL}/attachments`])
        assertSome(O.flatMap(captured, headerOf("authorization")), `Bearer ${TOKEN}`)
        assertSome(
          O.flatMap(captured, (request) => request.json),
          {
            "@odata.type": "#microsoft.graph.fileAttachment",
            contentBytes: Base64.encode(content),
            contentType: "application/pdf",
            name: "fixture.pdf"
          }
        )
        strictEqual(attachment.id, "attachment-id")
        assertSome(attachment.size, 1024)
      })
    )

    it.effect(
      "keeps content of exactly the single-request limit out of an upload session",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        yield* testHttp.respondWith(() =>
          Effect.succeed(reply({ body: { id: "attachment-id" }, status: 201, headers: {} }))
        )

        yield* m365.addMessageAttachment(attachmentRequest(new Uint8Array(M365_ATTACHMENT_SINGLE_REQUEST_MAX_BYTES)))
        const captures = yield* testHttp.captures

        deepStrictEqual(routes(captures), [`POST ${MESSAGE_URL}/attachments`])
      })
    )

    it.effect(
      "uploads large content in ranged chunks that carry no bearer token",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        const chunk = M365_ATTACHMENT_UPLOAD_CHUNK_BYTES
        const total = 2 * chunk + 1000
        const content = syntheticBytes(total)
        yield* testHttp.respondWith(({ index }) =>
          Effect.succeed(
            index === 0
              ? reply({ body: { nextExpectedRanges: ["0-"], uploadUrl: UPLOAD_URL }, status: 201, headers: {} })
              : index < 3
                ? json({ nextExpectedRanges: [`${index * chunk}-`] })
                : empty({
                    status: 201,
                    headers: {
                      location:
                        "https://outlook.example.test/api/v2.0/Users('mailbox-id')/Messages('message-id')/Attachments('AAMkAGfixture%3D')"
                    }
                  })
          )
        )
        const { spans, tracer } = makeRecordingTracer()

        const attachment = yield* m365.addMessageAttachment(attachmentRequest(content)).pipe(Effect.withTracer(tracer))
        const captures = yield* testHttp.captures
        const session = A.head(captures)
        const puts = A.drop(captures, 1)
        const texts = spanTexts(spans)
        const driverSpan = A.findFirst(spans, (span) => span.name === "M365.addMessageAttachment")
        const uploadUrl = new URL(UPLOAD_URL).toString()

        // The upload URL's session token must not reach any span as a name, a key or a value.
        deepStrictEqual(
          A.filter(texts, (text) => Str.includes(UPLOAD_SESSION_TOKEN)(text) || Str.includes("authtoken")(text)),
          []
        )
        // The verb keeps its own span.
        assertSome(
          O.map(driverSpan, (span) => span.name),
          "M365.addMessageAttachment"
        )
        // The bearer-token session request still has its HTTP client span.
        strictEqual(A.length(A.filter(texts, (text) => text === `${MESSAGE_URL}/attachments/createUploadSession`)), 1)
        deepStrictEqual(routes(captures), [
          `POST ${MESSAGE_URL}/attachments/createUploadSession`,
          `PUT ${uploadUrl}`,
          `PUT ${uploadUrl}`,
          `PUT ${uploadUrl}`
        ])
        assertSome(O.flatMap(session, headerOf("authorization")), `Bearer ${TOKEN}`)
        assertSome(
          O.flatMap(session, (request) => request.json),
          {
            AttachmentItem: { attachmentType: "file", contentType: "application/pdf", name: "fixture.pdf", size: total }
          }
        )
        deepStrictEqual(A.map(puts, headerOf("content-range")), [
          O.some(`bytes 0-${chunk - 1}/${total}`),
          O.some(`bytes ${chunk}-${2 * chunk - 1}/${total}`),
          O.some(`bytes ${2 * chunk}-${total - 1}/${total}`)
        ])
        deepStrictEqual(A.map(puts, headerOf("content-length")), [
          O.some(`${chunk}`),
          O.some(`${chunk}`),
          O.some("1000")
        ])
        deepStrictEqual(A.map(puts, headerOf("content-type")), A.replicate(O.some("application/octet-stream"), 3))
        deepStrictEqual(A.map(puts, headerOf("authorization")), A.replicate(O.none(), 3))
        deepStrictEqual(
          A.map(puts, (request) => request.bytes),
          [
            O.some(content.subarray(0, chunk)),
            O.some(content.subarray(chunk, 2 * chunk)),
            O.some(content.subarray(2 * chunk, total))
          ]
        )
        strictEqual(attachment.id, "AAMkAGfixture=")
        assertSome(attachment.name, "fixture.pdf")
        assertSome(attachment.contentType, "application/pdf")
        assertSome(attachment.size, total)
      })
    )

    it.effect(
      "fails an upload whose final chunk names no attachment and refuses a plain-http session URL",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        const content = new Uint8Array(M365_ATTACHMENT_SINGLE_REQUEST_MAX_BYTES + 1)
        yield* testHttp.respondWith(({ index }) =>
          Effect.succeed(
            index === 0
              ? reply({ body: { uploadUrl: UPLOAD_URL }, status: 201, headers: {} })
              : empty({ status: 201, headers: {} })
          )
        )
        const missingLocation = yield* failureOf(m365.addMessageAttachment(attachmentRequest(content)))
        yield* testHttp.respondWith(() =>
          Effect.succeed(
            reply({
              body: { uploadUrl: "http://outlook.example.test/upload?authtoken=fixture" },
              status: 201,
              headers: {}
            })
          )
        )
        const insecureSession = yield* reasonOf(m365.addMessageAttachment(attachmentRequest(content)))
        const captures = yield* testHttp.captures

        assertSome(
          O.map(missingLocation, (error) => error.reason),
          "ResponseDecoding"
        )
        assertSome(
          O.flatMap(missingLocation, (error) => error.url),
          `${MESSAGE_URL}/attachments/createUploadSession`
        )
        assertSome(insecureSession, "ResponseDecoding")
        strictEqual(A.length(captures), 3)
      })
    )

    it.effect(
      "rejects empty and oversize content before any HTTP call",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365

        const emptyContent = yield* reasonOf(m365.addMessageAttachment(attachmentRequest(new Uint8Array(0))))
        const oversize = yield* reasonOf(
          m365.addMessageAttachment(attachmentRequest(new Uint8Array(M365_ATTACHMENT_MAX_BYTES + 1)))
        )
        const captures = yield* testHttp.captures

        assertSome(emptyContent, "RequestEncoding")
        assertSome(oversize, "RequestEncoding")
        strictEqual(A.length(captures), 0)
      })
    )

    it.effect(
      "sends a draft with an empty signed POST and deletes a draft by id",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        yield* testHttp.respondWith(({ request }) =>
          Effect.succeed(empty({ status: request.method === "POST" ? 202 : 204, headers: {} }))
        )

        yield* m365.sendDraftMessage(sendRequest)
        yield* m365.deleteDraftMessage(
          M365DeleteDraftMessageRequest.make({ messageId: "message-id", userId: O.some(MAILBOX) })
        )
        const captures = yield* testHttp.captures

        deepStrictEqual(routes(captures), [`POST ${MESSAGE_URL}/send`, `DELETE ${MESSAGE_URL}`])
        deepStrictEqual(A.map(captures, headerOf("authorization")), A.replicate(O.some(`Bearer ${TOKEN}`), 2))
        assertNone(A.get(captures, 0).pipe(O.flatMap((request) => request.bytes)))
        assertNone(A.get(captures, 1).pipe(O.flatMap((request) => request.bytes)))
      })
    )

    it.effect(
      "refuses every mail verb without a mailbox before any HTTP call",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        const withoutMailbox = (content: Uint8Array): M365AddMessageAttachmentRequest =>
          M365AddMessageAttachmentRequest.make({
            content,
            contentType: "application/pdf",
            messageId: "message-id",
            name: "fixture.pdf"
          })

        const reasons = yield* Effect.all(
          [
            reasonOf(m365.createDraftMessage(M365CreateDraftMessageRequest.make({ draft: mailDraft }))),
            reasonOf(m365.addMessageAttachment(withoutMailbox(syntheticBytes(8)))),
            reasonOf(
              m365.addMessageAttachment(withoutMailbox(new Uint8Array(M365_ATTACHMENT_SINGLE_REQUEST_MAX_BYTES + 1)))
            ),
            reasonOf(m365.sendDraftMessage(M365SendDraftMessageRequest.make({ messageId: "message-id" }))),
            reasonOf(m365.deleteDraftMessage(M365DeleteDraftMessageRequest.make({ messageId: "message-id" })))
          ],
          { concurrency: 1 }
        )
        const captures = yield* testHttp.captures

        deepStrictEqual<ReadonlyArray<O.Option<M365ErrorReason>>>(reasons, A.replicate(O.some("RequestEncoding"), 5))
        strictEqual(A.length(captures), 0)
      })
    )
  })

  layer(
    appOnlyLayer({ maxRetries: 2 }),
    options
  )((it) => {
    it.effect(
      "replays a throttled chunk with the same range and reads a path-style attachment id",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        const total = M365_ATTACHMENT_SINGLE_REQUEST_MAX_BYTES + 1
        yield* testHttp.respondWith(({ index }) =>
          Effect.succeed(
            index === 0
              ? reply({ body: { uploadUrl: UPLOAD_URL }, status: 201, headers: {} })
              : index === 1
                ? reply({ body: {}, status: 429, headers: { "retry-after": "0" } })
                : empty({ status: 201, headers: { location: `${MESSAGE_URL}/attachments/plain-attachment-id` } })
          )
        )

        const attachment = yield* m365.addMessageAttachment(attachmentRequest(new Uint8Array(total)))
        const captures = yield* testHttp.captures
        const puts = A.drop(captures, 1)

        deepStrictEqual(A.map(puts, headerOf("content-range")), [
          O.some(`bytes 0-${total - 1}/${total}`),
          O.some(`bytes 0-${total - 1}/${total}`)
        ])
        strictEqual(attachment.id, "plain-attachment-id")
      })
    )

    it.effect(
      "never replays a send after a transport failure",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        yield* testHttp.respondWith(transportFailure)

        const reason = yield* reasonOf(m365.sendDraftMessage(sendRequest))
        const captures = yield* testHttp.captures

        assertSome(reason, "AmbiguousWrite")
        strictEqual(A.length(captures), 1)
      })
    )

    it.effect(
      "never replays a send after a 503",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        yield* testHttp.respondWith(() =>
          Effect.succeed(reply({ body: {}, status: 503, headers: { "retry-after": "0" } }))
        )

        const reason = yield* reasonOf(m365.sendDraftMessage(sendRequest))
        const captures = yield* testHttp.captures

        assertSome(reason, "AmbiguousWrite")
        strictEqual(A.length(captures), 1)
      })
    )

    it.effect(
      "replays a send after an explicit 429 refusal",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, GraphHttp | M365> {
        const testHttp = yield* GraphHttp
        const m365 = yield* M365
        yield* testHttp.respondWith(({ index }) =>
          Effect.succeed(
            index === 0
              ? reply({ body: {}, status: 429, headers: { "retry-after": "0" } })
              : empty({ status: 202, headers: {} })
          )
        )

        yield* m365.sendDraftMessage(sendRequest)
        const captures = yield* testHttp.captures

        deepStrictEqual(routes(captures), [`POST ${MESSAGE_URL}/send`, `POST ${MESSAGE_URL}/send`])
      })
    )
  })
})
