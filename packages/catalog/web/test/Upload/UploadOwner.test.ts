/**
 * An upload is one member's: nothing of it is sent while who is signed in is being asked again, nor ever as anybody
 * else. Another organization the person switches to waits for it: still sending, it is stopped, what reached the server
 * deleted and said; being prepared, its answer is waited for and said with its own reason. The chosen file is kept where
 * it was chosen; a
 * page the app leaves for another person asks the server nothing as them; and what the last upload said is not said in
 * another organization.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import type * as Fiber from "effect/Fiber"
import * as Formatter from "effect/Formatter"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as References from "effect/References"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { vi } from "vitest"

import { browserTimeZone } from "@beep/locale/ReaderRequest"
import { throwInTest } from "@beep/test-throw"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { uploadDiscard } from "@inventory/catalog-contract/Staging/Upload.payload"
import { AttemptAnswer } from "@inventory/catalog-contract/Staging/UploadAttempt.read"
import { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { SheetChoice } from "@inventory/catalog-domain/Reading/values/SheetChoice.value"
import { SheetSummary } from "@inventory/catalog-domain/Reading/values/SheetSummary.value"
import { CatalogClient, configureCatalog } from "@inventory/catalog-web/Catalog.runtime"
import { importTableOf, openWorkbookOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import { ReadMessage } from "@inventory/catalog-web/Reading/Reader.rules"
import { ReaderCause } from "@inventory/catalog-web/Reading/values/ReaderCause.value"
import { StagedRows } from "@inventory/catalog-web/Reading/values/StagedRows.value"
import { WorkbookDetails } from "@inventory/catalog-web/Reading/values/WorkbookDetails.value"
import { cancelUpload, startUpload } from "@inventory/catalog-web/Upload/Upload.atoms"
import * as UploadState from "@inventory/catalog-web/Upload/Upload.state"
import { uploadState } from "@inventory/catalog-web/Upload/UploadProgress.atoms"
import { UploadEnd } from "@inventory/catalog-web/Upload/values/UploadEnd.value"
import { UploadFailureStep } from "@inventory/catalog-web/Upload/values/UploadFailureStep.value"
import { makeApi } from "@inventory/client/Call.runtime"
import * as Chunk from "@inventory/client/Chunk.browser"
import { FileMoved } from "@inventory/client/File.browser"
import { settledBeforeOwnSwitch } from "@inventory/client/Member.runtime"
import { settle, testTime } from "@inventory/client/TestWorld"
import { leavingApp } from "@inventory/ui/Route.data"

import { catalogClientWith, catalogLayer, importId, registryOnTime, registryStart, viewAt } from "../support/catalog.ts"
import { memberOf, memberStart, sessionStandIn } from "../support/session.ts"

// The browser: its window, the reader's worker (the test says what it has read), and what is asked of the server as the
// page goes.
const browser = vi.hoisted(() => {
  const readers: Array<{
    readonly onmessage: ((event: { readonly data: unknown }) => void) | null
    readonly onerror: unknown
    readonly ended: MutableRef.MutableRef<boolean>
    readonly terminations: MutableRef.MutableRef<number>
  }> = []
  const asked: Array<RequestInit | undefined> = []
  const failToPost = { current: false }
  class Reader {
    readonly onmessage: ((event: { readonly data: unknown }) => void) | null = null
    readonly onerror: unknown = null
    readonly ended = MutableRef.make(false)
    readonly terminations = MutableRef.make(0)
    postMessage() {
      readers.push(this)
      if (failToPost.current) throwInTest(new Error("The worker could not receive its request"))
    }
    terminate() {
      this.ended.current = true
      this.terminations.current += 1
    }
  }
  Object.assign(globalThis, {
    Worker: Reader,
    location: { href: "http://localhost/" },
    window: Object.assign(new EventTarget(), {
      location: { pathname: "/items", search: "" },
      history: { pushState: () => undefined, replaceState: () => undefined }
    })
  })
  return {
    readers,
    failToPost,
    asked,
    said: Array<string>(),
    described: Array<O.Option<string>>(),
    lines: Array<string>()
  }
})

/** The page's log, as lines of text: the runtime the upload runs on writes here instead of the console. */
const recorded = Logger.layer([
  Logger.make(({ cause, fiber, logLevel, message }) => {
    const words = A.map(A.isArray(message) ? message : [message], (part) =>
      P.isString(part) ? part : Formatter.format(part)
    )
    const annotations = fiber.getRef(References.CurrentLogAnnotations)
    browser.lines.push(A.join([logLevel, ...words, Cause.pretty(cause), Formatter.formatJson(annotations)], " "))
  })
])
const toastModule = vi.hoisted(() => ({
  toast: Object.assign(
    (title: string) => {
      browser.said.push(title)
      return "1"
    },
    {
      error: (title: string, options?: { readonly description?: string }) => {
        browser.said.push(title)
        browser.described.push(O.fromUndefinedOr(options?.description))
        return "1"
      },
      dismiss: () => undefined
    }
  ),
  Toaster: () => null
}))
vi.mock("@inventory/ui/components/toast", () => toastModule)
// The client's own toasts (`Toast.browser.ts`) come from ui-sdk's module: they reach the same stub.
vi.mock("@ui-sdk/react/toast", () => ({ toast: toastModule.toast }))
const loadedReview = vi.hoisted(() => vi.fn(() => ({ ReviewStep: () => null })))
vi.mock("../../src/Review/ReviewStep.screen.tsx", loadedReview)
// What is asked of the server as the page goes, at the app's own edge to the browser's fetch: each method, answered.
vi.mock("@inventory/client/Http.browser", () => ({
  request: (_input: RequestInfo | URL, init?: RequestInit) =>
    Effect.sync(() => {
      browser.asked.push(init)
      return new Response(null, { status: 204 })
    })
}))

const uploadId = importId
const head = {
  fileName: "items.csv",
  kind: "Csv",
  headerRowNumber: 1,
  sheet: null,
  columns: [{ index: 0, letter: "A", label: "SKU" }],
  notes: []
} satisfies StagedHead.Encoded

/**
 * A page on which Dana has chosen a file: the server takes each step, or not until the test says. With `holdDelete`,
 * the server answers the upload's delete only once the test lets `deleted` go.
 */
const worldWith = (holdDelete: boolean) =>
  Effect.flatMap(testTime, (time) => {
    const session = sessionStandIn(memberOf({ ...memberStart, account: "mem_dana", id: "mem_dana" }))
    const sent: Array<string> = []
    const finished = Deferred.makeUnsafe<Result.Result<ImportView, FileProblem>>()
    const deleted = Deferred.makeUnsafe<void, FileProblem>()
    const discarded: Array<typeof uploadId> = []
    if (!holdDelete) Deferred.doneUnsafe(deleted, Exit.void)
    // Whether each request was handed the page's registry: without it the API's client names no member.
    const named: Array<boolean> = []
    const step: {
      <A>(answer: A): (name: string) => Effect.Effect<Result.Result<A, never>>
      <A>(name: string, answer: A): Effect.Effect<Result.Result<A, never>>
    } = dual(2, <A>(name: string, answer: A): Effect.Effect<Result.Result<A, never>> =>
      AtomRegistry.AtomRegistry.pipe(
        Effect.serviceOption,
        Effect.map((page) => {
          sent.push(name)
          named.push(O.isSome(page))
          return Result.succeed(answer)
        })
      )
    )
    // The stand-in holds only the endpoints an upload calls: the rest of the client is never reached.
    const client = catalogClientWith({
      imports: {
        beginUpload: () => step("begin", AttemptAnswer.make({ id: uploadId, stands: "Uploading" })),
        putChunk: () => step("chunk", { seq: 0, rows: 0 }),
        finishUpload: () =>
          Effect.suspend(() => {
            sent.push("finish")
            return Deferred.await(finished)
          }),
        discardUpload: ({ params }) =>
          Effect.suspend(() => {
            sent.push("discard")
            discarded.push(params.id)
            return deleted.pipe(Deferred.await, Effect.as(uploadDiscard(true)))
          })
      }
    })
    return registryOnTime({
      ...registryStart,
      time,
      endpoints: client,
      signedIn: O.some(session.signedIn),
      asked: O.some(session.asked)
    }).pipe(
      Effect.flatMap((registry) => {
        const api = ManagedRuntime.make(Layer.mergeAll(catalogLayer(client), recorded, time))
        const runtime = ManagedRuntime.make(time)
        return Effect.addFinalizer(() => runtime.disposeEffect.pipe(Effect.andThen(api.disposeEffect))).pipe(
          Effect.map(() => {
            configureCatalog({
              ...makeApi(api, CatalogClient),
              runtime,
              apiPrefix: "/api/v1",
              model: O.none()
            })
            browser.said.length = 0
            browser.described.length = 0
            browser.asked.length = 0
            const ended: Array<UploadEnd> = []
            registry.mount(startUpload)
            const file = new File(["a"], "items.csv")
            registry.set(startUpload, {
              sheet: O.none(),
              file,
              onEnd: (end) => ended.push(end)
            })
            const requiredEntry1 = A.get(browser.readers, browser.readers.length - 1)
            assertTrue(O.isSome(requiredEntry1), "expected browser.readers[browser.readers.length - 1]")
            const reader = requiredEntry1.value
            const says = (message: ReadMessage) => reader.onmessage?.({ data: message })
            /** The file's head is read: the upload begins. */
            const begin = () => says(ReadMessage.Head({ head, chunkSizes: [1, 1], workbook: null }))
            const chunk = (seq: number) => says(ReadMessage.Chunk({ seq, rows: [{ rowNumber: seq + 2, cells: [] }] }))
            /** She picks her other organization, and the session answers it. */
            const switchOrganization = Effect.fnUntraced(function* (): Effect.fn.Return<void> {
              session.choose("org_northline")
              registry.refresh(session.signedIn)
              yield* settle
              yield* session.answer(
                memberOf({
                  ...memberStart,
                  id: "mem_dana_northline",
                  organization: "org_northline",
                  account: "mem_dana"
                })
              )
              yield* settle
            })
            const state = () => registry.get(uploadState)
            return {
              session,
              registry,
              file,
              sent,
              named,
              ended,
              reader,
              says,
              begin,
              chunk,
              switchOrganization,
              state,
              finished,
              deleted,
              discarded
            }
          })
        )
      })
    )
  })

const world = worldWith(false)

describe("an upload", () => {
  it("keeps the schema names for the end of an upload and the step that failed", () => {
    expect([S.resolveAnnotations(UploadEnd)?.identifier, S.resolveAnnotations(UploadFailureStep)?.identifier]).toEqual([
      "@inventory/catalog-web/UploadEnd",
      "@inventory/catalog-web/UploadFailureStep"
    ])
  })

  it.effect(
    "sends each request with the page's registry, so the API's client names the member its page is for",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
      yield* Effect.promise(() => vi.dynamicImportSettled())
      expect(loadedReview).not.toHaveBeenCalled()
      const observed: Array<UploadState.State> = []
      const prefetch = Chunk.prefetchChunk
      const spy = vi.spyOn(Chunk, "prefetchChunk").mockImplementation((load) => {
        observed.push(t.state())
        prefetch(load)
      })
      yield* Effect.addFinalizer(() => Effect.sync(() => spy.mockRestore()))
      t.begin()
      yield* settle
      t.chunk(0)
      t.chunk(1)
      yield* settle
      expect(t.sent).toEqual(["begin", "chunk", "chunk"])
      expect(t.named).toEqual([true, true, true])
      yield* Effect.promise(() => vi.dynamicImportSettled())
      expect(observed).toEqual(
        A.map([0, 1, 2], (rowsSaved) =>
          UploadState.State.cases.Saving.make({ fileName: "items.csv", uploadId, rows: 2, rowsSaved })
        )
      )
      expect(loadedReview).toHaveBeenCalledOnce()
      t.says(ReadMessage.Crashed({ message: "Enough.", cause: [] }))
      yield* settle
    })
  )

  it.effect(
    "waits while who is signed in is asked again, and goes on once it is the member who started it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
      t.begin()
      yield* settle
      t.registry.refresh(t.session.signedIn)
      yield* settle
      t.chunk(0)
      yield* settle
      expect(t.sent).toEqual(["begin"])
      yield* t.session.answer(memberOf({ ...memberStart, account: "mem_dana", id: "mem_dana" }))
      yield* settle
      expect(t.sent).toEqual(["begin", "chunk"])
      t.says(ReadMessage.Crashed({ message: "Enough.", cause: [] }))
      yield* settle
    })
  )

  it.effect(
    "is not sent as anybody else: the page is left, and nothing more of it goes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
      t.begin()
      yield* settle
      t.registry.refresh(t.session.signedIn)
      yield* settle
      t.chunk(0)
      t.chunk(1)
      yield* t.session.answer(memberOf({ ...memberStart, account: "mem_marcus", id: "mem_marcus" }))
      yield* settle
      // The app leaves the page: what the page asks as it goes would be asked as Marcus.
      window.dispatchEvent(new Event(leavingApp))
      window.dispatchEvent(new Event("pagehide"))
      yield* settle
      expect([t.session.left.times, t.sent, browser.asked]).toEqual([1, ["begin"], []])
    })
  )

  it.effect(
    "is deleted on the server when the person closes the page in the middle of it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
      t.begin()
      yield* settle
      window.dispatchEvent(new Event("pagehide"))
      yield* settle
      expect(browser.asked).toEqual([
        {
          method: "DELETE",
          keepalive: true,
          headers: R.singleton("x-reader-time-zone", browserTimeZone())
        }
      ])
      t.says(ReadMessage.Crashed({ message: "Enough.", cause: [] }))
      yield* settle
    })
  )

  it.effect(
    "is stopped and said in another organization the person switches to, its file kept where it was chosen",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
      t.begin()
      yield* settle
      t.chunk(0)
      yield* settle
      yield* t.switchOrganization()
      // At once, whatever the reader reads next.
      expect([t.reader.ended.current, t.state(), browser.said]).toEqual([
        true,
        UploadState.State.cases.Idle.make({}),
        ["items.csv was not uploaded"]
      ])
      t.chunk(1)
      yield* settle
      expect([t.sent, browser.said]).toEqual([["begin", "chunk"], ["items.csv was not uploaded"]])
      expect(A.map(t.ended, UploadEnd.guards.Failed)).toEqual([true])
    })
  )

  it.effect(
    "that was being prepared says where its import went, and puts nothing of it in the other organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
      t.begin()
      yield* settle
      t.chunk(0)
      t.chunk(1)
      t.says(ReadMessage.Done())
      yield* settle
      expect(A.last(t.sent)).toEqual(A.last(["finish"]))
      yield* t.switchOrganization()
      expect(t.state()).toEqual(UploadState.State.cases.Idle.make({}))
      // Another file chosen here meanwhile is told to wait, not dropped without a word.
      t.registry.set(startUpload, { sheet: O.none(), onEnd: () => {}, file: new File(["b"], "more.csv") })
      yield* settle
      expect(browser.said).toEqual(["items.csv is still being prepared for the organization you chose it in"])
      yield* Deferred.succeed(t.finished, Result.succeed(viewAt({ change: 1, fileName: "items.csv", mapping: [] })))
      yield* settle
      expect(A.last(browser.said)).toEqual(
        A.last(["items.csv was uploaded for the organization you were in when you chose it. It is listed there."])
      )
    })
  )

  it.effect(
    "that failed says so to whoever started it, and nothing in another organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
      t.says(ReadMessage.Crashed({ message: '"items.csv" could not be read.', cause: [] }))
      yield* settle
      expect(UploadState.State.guards.Failed(t.state())).toBe(true)
      yield* t.switchOrganization()
      expect(t.state()).toEqual(UploadState.State.cases.Idle.make({}))
    })
  )
})

describe("a workbook the reader refused", () => {
  const problem = {
    kind: "TooLarge" as const,
    fileName: "items.csv",
    problem: 'The sheet "Movements" of "items.csv" has 10,000 rows. Up to 3,000 can be imported at a time.',
    todo: "Split it into files of up to 3,000 rows and import them one after another."
  }
  const sheet = (input: Pick<SheetSummary, "name" | "position" | "rowCount">) =>
    SheetSummary.make({ visibility: "visible", ...input })
  const movements = sheet({ name: "Movements", position: 1, rowCount: 10_001 })
  const stock = sheet({ name: "Stock", position: 2, rowCount: 20 })
  const empty = sheet({ name: "Notes", position: 3, rowCount: 0 })
  const old = SheetSummary.make({ name: "Old", position: 4, visibility: "hidden", rowCount: 9 })
  const everyLong = sheet({ name: "Returns", position: 2, rowCount: 5_001 })
  const refusedWith = (sheets: ReadonlyArray<SheetSummary>) => ReadMessage.Refused({ problem, sheets })
  const offeredIn = (state: UploadState.State) =>
    O.liftPredicate(UploadState.State.guards.Refused)(state).pipe(
      O.flatMap(({ workbook }) => workbook),
      O.map(({ file, sheets }) => ({ file, names: A.map(sheets, ({ name }) => name) }))
    )

  // Breaks when the sheets of a refusal are dropped, a sheet without rows is offered, or a sheet that may fit is left
  // out: a hidden one, or one whose count in the list is over the limit.
  it.effect.each([
    { holds: "a sheet that fits", sheets: [movements, stock, empty], names: ["Movements", "Stock"] },
    { holds: "a hidden sheet", sheets: [movements, old], names: ["Movements", "Old"] },
    { holds: "only sheets that look too long", sheets: [movements, everyLong], names: ["Movements", "Returns"] }
  ])(
    "offers its sheets with rows, the file held with them: $holds",
    Effect.fnUntraced(function* ({ names, sheets }): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
      t.says(refusedWith(sheets))
      yield* settle
      expect(offeredIn(t.state())).toEqual(O.some({ file: t.file, names }))
      expect(t.ended).toEqual([UploadEnd.cases.Refused.make({ asks: true })])
      expect(t.sent).toEqual([])
    })
  )

  // Breaks when a question is asked that has one answer, or when the reader's sheets are invented for a CSV.
  it.effect.each([
    { file: "a workbook with one sheet of rows", refusal: refusedWith([movements, empty]) },
    { file: "a CSV", refusal: ReadMessage.Refused({ problem }) }
  ])(
    "is only refused where there is no other sheet to read: $file",
    Effect.fnUntraced(function* ({ refusal }): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
      t.says(refusal)
      yield* settle
      expect(t.state()).toEqual(
        UploadState.State.cases.Refused.make({ problem: FileProblem.make(problem), workbook: O.none() })
      )
      expect(t.ended).toEqual([UploadEnd.cases.Refused.make({ asks: false })])
    })
  )

  // Breaks when the refusal stands in the way of the next read, or the second sheet's refusal loses the question.
  it.effect(
    "is read again from the sheet the person picks, and asks again where that one is refused too",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
      t.says(refusedWith([movements, everyLong]))
      yield* settle
      const before = browser.readers.length
      t.registry.set(startUpload, { file: t.file, sheet: O.some("Returns"), onEnd: (end) => t.ended.push(end) })
      expect([UploadState.State.guards.Reading(t.state()), browser.readers.length - before]).toEqual([true, 1])
      const second = O.getOrThrow(A.last(browser.readers))
      second.onmessage?.({ data: refusedWith([movements, everyLong]) })
      yield* settle
      expect(offeredIn(t.state())).toEqual(O.some({ file: t.file, names: ["Movements", "Returns"] }))
      expect(t.ended).toEqual(A.makeBy(2, () => UploadEnd.cases.Refused.make({ asks: true })))
    })
  )

  // Breaks when a question of one organization is still on the page in another.
  it.effect(
    "is let go when the person switches to another organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
      t.says(refusedWith([movements, stock]))
      yield* settle
      yield* t.switchOrganization()
      expect(t.state()).toEqual(UploadState.State.cases.Idle.make({}))
    })
  )
})

/** Whether the switch has stopped waiting. */
const ended = (fiber: Fiber.Fiber<unknown, unknown>): boolean => O.isSome(O.fromUndefinedOr(fiber.pollUnsafe()))

describe("an upload, when the person presses another organization", () => {
  it.effect(
    "still sending: is stopped and what reached the server deleted, as her, before the switch is sent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
      t.begin()
      yield* settle
      t.chunk(0)
      yield* settle
      const switching = yield* Effect.forkChild(settledBeforeOwnSwitch(t.registry))
      yield* settle
      // Done before the switch: nothing more is read or sent, and what was staged is deleted.
      expect([ended(switching), t.reader.ended.current, t.sent]).toEqual([true, true, ["begin", "chunk", "discard"]])
      expect([t.state(), browser.said, A.map(t.ended, UploadEnd.guards.Failed)]).toEqual([
        UploadState.State.cases.Idle.make({}),
        ["items.csv was not uploaded"],
        [true]
      ])
      yield* t.switchOrganization()
      expect(t.sent).toEqual(["begin", "chunk", "discard"])
    })
  )

  it.effect(
    "still sending, with the server slow to delete: the switch waits for the delete's answer before it is sent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* worldWith(true)
      t.begin()
      yield* settle
      t.chunk(0)
      yield* settle
      const switching = yield* Effect.forkChild(settledBeforeOwnSwitch(t.registry))
      yield* settle
      // The delete is asked and not yet answered: the switch is still waiting on it.
      expect([ended(switching), t.sent]).toEqual([false, ["begin", "chunk", "discard"]])
      yield* Deferred.succeed(t.deleted, undefined)
      yield* settle
      expect([ended(switching), t.state()]).toEqual([true, UploadState.State.cases.Idle.make({})])
    })
  )

  it.effect(
    "being prepared: the switch waits for its answer, and a refusal is said with its own reason",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
      t.begin()
      yield* settle
      t.chunk(0)
      t.chunk(1)
      t.says(ReadMessage.Done())
      yield* settle
      const switching = yield* Effect.forkChild(settledBeforeOwnSwitch(t.registry))
      yield* settle
      expect(ended(switching)).toBe(false)
      const refused = FileProblem.make({
        kind: "TooLarge",
        fileName: "items.csv",
        problem: "items.csv has more rows than one import takes.",
        todo: "Split it into files of 5,000 rows or fewer."
      })
      yield* Deferred.succeed(t.finished, Result.fail(refused))
      yield* settle
      expect([ended(switching), A.last(t.sent)]).toEqual([true, A.last(["discard"])])
      expect([browser.said, browser.described]).toEqual([
        ["items.csv was not uploaded"],
        [O.some("items.csv has more rows than one import takes. Split it into files of 5,000 rows or fewer.")]
      ])
    })
  )

  it.effect(
    "being prepared and arrived: said as listed in the organization it was chosen in, and not opened",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
      t.begin()
      yield* settle
      t.chunk(0)
      t.chunk(1)
      t.says(ReadMessage.Done())
      yield* settle
      const switching = yield* Effect.forkChild(settledBeforeOwnSwitch(t.registry))
      yield* settle
      yield* Deferred.succeed(t.finished, Result.succeed(viewAt({ change: 1, fileName: "items.csv", mapping: [] })))
      yield* settle
      expect([ended(switching), browser.said]).toEqual([
        true,
        ["items.csv was uploaded for the organization you were in when you chose it. It is listed there."]
      ])
    })
  )
})

/** What the page wrote to the log while `run` ran: each line's level, words and pretty cause, joined. */
const logged = <A, E>(run: Effect.Effect<A, E>) =>
  Effect.suspend(() => {
    const from = browser.lines.length
    return Effect.map(run, () => A.drop(browser.lines, from))
  })

/** The worker stopping, as the browser tells the page: `worker.onerror` with the event it fires. */
const stops = (stop: { readonly reader: { readonly onerror: unknown }; readonly event: Event }) => {
  if (P.isFunction(stop.reader.onerror)) stop.reader.onerror(stop.event)
}

describe("an upload whose reader failed", () => {
  it.effect(
    "crashed: the page logs the failure type once and says the reader's sentence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
      const t = yield* world
      const crash = yield* ReaderCause.encodeEffect(
        Cause.die(new DOMException("The reader broke on a cell", "InvalidStateError"))
      )
      const lines = yield* logged(
        Effect.sync(() =>
          t.says(ReadMessage.Crashed({ message: '"items.csv" could not be read.', cause: crash }))
        ).pipe(Effect.andThen(settle))
      )
      const records = A.filter(lines, Str.includes("The file reader stopped"))
      expect(records.length).toBe(1)
      expect(records[0]).toContain('"error.type":"ReadFailed"')
      expect(records[0]).not.toContain("The reader broke on a cell")
      expect(t.state()).toEqual(
        UploadState.State.cases.Failed.make({
          fileName: "items.csv",
          step: "Read",
          message: '"items.csv" could not be read.'
        })
      )
    })
  )

  it.effect(
    "stopped with an error: one diagnostic keeps the failure type",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
      const stopped = Object.assign(new Event("error"), {
        message: "Uncaught TypeError: a cell was not text",
        filename: "Reader.main.js",
        lineno: 42
      })
      const lines = yield* logged(
        Effect.sync(() => stops({ reader: t.reader, event: stopped })).pipe(Effect.andThen(settle))
      )
      const records = A.filter(lines, Str.includes("The file reader stopped"))
      expect(records.length).toBe(1)
      expect(records[0]).toContain('"error.type":"ReadFailed"')
      expect(records[0]).not.toContain("a cell was not text")
      expect(records[0]).not.toContain("Reader.main.js:42")
      expect(t.state()).toEqual(
        UploadState.State.cases.Failed.make({
          fileName: "items.csv",
          step: "Read",
          message: '"items.csv" could not be read. Reload the page and choose it again.'
        })
      )
    })
  )

  it.effect(
    "its code did not load: a newer version is out, said with Reload, the file kept, and no error line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
      // A worker whose script the browser could not load fires an error with no message.
      const lines = yield* logged(
        Effect.sync(() => stops({ reader: t.reader, event: new Event("error") })).pipe(Effect.andThen(settle))
      )
      expect(t.state()).toEqual(UploadState.State.cases.Outdated.make({ fileName: "items.csv" }))
      expect(A.map(t.ended, UploadEnd.guards.Outdated)).toEqual([true])
      expect(A.filter(lines, Str.includes("The file reader stopped"))).toEqual([])
      expect(A.filter(lines, Str.includes("The reader's code did not load")).length).toBe(1)
    })
  )

  it.effect(
    "a chunk of its code did not load: the same, from the worker's own word",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
      const t = yield* world
      const error = yield* Chunk.ChunkNotLoaded.encodeEffect(
        Chunk.ChunkNotLoaded.make({
          cause: new DOMException("Failed to fetch dynamically imported module", "NetworkError")
        })
      )
      t.says(ReadMessage.Outdated({ error }))
      yield* settle
      expect(t.state()).toEqual(UploadState.State.cases.Outdated.make({ fileName: "items.csv" }))
    })
  )

  it.effect(
    "the file moved on disk: said in its own words, and not kept to continue",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
      const t = yield* world
      const error = yield* FileMoved.encodeEffect(
        FileMoved.make({ cause: new DOMException("The requested file could not be read", "NotReadableError") })
      )
      t.says(ReadMessage.Moved({ error }))
      yield* settle
      expect(t.state()).toEqual(
        UploadState.State.cases.Failed.make({
          fileName: "items.csv",
          step: "Read",
          message: "The file was moved or changed, choose it again."
        })
      )
      expect(t.ended).toEqual([UploadEnd.cases.Failed.make({ step: "Read" })])
    })
  )
})

describe("Cancel upload", () => {
  it.effect(
    "stops the worker and waits for the server to delete this upload before announcing success",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* worldWith(true)
      t.begin()
      yield* settle
      expect(UploadState.State.guards.Saving(t.state())).toBe(true)
      t.registry.set(cancelUpload, undefined)
      t.registry.set(cancelUpload, undefined)
      yield* settle
      expect(UploadState.State.guards.Cancelling(t.state())).toBe(true)
      t.registry.set(cancelUpload, undefined)
      yield* settle
      expect(t.reader.terminations.current).toBe(1)
      expect(t.discarded).toEqual([uploadId])
      expect(browser.said).toEqual([])
      yield* Deferred.succeed(t.deleted, undefined)
      yield* settle
      expect(UploadState.State.guards.Idle(t.state())).toBe(true)
      expect(t.ended).toEqual([UploadEnd.cases.Cancelled.make({})])
      expect(t.discarded).toEqual([uploadId])
      expect(t.reader.terminations.current).toBe(1)
      expect(browser.said).toEqual(["Cancelled. Nothing from items.csv was saved."])
    })
  )

  it.effect(
    "reports a failed deletion and lets the person choose another file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* worldWith(true)
      t.begin()
      yield* settle
      t.registry.set(cancelUpload, undefined)
      yield* settle
      yield* Deferred.fail(
        t.deleted,
        FileProblem.make({
          kind: "Unreadable",
          fileName: "items.csv",
          problem: "The upload is unavailable.",
          todo: "Try again."
        })
      )
      yield* settle
      expect(t.discarded).toEqual([uploadId])
      expect(UploadState.State.guards.Idle(t.state())).toBe(true)
      expect(browser.said).toEqual([
        "Cancelled, but the server could not be reached to delete what arrived. It is never imported and is deleted within the hour."
      ])
    })
  )

  it.effect(
    "leaves the preparing request in flight if Cancel is pressed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* worldWith(true)
      t.begin()
      t.chunk(0)
      t.chunk(1)
      t.says(ReadMessage.Done())
      yield* settle
      expect(UploadState.State.guards.Preparing(t.state())).toBe(true)
      t.registry.set(cancelUpload, undefined)
      yield* settle
      expect(UploadState.State.guards.Preparing(t.state())).toBe(true)
      expect(t.discarded).toEqual([])
      yield* Deferred.succeed(t.finished, Result.succeed(viewAt({ change: 1 })))
      yield* settle
      expect(A.map(t.ended, UploadEnd.guards.Arrived)).toEqual([true])
    })
  )
})

it.effect(
  "terminates the constructed reader exactly once if its first postMessage throws",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        browser.failToPost.current = false
      })
    )
    browser.failToPost.current = true
    const t = yield* world
    yield* settle
    expect(t.reader.terminations.current).toBe(1)
    expect(UploadState.State.guards.Failed(t.state())).toBe(true)
  })
)

it.effect(
  "rejects an empty chunk before sending it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const t = yield* world
    t.begin()
    yield* settle
    t.says(ReadMessage.Chunk({ seq: 0, rows: [] }))
    yield* settle
    expect(t.sent).not.toContain("chunk")
    expect(UploadState.State.guards.Failed(t.state())).toBe(true)
  })
)

it.effect(
  "assembles chunks in sequence when the later chunk arrives first",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
    const t = yield* world
    const first = StagedRow.make({ rowNumber: 2, cells: [] })
    const last = StagedRow.make({ rowNumber: 4, cells: [] })
    const firstWire = yield* StagedRows.encodeEffect([first])
    const lastWire = yield* StagedRows.encodeEffect([last])
    t.says(ReadMessage.Head({ head, chunkSizes: [1, 1], workbook: null }))
    t.says(ReadMessage.Chunk({ seq: 1, rows: lastWire }))
    t.says(ReadMessage.Chunk({ seq: 0, rows: firstWire }))
    t.says(ReadMessage.Done())
    yield* settle
    yield* Deferred.succeed(t.finished, Result.succeed(viewAt({ change: 1 })))
    yield* settle
    const staged = AsyncResult.value(t.registry.get(importTableOf(uploadId)))
    expect(O.map(staged, (table) => table.rows)).toEqual(O.some([first, last]))
  })
)

it.effect(
  "keeps the original file and all sheet metadata when a workbook arrives",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
    const t = yield* world
    const workbook = WorkbookDetails.make({
      sheets: [SheetSummary.make({ name: "Items", position: 1, visibility: "visible", rowCount: 1 })],
      chosen: SheetChoice.make({
        name: "Items",
        position: 1,
        sheetCount: 1,
        reason: "ChosenByPerson",
        explanation: "Chosen sheet"
      })
    })
    const wire = yield* WorkbookDetails.encodeEffect(workbook)
    t.says(ReadMessage.Head({ head: { ...head, kind: "Xlsx", sheet: "Items" }, chunkSizes: [1], workbook: wire }))
    t.chunk(0)
    t.says(ReadMessage.Done())
    yield* settle
    yield* Deferred.succeed(t.finished, Result.succeed(viewAt({ change: 1 })))
    yield* settle
    const held = t.registry.get(openWorkbookOf(uploadId))
    assertTrue(O.isSome(held), "Expected the uploaded workbook")
    expect(held.value.file).toBe(t.file)
    expect(held.value.sheets).toEqual(workbook.sheets)
    expect(held.value.chosen).toEqual(workbook.chosen)
  })
)
