/**
 * What the person reads when something fails. The rule that would hurt if wrong: no status code, URL, stack or
 * provider text ever reaches the screen, and a request refused for several fields names every one of them at once.
 *
 * @packageDocumentation
 */

import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"
import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Struct from "effect/Struct"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as HttpServer from "effect/http/HttpServer"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as RpcClientError from "effect/rpc/RpcClientError"
import * as Socket from "effect/socket/Socket"

import type { CommandIdReused } from "@alchemy.run/domain/Command"
import { ConsistencyTimeout } from "@alchemy.run/domain/View"
import { onTestFinished, vi } from "vitest"

import * as English from "@beep/locale/English"
import * as Formatters from "@beep/locale/Formatters"
import { Issue, LocatedIssue } from "@beep/locale/Issue"
import { readerTags } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"
import { RequestRejected } from "@beep/locale/RequestValidation"
import { wordsFor } from "@beep/locale/Words"

import { ChunkNotLoaded, loadChunk } from "@inventory/client/Chunk.browser"
import { FileMoved, fileBytes } from "@inventory/client/File.browser"
import { modelHttpClient } from "@inventory/client/Http.browser"
import {
  failureOf,
  formIssuesOfRequest,
  isTransient,
  isUnreadable,
  newerVersion,
  sayCause,
  sayError
} from "@inventory/client/SayError.rules"
import { installRejectionSentences, installTroubleSentences } from "@inventory/client/SayError.runtime"
import { reloadAction, toastCause, toastError } from "@inventory/client/Toast.browser"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { TraceId, referenceHeader } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { BelowZero, CounterIds, CountingApi, CountingHost, TooHigh, judging, signing } from "./Counting.fixture"

// The catalog's model failure, as this package meets it: an error of another package, read by its tag alone. A stand-in
// with its own constructor, since this package holds no contract.
class AiUnavailable extends S.TaggedError<AiUnavailable, { readonly brand: unique symbol }>()("AiUnavailable", {
  kind: S.String,
  reason: S.String
}) {}

it.effect(
  "names the place in the file's piece, the row, the failed check and any additional validation issues",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const original = RequestRejected.make({
      errors: [
        LocatedIssue.make({
          path: ["payload", "rows", 6, "rowNumber"],
          issue: Issue.cases.Check.make({ id: "effect/schema/isBetween", payload: { minimum: 1, maximum: 9999999 } })
        }),
        LocatedIssue.make({
          path: ["payload", "rows", 7, "cells"],
          issue: Issue.cases.MissingKey.make({})
        }),
        LocatedIssue.make({
          path: ["payload", "row-9"],
          issue: Issue.cases.Check.make({ id: "inventory/import/onlyThePress", payload: {} })
        })
      ],
      more: true
    })
    const encoded = yield* RequestRejected.encodeEffect(original)
    const rejected = yield* RequestRejected.decodeEffect(encoded)
    const problems = [
      "Row number at entry 7 must be between 1 and 9999999.",
      "Cells at entry 8 is required.",
      "This value on row 9 was not accepted. Check it and try again.",
      "There are more validation issues. Fix these first and try again."
    ]
    const said = sayError(rejected, { fields: {} })
    expect(said.sentence).toBe(A.join(problems, " "))
    expect(said.problems).toEqual(problems)
    expect(O.map(formIssuesOfRequest(rejected), (issues) => A.map(issues, (issue) => issue.message))).toEqual(
      O.some(problems)
    )
    expect(O.map(formIssuesOfRequest(rejected), (issues) => A.map(issues, (issue) => issue.path))).toEqual(
      O.some([["rows", 6, "rowNumber"], ["rows", 7, "cells"], ["row-9"], []])
    )
  })
)

const request = HttpClientRequest.get("http://localhost:5173/api/v1/activity")
const answered = (status: number) =>
  new HttpClientError.HttpClientError({
    reason: new HttpClientError.DecodeError({
      request,
      response: HttpClientResponse.fromWeb(request, new Response('upstream says {"code":42}', { status }))
    })
  })

const failures: ReadonlyArray<readonly [string, unknown]> = [
  [
    "the network",
    new HttpClientError.HttpClientError({
      reason: new HttpClientError.TransportError({ request, cause: new TypeError("Failed to fetch") })
    })
  ],
  ["a server error", answered(500)],
  ["a proxy's bad gateway", answered(502)],
  ["too many requests", answered(429)],
  ["an answer that did not decode", answered(418)],
  ["a refused request", HttpApiError.BadRequestProblem.make({ detail: "Request validation failed" })],
  ["a server problem document", HttpApiError.InternalServerErrorProblem.make({})],
  ["a busy model", AiUnavailable.make({ kind: "busy", reason: "OpenRouter 429: rate limit for anthropic/x" })],
  ["a crash", new Error("TypeError: Cannot read properties of undefined (reading 'rows') at ReviewGrid.tsx:12")],
  ["nothing at all", undefined]
]

describe("saying a failure", () => {
  it("never shows a status code, a URL, a stack or provider text", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined)
    for (const [what, error] of failures) {
      const said = sayError(error, { fields: {} })
      const words = A.join([said.title, said.sentence, ...said.problems], " ")
      expect(words, what).not.toMatch(/\b(4\d\d|5\d\d)\b|https?:|\/api|Error|\{|\bat \w+\.tsx?/)
      expect(said.sentence.length, what).toBeGreaterThan(10)
    }
  })

  it("names every refused field at once, in the screen's words", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined)
    const issues = [
      { path: ["payload", "action"], message: "Expected a value with a length of at most 200, got 201" },
      { path: ["other", "action"], message: "Duplicate field" },
      { path: ["alsoAction"], message: "Another field with the same label" },
      { path: ["payload", "detail"], message: "Expected a string, got null" },
      { path: ["payload", "unitCost"], message: "Expected a finite number, got NaN" },
      { path: [0], message: "Not accepted" }
    ]
    const error = HttpApiError.BadRequestProblem.make({ detail: "Request validation failed", errors: issues })
    const changed = Object.assign(error, { errors: [...issues, { message: "No usable path" }] })
    assertTrue(S.is(HttpApiError.BadRequestProblem)(changed))
    const said = sayError(changed, { fields: { action: "Action", alsoAction: "Action", detail: "Detail", "": "Line" } })
    expect(said.sentence).toBe("4 things need a look before it can be saved.")
    expect(said.problems).toEqual([
      "Action was not accepted. Check it and try again.",
      "Detail was not accepted. Check it and try again.",
      "Unit cost was not accepted. Check it and try again.",
      "Line was not accepted. Check it and try again."
    ])
  })

  it("says one problem directly and uses the fallback for empty or omitted errors", () => {
    const fields = {}
    const single = sayError(HttpApiError.BadRequestProblem.make({ errors: [{ path: [0], message: "Refused" }] }), {
      fields
    })
    expect([single.sentence, single.problems]).toEqual(["A value was not accepted. Check it and try again.", []])
    for (const error of [
      HttpApiError.BadRequestProblem.make({ errors: [] }),
      HttpApiError.BadRequestProblem.make({})
    ]) {
      const words = sayError(error, { fields })
      expect([words.sentence, words.problems]).toEqual([
        "Something in it was not accepted. Reload the page and try again.",
        []
      ])
    }
  })

  it("gives the screen's refusal first and falls through to the same request's problems when it declines", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined)
    const error = HttpApiError.BadRequestProblem.make({ errors: [{ path: ["payload", "action"], message: "Refused" }] })
    const fields = { action: "Action" }
    const words = { title: "This action is unavailable", sentence: "Choose another action." }
    const refusal = vi.fn(() => O.some(words))

    expect(sayError(error, { fields, refusal })).toEqual({ ...words, problems: [], reference: O.none() })
    expect(refusal).toHaveBeenCalledExactlyOnceWith(error)
    expect(sayError(error, { fields, refusal: O.none }).sentence).toBe(
      "Action was not accepted. Check it and try again."
    )
  })

  it("says who is not signed in by its cause: another member in this browser reads as such, no session as before", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined)
    expect(
      sayError(NotSignedIn.make({ detail: AccessReason.cases.AnotherMember.make({}), cause: "AnotherMember" }), {
        fields: {}
      })
    ).toEqual({
      title: "We could not tell who you are",
      sentence: "You are signed in as someone else in this browser. Reload to carry on as them.",
      problems: [],
      reference: O.none()
    })
    expect(sayError(NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }), { fields: {} }).sentence).toBe(
      "Reload the page. If it happens again, sign in again."
    )
  })

  it("says the records not reached by the step that failed: nothing loaded for a read, nothing saved for a write", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined)
    expect(sayError(StorageUnavailable.make({ during: "Read" }), { fields: {} })).toEqual({
      title: "The records could not be reached",
      sentence: "Nothing could be loaded just now. Try again in a moment.",
      problems: [],
      reference: O.none()
    })
    expect(sayError(StorageUnavailable.make({ during: "Write" }), { fields: {} })).toEqual({
      title: "The records could not be reached",
      sentence: "Nothing was saved. Try again in a moment.",
      problems: [],
      reference: O.none()
    })
  })

  it("says the model's trouble in one of five sentences, never the provider's", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined)
    // The app installs the contract's `modelSentences`; any five sentences show the rule.
    const modelSentences = {
      noKey: "No key is set.",
      refused: "Refused.",
      busy: "Busy.",
      badAnswer: "Not usable.",
      down: "Down."
    } as const
    installTroubleSentences(modelSentences)
    onTestFinished(() => installTroubleSentences({}))
    A.forEach(R.toEntries(modelSentences), ([kind, sentence]) => {
      expect(sayError(AiUnavailable.make({ kind, reason: "provider said 503 {}" }), { fields: {} }).sentence).toBe(
        sentence
      )
    })
  })
  it.each([
    [{ down: "Down." }, "Down."],
    [{ busy: "Busy." }, "The model is not answering right now. Try again later."]
  ] as const)("uses the fallback for an unknown model failure kind with %j", (sentences, expected) => {
    vi.spyOn(console, "log").mockImplementation(() => undefined)
    installTroubleSentences(sentences)
    onTestFinished(() => installTroubleSentences({}))
    const error = AiUnavailable.make({ kind: "future_kind", reason: "Provider returned 503 at its private address" })
    expect(sayError(error, { fields: {} }).sentence).toBe(expected)
  })
})

describe("saying a cause", () => {
  const ourSide = "It may not have gone through. Reload the page to see what is stored before trying again."

  it("says nothing for an interrupt: the person cancelled or left", () => {
    expect(failureOf(Cause.interrupt())).toEqual(O.none())
    expect(sayCause(Cause.interrupt(), { fields: {} })).toEqual(O.none())
  })

  it("says a typed failure in its own words, and keeps it itself", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined)
    const busy = DraftBusy.make({ reason: "Try again in a moment." })
    expect(failureOf(Cause.fail(busy))).toEqual(O.some(busy))
    expect(O.map(sayCause(Cause.fail(busy), { fields: {} }), (said) => said.title)).toEqual(
      O.some("Nothing was written")
    )
  })

  it("says a defect as a server error is said, never 'try again', and never its own text", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined)
    const crash = new TypeError("Cannot read properties of undefined (reading 'rows') at ReviewGrid.tsx:12")
    const said = sayCause(Cause.die(crash), { fields: {} })
    expect(O.map(said, (said) => said.title)).toEqual(O.some("Something went wrong on our side"))
    expect(O.map(said, (said) => said.sentence)).toEqual(O.some(ourSide))
    expect(O.exists(failureOf(Cause.die(crash)), isTransient)).toBe(false)
  })

  it("keeps a defect that has words of its own: a sentence travelling as a defect is still said", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined)
    const sentence = { reason: "It was not sent. Switch back and try again." }
    expect(O.map(sayCause(Cause.die(sentence), { fields: {} }), (said) => said.sentence)).toEqual(
      O.some(sentence.reason)
    )
  })

  it("says the failure of a cause that holds a failure beside a defect", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined)
    const both = Cause.combine(Cause.die(new TypeError("boom")), Cause.fail(DraftBusy.make({ reason: "Try again." })))
    expect(O.map(sayCause(both, { fields: {} }), (said) => said.sentence)).toEqual(O.some("Try again."))
  })
})

// The catalog's busy draft, read by its tag alone, as the model's failure is.
class DraftBusy extends S.TaggedError<DraftBusy, { readonly brand: unique symbol }>()("DraftBusy", {
  reason: S.String
}) {}

describe("a request whose every try was overtaken", () => {
  // The server's three sentences: the import kept changing, the items did and the import did not, or both.
  const reasons = [
    "This import kept being changed (in another tab or by someone else) while your request was worked out, so nothing was written. Try again in a moment.",
    "Items this would change kept being changed elsewhere (by another import, on the Items page or by a take-back), or suggestions kept arriving for this import, while your request was worked out, so nothing was written. The import itself did not change. Try again in a moment.",
    "This import, or items it would change, kept being changed (in another tab, by someone else, by another import or on the Items page) while your request was worked out, so nothing was written. Try again in a moment."
  ]
  it("is said under a title true of each, with the server's reason: what kept changing, and to try again", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined)
    for (const reason of reasons) {
      const said = sayError(DraftBusy.make({ reason }), { fields: {} })
      expect(said).toEqual({ title: "Nothing was written", sentence: reason, problems: [], reference: O.none() })
      // The title names neither the import nor the items: one of the sentences says the import did not change.
      expect(said.title).not.toMatch(/import|item/i)
    }
  })
})

// A file's own problems, each as its package builds it (stand-ins with their own constructors: this package holds no
// contract). Each is said by its whole shape: a value that has the tag without the fields it is said from is not.
class FileProblem extends S.TaggedClass<FileProblem, { readonly brand: unique symbol }>()("FileProblem", {
  problem: S.String,
  todo: S.String
}) {}
class HalfFileProblem extends S.TaggedClass<HalfFileProblem, { readonly brand: unique symbol }>()("FileProblem", {
  problem: S.String
}) {}
class ReadFailed extends S.TaggedError<ReadFailed, { readonly brand: unique symbol }>()("ReadFailed", {
  message: S.String
}) {}
class FileNotKept extends S.TaggedError<FileNotKept, { readonly brand: unique symbol }>()("FileNotKept", {}) {}

describe("a file that was not read or kept", () => {
  it("says the file's problem and what to do, the reader's sentence, and that progress is not kept", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined)
    expect(
      sayError(FileProblem.make({ problem: "items.csv is empty.", todo: "Choose another file." }), { fields: {} })
    ).toEqual({
      title: "The file was not read",
      sentence: "items.csv is empty. Choose another file.",
      problems: [],
      reference: O.none()
    })
    expect(
      sayError(ReadFailed.make({ message: "The file could not be opened. Try again." }), { fields: {} }).sentence
    ).toBe("The file could not be opened. Try again.")
    expect(sayError(FileNotKept.make({}), { fields: {} }).title).toBe("This browser would not keep your progress")
    expect(sayError(HalfFileProblem.make({ problem: "items.csv is empty." }), { fields: {} }).title).toBe(
      "Something went wrong"
    )
  })

  it("asks again after the server's own problem document, never after a refused request", () => {
    expect(isTransient(HttpApiError.InternalServerErrorProblem.make({}))).toBe(true)
    expect(isTransient(HttpApiError.BadRequestProblem.make({ detail: "Request validation failed" }))).toBe(false)
  })
})

// What the toasts show: each one's title, description and button.
const toasted = vi.hoisted(() =>
  Array<{
    readonly title: string
    readonly description: unknown
    readonly action: { readonly onAction: () => void } | undefined
  }>()
)
vi.mock("@ui-sdk/react/toast", () => ({
  toast: Object.assign(() => "1", {
    error: (
      title: string,
      options?: { readonly description?: unknown; readonly action?: { readonly onAction: () => void } }
    ) => toasted.push({ title, description: options?.description, action: options?.action })
  })
}))

describe("a chunk of the page's code that did not load, and a file moved on disk", () => {
  const unloaded = ChunkNotLoaded.make({
    cause: new DOMException("Failed to fetch dynamically imported module", "NetworkError")
  })
  const moved = FileMoved.make({ cause: new DOMException("The requested file could not be read", "NotReadableError") })

  it("says a newer version is out, and to reload: the decided words, never 'Something went wrong'", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined)
    expect(sayError(unloaded, { fields: {} })).toEqual({
      title: "A newer version is out",
      sentence: "Reload to carry on.",
      problems: [],
      reference: O.none()
    })
    expect(newerVersion).toEqual(sayError(unloaded, { fields: {} }))
    // A chunk that did not load inside an orDie keeps its words: it is not a bug.
    expect(sayCause(Cause.die(unloaded), { fields: {} })).toEqual(O.some(newerVersion))
  })

  it("says the file was moved or changed, and to choose it again", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined)
    expect(sayError(moved, { fields: {} })).toEqual({
      title: "The file was not read",
      sentence: "The file was moved or changed, choose it again.",
      problems: [],
      reference: O.none()
    })
    expect(sayCause(Cause.fail(moved), { fields: {} })).toEqual(moved.pipe(sayError({ fields: {} }), O.some))
  })

  it("renders the reload toast and located request errors in the reader's Spanish", () => {
    const reader = wordsFor(
      Formatters.make(Reader.make(Struct.assign(English.formatters.reader, { tag: readerTags.spanish })))
    )
    toasted.length = 0
    unloaded.pipe(Cause.fail, toastCause({ reader, lead: O.none() }))
    expect(toasted).toMatchObject([
      {
        title: "Ya hay una versión nueva disponible",
        description: "Recargue la página para continuar.",
        action: { label: "Recargar" }
      }
    ])
    const error = RequestRejected.make({
      errors: [LocatedIssue.make({ path: ["payload", "row-7", "cost"], issue: Issue.cases.MissingKey.make({}) })],
      more: true
    })
    expect(sayError(error, { fields: { cost: "Costo" }, reader }).problems).toEqual([
      "Costo en la fila 7 es obligatorio.",
      "Hay más problemas de validación. Corríjalos primero e inténtelo de nuevo."
    ])
  })

  it("toasts a chunk that did not load with the Reload button, which reloads only when pressed", () => {
    const reload = vi.fn()
    vi.stubGlobal("window", { location: { reload } })
    onTestFinished(() => {
      vi.unstubAllGlobals()
    })
    vi.spyOn(console, "log").mockImplementation(() => undefined)
    toasted.length = 0
    toastError(unloaded, { lead: O.none() })
    unloaded.pipe(Cause.fail, toastCause({ lead: O.none() }))
    // A button the screen gives wins.
    const own = { label: "Open", onAction: () => undefined }
    toastError(unloaded, { lead: O.none(), action: own })
    // Any other failure gets none.
    toastError(moved, { lead: O.none() })
    expect(toasted).toEqual([
      { title: "A newer version is out", description: "Reload to carry on.", action: reloadAction },
      { title: "A newer version is out", description: "Reload to carry on.", action: reloadAction },
      { title: "A newer version is out", description: "Reload to carry on.", action: own },
      {
        title: "The file was not read",
        description: "The file was moved or changed, choose it again.",
        action: undefined
      }
    ])
    expect(reload).not.toHaveBeenCalled()
    toasted[0]?.action?.onAction()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it.effect(
    "loads a chunk as a typed failure, and reads a moved file as one, never as a defect",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ArrayBuffer | ChunkNotLoaded | FileMoved> {
      // What the platform hands back when it fails: a body whose stream fails, so reading it rejects.
      const failing = (reason: unknown) =>
        new Response(new ReadableStream({ start: (controller) => controller.error(reason) }))
      const missing = yield* Effect.flip(
        loadChunk(() =>
          failing(new DOMException("Failed to fetch dynamically imported module", "NetworkError")).arrayBuffer()
        )
      )
      expect(ChunkNotLoaded.is(missing)).toBe(true)
      const loaded = yield* loadChunk(() => import("@inventory/client/File.browser"))
      expect(loaded.fileBytes).toBe(fileBytes)
      const gone = Object.assign(new File(["SKU\n"], "items.csv"), {
        arrayBuffer: () =>
          failing(new DOMException("The requested file could not be read", "NotReadableError")).arrayBuffer()
      })
      const moved = yield* Effect.flip(fileBytes(gone))
      expect(FileMoved.is(moved)).toBe(true)
      const bytes = yield* fileBytes(new File(["SKU\n"], "items.csv"))
      expect(new TextDecoder().decode(bytes)).toBe("SKU\n")
    })
  )

  it.effect(
    "keeps the stack of what the browser rejected with when it is encoded: both ends are ours",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* ChunkNotLoaded.encodeEffect(unloaded)
      expect(encoded.cause).toHaveProperty("stack")
    })
  )
})

it("keeps nonblank reasons on arrays and callable failures without trimming their sentence", () => {
  const reason = "  Your change was refused.  "
  const array = Object.assign([], { reason })
  const callable = Object.assign(() => undefined, { reason })
  expect(sayError(array, { fields: {} }).sentence).toBe(reason)
  expect(sayError(callable, { fields: {} }).sentence).toBe(reason)
  expect(sayError({ reason: " \t\n" }, { fields: {} }).title).toBe("Something went wrong")
})

// A model's call (`@alchemy.run/domain`'s Api client, over Effect RPC) fails before its handler answers with the RPC
// client's error, whose reason says what failed. It is said, and asked again, as the same failure of an HTTP request
// is, in today's words: no new sentence.
const rpcOver = (reason: HttpClientError.HttpClientError) =>
  RpcClientError.RpcClientError.make({ reason: HttpClientError.HttpClientErrorSchema.fromHttpClientError(reason) })
const rpcUnreached = rpcOver(
  new HttpClientError.HttpClientError({
    reason: new HttpClientError.TransportError({ request, cause: new TypeError("Failed to fetch") })
  })
)
const rpcSocket = RpcClientError.RpcClientError.make({
  reason: Socket.SocketReadError.make({ cause: new Error("ECONNRESET") })
})
const rpcDefect = (message: string) =>
  RpcClientError.RpcClientError.make({ reason: RpcClientError.RpcClientDefect.make({ message, cause: undefined }) })
// The library's own words for a live read that could not reconnect (Api.ts, `protocolWebSocket`).
const lostLiveRead = rpcDefect("Live read CounterTotal.watch lost its connection")
const undecodable = rpcDefect("Error decoding HTTP response")
const noExpiry = O.none<never>()

/** What a sent `Bump` answers with when it is accepted. */
type BumpAnswer = Effect.Success<ReturnType<Effect.Success<typeof CountingApi.clientInProcess>["Bump"]>>

/** What a model's call fails with when its server answers every request with `status`. */
const servedAnswer = Effect.fn("servedAnswer")(function* (
  status: number
): Effect.fn.Return<
  CommandIdReused | ConsistencyTimeout | RpcClientError.RpcClientError,
  HttpServerError.ServeError | BumpAnswer,
  Scope.Scope
> {
  const server = yield* Layer.build(NodeHttpServer.layerTest)
  const answer = HttpServerResponse.text("error code: 1101", { status })
  yield* HttpServer.serveEffect()(answer.pipe(Effect.succeed)).pipe(Effect.provideContext(server))
  const url = yield* HttpServer.addressFormattedWith(Effect.succeed).pipe(Effect.provideContext(server))
  const client = yield* Layer.build(
    CountingApi.layerClientWebSocket(url).pipe(
      Layer.provide(Layer.merge(modelHttpClient, Socket.layerWebSocketConstructorGlobal))
    )
  )
  const api = yield* Effect.service(CountingApi.Client).pipe(Effect.provideContext(client))
  return yield* api.Bump({ counterId: CounterIds.press, by: 1 }).pipe(Effect.flip)
})

describe("a model's call that failed before its handler answered", () => {
  it("is asked again for its request's network, server error or too many requests, and for a socket's failure", () => {
    expect(isTransient(rpcUnreached)).toBe(true)
    expect(isTransient(rpcOver(answered(503)))).toBe(true)
    expect(isTransient(rpcOver(answered(429)))).toBe(true)
    expect(isTransient(rpcSocket)).toBe(true)
  })

  it("is not asked again for a refused request, a protocol defect or a live read that lost its connection", () => {
    expect(isTransient(rpcOver(answered(400)))).toBe(false)
    expect(isTransient(undecodable)).toBe(false)
    expect(isTransient(lostLiveRead)).toBe(false)
  })

  it("tells an answer whose body did not come from one the server refused or failed", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined)
    const bodyLost = (status: number) => {
      const response = HttpClientResponse.fromWeb(request, new Response("", { status }))
      return A.map(
        [
          new HttpClientError.DecodeError({ request, response, cause: new TypeError("network error") }),
          new HttpClientError.EmptyBodyError({ request, response })
        ],
        (reason) => rpcOver(new HttpClientError.HttpClientError({ reason }))
      )
    }
    const met = (failure: unknown) => [isUnreadable(failure), isTransient(failure)]
    expect(A.map(bodyLost(200), met)).toEqual([
      [true, false],
      [true, false]
    ])
    expect(A.map(bodyLost(503), met)).toEqual([
      [false, true],
      [false, true]
    ])
    expect(met(rpcOver(answered(400)))).toEqual([false, false])
    const said = (error: unknown) => sayError(error, { fields: {} })
    expect(A.map(bodyLost(200), said)).toEqual([said(undecodable), said(undecodable)])
  })

  it("says today's sentences: not reached, our side, could not be read", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined)
    const unreached = sayError(
      new HttpClientError.HttpClientError({
        reason: new HttpClientError.TransportError({ request, cause: new TypeError("Failed to fetch") })
      }),
      { fields: {} }
    )
    const ourSide = sayError(answered(500), { fields: {} })
    const unreadable = sayError(answered(418), { fields: {} })
    const said = (error: unknown) => sayError(error, { fields: {} })
    expect(said(rpcUnreached)).toEqual(unreached)
    expect(said(rpcSocket)).toEqual(unreached)
    expect(said(lostLiveRead)).toEqual(unreached)
    expect(said(rpcOver(answered(502)))).toEqual(ourSide)
    expect(said(undecodable)).toEqual(unreadable)
  })

  it("pairs each status boundary and connection failure with its words and retry decision", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined)
    const said = (error: unknown) => sayError(error, { fields: {} })
    const cases = [
      [rpcOver(answered(429)), "Too many requests at once", true],
      [rpcOver(answered(499)), "The server's answer could not be read", false],
      [rpcOver(answered(500)), "Something went wrong on our side", true]
    ] as const
    A.forEach(cases, ([error, title, retry]) => {
      expect([said(error).title, isTransient(error)]).toEqual([title, retry])
    })
    expect(said(rpcOver(answered(500)))).toEqual(said(answered(500)))
    expect(said(lostLiveRead)).toEqual(said(rpcUnreached))
    expect([isTransient(lostLiveRead), isTransient(rpcUnreached)]).toEqual([false, true])
  })

  // A 5xx does not say whether a command was stored before its answer was lost, so its words never promise that
  // nothing changed: they say to reload and look before pressing again.
  it("never says nothing was changed for a server error, of the app's request or a model's call", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined)
    for (const error of [answered(500), answered(503), rpcOver(answered(502))]) {
      const said = sayError(error, { fields: {} })
      expect(said.sentence).not.toMatch(/nothing was changed/i)
      expect(said.sentence).toBe(
        "It may not have gone through. Reload the page to see what is stored before trying again."
      )
    }
  })

  // The library sends a call's request with no check of its status, so without the kit's HTTP client a 503 reaches
  // the person as "Received empty HTTP response from RPC server": not asked again, and said as an unreadable answer.
  it.live(
    "over the kit's HTTP client, is asked again and said as today's for a 503, a 502 or a 429 served",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, HttpServerError.ServeError | BumpAnswer, Scope.Scope> {
      vi.spyOn(console, "log").mockImplementation(() => undefined)
      const ourSide = sayError(answered(500), { fields: {} })
      const tooMany = sayError(answered(429), { fields: {} })
      const seen = yield* Effect.forEach(
        [503, 502, 429],
        (status) =>
          Effect.map(servedAnswer(status), (failure) => {
            assertTrue(S.is(RpcClientError.RpcClientError)(failure))
            assertTrue(S.is(HttpClientError.HttpClientErrorSchema)(failure.reason))
            assertTrue(failure.reason.cause instanceof HttpClientError.StatusCodeError)
            return [
              failure.reason.cause.response.status,
              isTransient(failure),
              sayError(failure, { fields: {} })
            ] as const
          }),
        { concurrency: 1 }
      )
      expect(seen).toEqual([
        [503, true, ourSide],
        [502, true, ourSide],
        [429, true, tooMany]
      ])
    }, Effect.scoped)
  )

  it.live(
    "cancels a rejected RPC body and leaves successful model responses readable",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      BumpAnswer | HttpClientError.HttpClientError | S.SchemaError,
      Scope.Scope
    > {
      vi.spyOn(console, "log").mockImplementation(() => undefined)
      const reference = TraceId.make("7c6fb59b0e2d4a1f9c3b5d7e8f0a1b2c")
      const cancel = vi.fn()
      const rejected = new Response(new ReadableStream<Uint8Array>({ cancel }), {
        status: 503,
        headers: R.singleton(referenceHeader, reference)
      })
      const first = Uint8Array.of(1, 2)
      const second = Uint8Array.of(3, 4)
      const streamed = new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(first)
            controller.enqueue(second)
            controller.close()
          }
        })
      )
      const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(rejected).mockResolvedValueOnce(streamed)
      const url = "http://localhost:5173"
      const client = yield* Layer.build(
        CountingApi.layerClientWebSocket(url).pipe(
          Layer.provide(Layer.merge(modelHttpClient, Socket.layerWebSocketConstructorGlobal))
        )
      )
      const api = yield* Effect.service(CountingApi.Client).pipe(Effect.provideContext(client))
      const failure = yield* api
        .Bump({ counterId: CounterIds.press, by: 1 })
        .pipe(Effect.provideService(FetchHttpClient.Fetch, fetch), Effect.flip)
      assertTrue(S.is(RpcClientError.RpcClientError)(failure))
      assertTrue(S.is(HttpClientError.HttpClientErrorSchema)(failure.reason))
      assertTrue(failure.reason.cause instanceof HttpClientError.StatusCodeError)
      expect(failure.reason.cause.response.status).toBe(503)
      expect(isTransient(failure)).toBe(true)
      expect(sayError(failure, { fields: {} }).reference).toEqual(O.some(reference))
      expect(cancel).toHaveBeenCalledTimes(1)

      const refused = HttpApiError.BadRequestProblem.make({
        errors: [{ path: ["payload", "unitCost"], message: "Refused" }]
      })
      const encoded = yield* S.encodeEffect(HttpApiError.BadRequestProblem)(refused)
      const validation = Response.json(encoded, {
        status: 400,
        headers: { "content-type": "application/problem+json" }
      })
      const rejectedEdit = yield* api
        .Bump({ counterId: CounterIds.press, by: 1 })
        .pipe(
          Effect.provideService(FetchHttpClient.Fetch, vi.fn<typeof globalThis.fetch>().mockResolvedValue(validation)),
          Effect.flip
        )
      expect(O.map(formIssuesOfRequest(rejectedEdit), (issues) => A.map(issues, (issue) => issue.path))).toEqual(
        O.some([["unitCost"]])
      )
      expect(isTransient(rejectedEdit)).toBe(false)

      const http = yield* Layer.build(modelHttpClient)
      const bytes = yield* HttpClient.get(url).pipe(
        Effect.flatMap((response) => Stream.runCollect(response.stream)),
        Effect.provideService(FetchHttpClient.Fetch, fetch),
        Effect.provideContext(http)
      )
      expect(bytes).toEqual([first, second])
    }, Effect.scoped)
  )

  it.live(
    "says a failure its Api does not declare as the server's own, from what the client receives",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Success<ReturnType<Effect.Success<typeof CountingApi.clientInProcess>["Break"]>>,
      Scope.Scope
    > {
      vi.spyOn(console, "log").mockImplementation(() => undefined)
      const host = yield* Layer.build(Layer.mergeAll(CountingHost, noExpiry.pipe(judging).layer, signing(true)))
      const api = yield* CountingApi.clientInProcess.pipe(Effect.provideContext(host))
      const cause = yield* api.Break({ counterId: CounterIds.press }).pipe(Effect.sandbox, Effect.flip)
      const failure = cause.pipe(Cause.squash)
      expect(sayError(failure, { fields: {} })).toEqual(sayError(answered(500), { fields: {} }))
      expect(isTransient(failure)).toBe(false)
      const missing = Object.assign(new Error(), { message: undefined })
      expect(sayError(missing, { fields: {} }).title).toBe("Something went wrong")
      expect(sayError(new Error("Different message"), { fields: {} }).title).toBe("Something went wrong")
    }, Effect.scoped)
  )
})

describe("a model's refusal", () => {
  // The fixture's web package, as one gives its words at start: its Api's commands' refusals, and its view's.
  installRejectionSentences(CountingApi.rejections, {
    BelowZero: ({ total }) => ({ title: "Not enough on the counter", sentence: `It holds ${total}. Take less.` })
  })
  installRejectionSentences(TooHigh, {
    TooHigh: () => ({ title: "This counter is not shown", sentence: "Its total is over a hundred." })
  })
  // Said while the file is collected, before any test's spy: its raw failure is kept off the console here too.
  vi.spyOn(console, "log").mockImplementation(() => undefined)
  const fallback = sayError(undefined, { fields: {} })

  it("is said in its web package's words, for every refusal of the Api's commands and of every view it serves", () => {
    // One of each: the commands' (the Api's `rejections`) and the one served view's own.
    const served = A.flatMap(CountingApi.serves, (entry) => (entry.kind === "View" ? [entry.definition.rejects] : []))
    expect(served).toEqual([[TooHigh]])
    const said = A.map([BelowZero.make({ total: 3 }), TooHigh.make()], (refusal) => sayError(refusal, { fields: {} }))
    expect(said).toEqual([
      { title: "Not enough on the counter", sentence: "It holds 3. Take less.", problems: [], reference: O.none() },
      {
        title: "This counter is not shown",
        sentence: "Its total is over a hundred.",
        problems: [],
        reference: O.none()
      }
    ])
    for (const one of said) {
      expect(one).not.toEqual(fallback)
      expect(`${one.title} ${one.sentence}`).not.toMatch(/BelowZero|TooHigh|Internal server error|\b[45]\d\d\b/)
    }
  })

  it("a read or a write that waited for its view has its own words, and never says to press again first", () => {
    // From a command it was stored and only the view is behind; from a read, the read is behind. The library's own
    // class, so the shape `sayError` reads is held to it.
    const behind = ConsistencyTimeout.make({ view: "CounterTotal", key: "c-1", stream: "Counter/c-1", version: 4 })
    const said = sayError(behind, { fields: {} })
    expect(said).toEqual({
      title: "This is taking longer than usual",
      sentence: "The page has not caught up yet. Reload it in a moment to see what is stored before trying again.",
      problems: [],
      reference: O.none()
    })
    expect(`${said.title} ${said.sentence}`).not.toMatch(/nothing (was|has been) changed|try again,|went wrong/i)
  })
})
