import { RegistryContext, useAtomMount } from "@effect/atom-react"
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
// What the import page draws of an import its address names, and what it follows while it is drawn. A read that failed
// with an answer from before keeps the step drawn (the same one, with whatever is typed in it) under a line that says
// so; only a first read that failed, or an import found gone, takes its place. What could not be read is read again by
// itself when the connection is back. And an import found removed is followed, whatever step the page draws.
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import type * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as RpcClientError from "effect/rpc/RpcClientError"
import * as TestClock from "effect/testing/TestClock"

import * as React from "react"
import { vi } from "vitest"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { OpenImports } from "@inventory/catalog-contract/Import/Import.read"
import { ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { pressOf } from "@inventory/catalog-contract/Import/Press.payload"
import { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import type { PressStanding } from "@inventory/catalog-contract/Import/values/PressStanding.value"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { ImportNotFound as ModelImportNotFound } from "@inventory/catalog-domain/Import/Import.rejection"
import { State } from "@inventory/catalog-domain/Import/Import.state"
import * as ImportRemoved from "@inventory/catalog-domain/Import/events/ImportRemoved.event"
import {
  followRemovalOf,
  importReviewSaidOf,
  readAgain,
  readAgainWhenBackOf
} from "@inventory/catalog-web/Import/ImportPage.atoms"
import { ImportPage } from "@inventory/catalog-web/Import/ImportPage.screen"
import { importPageViewOf, importTableOf, importViewOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import {
  importMatching,
  importReviewOf,
  openImports,
  removeImportOf
} from "@inventory/catalog-web/Import/Imports.atoms"
import { followPressOf } from "@inventory/catalog-web/Import/PressBefore.atoms"
import { resultAnswerOf } from "@inventory/catalog-web/Result/ResultRead.atoms"
import { serverAnswered } from "@inventory/client/Connection.browser"
import { answersAfter, settle } from "@inventory/client/TestWorld"
import { OrganizationId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { StorageTwin } from "@inventory/ui/StorageTwin"

import { emptyTable } from "../support/catalog.ts"
import { importNo, lineAt, registryOnTestClock, registryStart, viewAt } from "../support/catalog.ts"
import { modelWorld } from "../support/modelWorld.ts"
import type { RenderBodyFailed, RenderFailed } from "../support/render.ts"
import { rendered } from "../support/render.ts"
import type { ResultModel } from "../support/resultModel.ts"
import { noModelRecord } from "../support/resultModel.ts"
import { memberOf, memberStart, sessionStandIn } from "../support/session.ts"

const id = importNo(98)

// A desk-wide page at the import's review. What a component mounts while it is drawn is read from the calls of
// `useAtomMount`, which is watched, not replaced: drawn on a server, where no effect runs, nothing is mounted by it.
vi.hoisted(() => {
  Object.assign(globalThis, {
    document: Object.assign(new EventTarget(), { cookie: "", visibilityState: "visible", querySelector: () => null }),
    window: Object.assign(new EventTarget(), {
      innerWidth: 1440,
      location: { pathname: "/", search: "?import=00000000-0000-4000-8000-000000000198&step=review" },
      matchMedia: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined })
    })
  })
})
vi.mock("@effect/atom-react", { spy: true })
const mounted = vi.mocked(useAtomMount)
const toastModule = vi.hoisted(() => ({
  toast: Object.assign(() => "1", { dismiss: () => undefined, success: () => "1", error: () => "1" }),
  Toaster: () => null
}))
vi.mock("@inventory/ui/components/toast", () => toastModule)
// The client's own toasts (`Toast.browser.ts`) come from ui-sdk's module: they reach the same stub.
vi.mock("@ui-sdk/react/toast", () => ({ toast: toastModule.toast }))
vi.mock("../../src/Review/ReviewStep.screen.tsx", () => ({ ReviewStep: () => "THE REVIEW" }))
vi.mock("../../src/Result/ResultStep.screen.tsx", () => ({ ResultStep: () => "THE RESULT" }))
vi.mock("../../src/Upload/UploadStep.screen.tsx", () => ({ UploadStep: () => "THE UPLOAD" }))

type Refusal =
  | ImportNotFound
  | HttpApiError.InternalServerErrorProblem
  | StorageUnavailable
  | HttpClientError.HttpClientError
type PageAnswer = { readonly answer: Effect.Effect<ImportView, Refusal>; readonly reads: number }
type PageWorld = {
  readonly registry: AtomRegistry.AtomRegistry
  readonly server: MutableRef.MutableRef<PageAnswer>
  /** What the server answers when it is asked what became of a press. */
  readonly press: MutableRef.MutableRef<Effect.Effect<PressStanding>>
  /** What the server answers when it is asked for the import's rows. */
  readonly rows: MutableRef.MutableRef<Effect.Effect<StagedTable, Refusal>>
}

/** A page on one import, whose reads answer as the test says. */
const pageStart = Effect.succeed(viewAt({ id, change: 4, fileName: "items.csv", result: O.none() }))
const pageWith = Effect.fnUntraced(function* ({
  first,
  client
}: {
  readonly first: Effect.Effect<ImportView, Refusal>
  readonly client: ResultModel["client"]
}): Effect.fn.Return<PageWorld, never, Scope.Scope> {
  const session = sessionStandIn(memberOf({ ...memberStart, account: "mem_dana", id: "mem_dana" }))
  const server = MutableRef.make<PageAnswer>({
    answer: first,
    reads: 0
  })
  const press = MutableRef.make<Effect.Effect<PressStanding>>(Effect.succeed("NotReceived"))
  const rows: PageWorld["rows"] = MutableRef.make(Effect.succeed(emptyTable))
  const registry = yield* registryOnTestClock({
    ...registryStart,
    endpoints: {
      imports: {
        press: () => Effect.suspend(() => MutableRef.get(press)),
        get: () =>
          Effect.suspend(() => {
            server.current = { ...server.current, reads: server.current.reads + 1 }
            return answersAfter("2 millis")(server.current.answer)
          }),
        table: () => Effect.suspend(() => MutableRef.get(rows))
      }
    },
    signedIn: O.some(session.signedIn),
    asked: O.some(session.asked),
    model: O.some(client),
    watchedOn: O.some(client)
  })
  // The page is drawn: it reads the import and its rows, and follows what it mounts.
  registry.mount(importPageViewOf(id))
  registry.mount(importTableOf(id))
  return { registry, server, press, rows }
})

// A legacy import has no model record. A refused watch must leave its stored result alone. Its review stays unanswered
// here: an answer that there is no such import reads the view once more (`reviewWorld` has those tests).
const world = (first: Effect.Effect<ImportView, Refusal>) =>
  Effect.flatMap(noModelRecord, ({ client }) =>
    pageWith({ first, client: { ...client, ImportReview: () => Effect.never } })
  )

type ReviewAnswer = ReturnType<ResultModel["client"]["ImportReview"]>

/** An answer the model sent that could not be read: cut off on its way, or over the client's limit. */
const unread = RpcClientError.RpcClientError.make({
  reason: RpcClientError.RpcClientDefect.make({ message: "Error decoding HTTP response", cause: undefined })
})

/** The model's answer when it holds no such import for the person's organization, as for one that was removed. */
const noSuchImport = ModelImportNotFound.make({ reason: ReviewFailure.cases.MissingImport.make({}) })

/** A page whose import opens and whose review the model answers as the test says, given the answer it would send. */
const reviewWorld = Effect.gen(function* () {
  const owner = yield* Effect.fromOption(memberOf({ ...memberStart, account: "mem_dana", id: "mem_dana" }))
  const hosted = yield* modelWorld({ importId: id, table: emptyTable, owner, members: [owner] })
  const member = yield* hosted.memberAs(owner)
  const asked = MutableRef.make(0)
  const answers = MutableRef.make<(whole: ReviewAnswer) => ReviewAnswer>((whole) => whole)
  const client: ResultModel["client"] = {
    ...member,
    ImportReview: (...args: Parameters<typeof member.ImportReview>) =>
      Effect.suspend(() => {
        MutableRef.update(asked, Num.increment)
        return answers.current(member.ImportReview(...args))
      })
  }
  return { ...(yield* pageWith({ first: pageStart, client })), asked, answers }
})

/** What the page says now, and how many times the review was asked for. */
const saidAndAsked = (t: Effect.Success<typeof reviewWorld>) =>
  Effect.map(drawn(t.registry), (html) => ({ said: says(html), asked: t.asked.current }))

/** Waits for the review to be read: the model answers in its own time. */
const reviewRead = (t: PageWorld) =>
  AtomRegistry.getResult(t.registry, importReviewOf(id), { suspendOnWaiting: true }).pipe(Effect.andThen(settle))

/** Lets the import's view and rows arrive, then follows its review as the page does on the Review step. */
const reviewDrawn = (t: PageWorld) =>
  readsAnswer.pipe(Effect.andThen(Effect.sync(() => t.registry.mount(importReviewSaidOf(id)))), Effect.andThen(settle))

// The stand-in takes 2 ms per request. A transient failure can send one more request.
const readsAnswer = settle.pipe(Effect.andThen(TestClock.adjust("4 millis")), Effect.andThen(settle))

/** What the page draws now, as a browser would be given it. */
const drawn = (registry: AtomRegistry.AtomRegistry) =>
  Effect.sync(() => mounted.mockClear()).pipe(
    Effect.andThen(
      rendered(
        React.createElement(
          RegistryContext,
          { value: registry },
          React.createElement(ImportPage, { offlineOffer: null })
        )
      )
    )
  )

const down = Effect.fail(HttpApiError.InternalServerErrorProblem.make({}))
const unreachable = Effect.fail(StorageUnavailable.make({ during: "Read" }))
const notFound = Effect.fail(
  ImportNotFound.make({
    detail: ReviewFailure.cases.MissingImport.make({}),
    organizationId: OrganizationId.make("org_prairie")
  })
)
/** The server handled the request, and the connection broke its answer off. */
const brokenOff = Effect.suspend(() => {
  const request = HttpClientRequest.get("/api/v1/imports")
  const response = HttpClientResponse.fromWeb(request, new Response("", { status: 200 }))
  const cause = new TypeError("network error")
  const reason = new HttpClientError.DecodeError({ request, response, cause })
  return Effect.fail(new HttpClientError.HttpClientError({ reason }))
})
const line = "This import could not be read again"
const couldNot = "This import could not be opened"
const gone = "This import is not here any more"

/** Which of the page's sentences are drawn, and whether the review is. */
const says = (html: string) => A.filter([line, couldNot, gone, "THE REVIEW"], (words) => Str.includes(words)(html))

/** What a confirmed import stored. */
const result = ImportResult.make({
  importedBy: "Dana",
  importedAt: DateTime.makeUnsafe("2026-11-19T05:06:15.445Z"),
  created: 0,
  updated: 0,
  already: 0,
  notImported: 0,
  takenBack: 0,
  fixed: { cells: 0, rows: 0 },
  rows: []
})

/** Which of the lines about a press made before the page was loaded are drawn. */
const pressSaid = (html: string) =>
  A.filter(["just before", "has not gone through so far", "on Import arrived"], (words) => Str.includes(words)(html))

/** The tab keeps a press on this import from the page before, made as the test's clock starts. */
const tabKeepsPress = Effect.acquireRelease(
  Effect.sync(() => {
    const saved: Record<string, string> = {
      "progress:v1:org_prairie:mem_dana:import%3A00000000-0000-4000-8000-000000000198%3Apress":
        '{"commandId":"3f0c9a52-6a0e-4b7e-9a51-0d1f6b1f7c11","at":0}'
    }
    const sessionStorage = {
      getItem: (key: string) => StorageTwin.getItem(saved, key),
      removeItem: (key: string) => {
        delete saved[key]
      }
    }
    Object.assign(window, { sessionStorage })
  }),
  () => Effect.sync(() => Object.assign(window, { sessionStorage: undefined }))
)

/** The box the step is drawn in: the same whether the line is above it or not, so the step stays the one drawn. */
const stepBox = '<div class="min-h-0 flex-1">'
const inStepBox = (html: string) =>
  Str.includes(`${stepBox}THE REVIEW`)(Str.replace(/<!--[^>]*-->/g, "")(html)) &&
  Str.includes('<div class="flex h-full flex-col">')(html)

describe("the import page", () => {
  it.effect(
    "opens the Upload step when the address names no import",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
      const search = window.location.search
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          window.location.search = search
        })
      )
      window.location.search = ""
      const t = yield* world(pageStart)
      const html = yield* drawn(t.registry)
      expect(html).toContain("THE UPLOAD")
    })
  )

  it.effect(
    "opens the Result step with the stored result of a confirmed import",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
      const search = window.location.search
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          window.location.search = search
        })
      )
      window.location.search = `?import=${id}&step=result`
      const t = yield* world(Effect.succeed(viewAt({ id, change: 4, status: "Imported", result: O.some(result) })))
      // The step's read, as the page mounts it while the Result step is the one drawn.
      t.registry.mount(resultAnswerOf(id))
      yield* readsAnswer
      const html = yield* drawn(t.registry)
      expect(html).toContain("THE RESULT")
    })
  )

  it.effect(
    "keeps the step drawn, the same one, when a later read fails, also while it is asked once more",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
      const t = yield* world(pageStart)
      yield* readsAnswer
      const before = yield* drawn(t.registry)
      expect([says(before), inStepBox(before)]).toEqual([["THE REVIEW"], true])
      t.server.current = { ...t.server.current, answer: down }
      importViewOf(id).askAgain(t.registry, O.none())
      yield* readsAnswer
      const after = yield* drawn(t.registry)
      expect([says(after), inStepBox(after)]).toEqual([[line, "THE REVIEW"], true])
      importViewOf(id).askAgain(t.registry, O.none())
      const asking = yield* drawn(t.registry)
      expect(says(asking)).toEqual([line, "THE REVIEW"])
      yield* readsAnswer
      t.server.current = { ...t.server.current, answer: Effect.succeed(viewAt({ id, change: 5, result: O.none() })) }
      importViewOf(id).askAgain(t.registry, O.none())
      yield* readsAnswer
      const back = yield* drawn(t.registry)
      expect(says(back)).toEqual(["THE REVIEW"])
    })
  )

  it.effect(
    "draws nothing from before for an import found gone, also while it is asked once more",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
      const t = yield* world(pageStart)
      yield* readsAnswer
      t.server.current = { ...t.server.current, answer: notFound }
      importViewOf(id).askAgain(t.registry, O.none())
      yield* readsAnswer
      const found = yield* drawn(t.registry)
      expect(says(found)).toEqual([gone])
      importViewOf(id).askAgain(t.registry, O.none())
      expect(t.registry.get(importViewOf(id)).waiting).toBe(true)
      const asking = yield* drawn(t.registry)
      expect(says(asking)).toEqual([gone])
    })
  )

  it.effect(
    "says a first read that failed in the step's place",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
      const t = yield* world(down)
      yield* readsAnswer
      const html = yield* drawn(t.registry)
      expect(says(html)).toEqual([couldNot])
    })
  )

  it.effect(
    "offers to read a first read that failed again, says when it is read by itself, and does so",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
      const t = yield* world(unreachable)
      t.registry.mount(readAgainWhenBackOf(id))
      yield* readsAnswer
      const html = yield* drawn(t.registry)
      expect(says(html)).toEqual([couldNot])
      const offers = A.filter(
        ["Read it now", "It is read again by itself every half minute", "Choose a file"],
        (words) => Str.includes(words)(html)
      )
      expect(offers).toHaveLength(3)
      const reads = t.server.current.reads
      t.server.current = { ...t.server.current, answer: pageStart }
      // Nothing else is answered meanwhile: not before the half minute, and then without a press.
      yield* TestClock.adjust("29 seconds")
      expect(t.server.current.reads).toBe(reads)
      yield* TestClock.adjust("2 seconds")
      yield* readsAnswer
      const back = yield* drawn(t.registry)
      expect([says(back), t.server.current.reads]).toEqual([["THE REVIEW"], reads + 1])
    })
  )

  it.effect(
    "says above the skeleton that a press made before the page was loaded again is being checked",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
      yield* tabKeepsPress
      const t = yield* world(Effect.never)
      yield* readsAnswer
      const html = yield* drawn(t.registry)
      const notice = "You pressed Import just before this page was loaded again."
      expect([Str.includes(notice)(html), says(html)]).toEqual([true, []])
    })
  )

  it.effect(
    "says it above an import that could not be read, and not of one found gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
      yield* tabKeepsPress
      const t = yield* world(unreachable)
      t.registry.mount(followPressOf(id))
      yield* readsAnswer
      const refused = yield* drawn(t.registry)
      expect([pressSaid(refused), says(refused)]).toEqual([["just before"], [couldNot]])
      t.server.current = { ...t.server.current, answer: notFound }
      importViewOf(id).askAgain(t.registry, O.none())
      yield* readsAnswer
      const removed = yield* drawn(t.registry)
      expect([pressSaid(removed), says(removed)]).toEqual([[], [gone]])
    })
  )

  it.effect(
    "takes back that the app has no record of a press when it is recorded after all, and draws the Result",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
      yield* tabKeepsPress
      const t = yield* world(pageStart)
      t.registry.mount(followPressOf(id))
      yield* readsAnswer
      yield* TestClock.adjust("39 seconds")
      const unknown = yield* drawn(t.registry)
      expect([pressSaid(unknown), says(unknown)]).toEqual([["has not gone through so far"], ["THE REVIEW"]])
      MutableRef.set(t.press, Effect.succeed("Sent"))
      yield* TestClock.adjust("31 seconds")
      const sent = yield* drawn(t.registry)
      expect([pressSaid(sent), says(sent)]).toEqual([["on Import arrived"], ["THE REVIEW"]])
      t.server.current = {
        ...t.server.current,
        answer: Effect.succeed(viewAt({ id, change: 5, status: "Imported", result: O.some(result) }))
      }
      MutableRef.set(t.press, Effect.succeed("Recorded"))
      yield* TestClock.adjust("31 seconds")
      yield* readsAnswer
      // The step's read, as the page mounts it while the Result step is the one drawn.
      t.registry.mount(resultAnswerOf(id))
      yield* readsAnswer
      const html = yield* drawn(t.registry)
      expect([pressSaid(html), Str.includes("THE RESULT")(html)]).toEqual([[], true])
    })
  )

  it.effect(
    "offers nothing to read again for an import found gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
      const t = yield* world(notFound)
      yield* readsAnswer
      const html = yield* drawn(t.registry)
      expect([says(html), Str.includes("Read it now")(html)]).toEqual([[gone], false])
    })
  )

  it.effect(
    "a second page learns of a removal from the status watch without another import request",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const owner = yield* Effect.fromOption(memberOf({ ...memberStart, id: "mem_ana", account: "Ana" }))
      const reader = yield* Effect.fromOption(memberOf({ ...memberStart, id: "mem_dana", account: "mem_dana" }))
      const model = yield* modelWorld({ importId: id, table: emptyTable, owner, members: [owner, reader] })
      const client = yield* model.memberAs(reader)
      const opened = yield* pageStart
      const card = lineAt({ id, fileName: opened.fileName, change: pressOf(opened.press).seen })
      const commands: Array<string> = []
      const sender = yield* registryOnTestClock({
        ...registryStart,
        endpoints: {
          imports: {
            open: () =>
              Effect.sync(() =>
                OpenImports.make({ imports: A.isReadonlyArrayEmpty(commands) ? [card] : [], older: 0 })
              ),
            remove: ({ params, payload }) =>
              model.server
                .RemoveImport({ importId: params.id, seen: payload.seen }, { commandId: payload.commandId })
                .pipe(
                  Effect.map(() => {
                    commands.push(payload.commandId)
                  })
                )
          }
        }
      })
      sender.mount(openImports)
      const remove = removeImportOf(id)
      sender.mount(remove)
      const page = yield* pageWith({ first: pageStart, client })
      page.registry.mount(followRemovalOf(id))
      page.registry.mount(readAgainWhenBackOf(id))
      yield* readsAnswer
      const before = yield* drawn(page.registry)
      expect(says(before)).toEqual(["THE REVIEW"])
      const breadcrumb = () =>
        page.registry.get(importPageViewOf(id)).pipe(
          AsyncResult.value,
          O.map((view) => view.fileName)
        )
      expect(breadcrumb()).toEqual(O.some("items.csv"))
      const reads = page.server.current.reads

      const initial = yield* AtomRegistry.getResult(page.registry, importMatching.shown(id))
      expect(State.guards.Open(initial.state)).toBe(true)
      const listed = yield* AtomRegistry.getResult(sender, openImports)
      expect(listed.imports).toEqual([card])
      // The sender is on Upload. Leave the other registry's Review address in place when its screen is drawn.
      const reviewAddress = window.location.search
      yield* Effect.acquireUseRelease(
        Effect.sync(() => {
          window.location.search = ""
          sender.set(remove, card)
        }),
        () => AtomRegistry.getResult(sender, remove, { suspendOnWaiting: true }),
        () =>
          Effect.sync(() => {
            window.location.search = reviewAddress
          })
      )
      yield* model.drain
      yield* readsAnswer
      const after = yield* drawn(page.registry)
      expect(says(after)).toEqual([gone])
      expect(breadcrumb()).toEqual(O.none())
      expect(page.server.current.reads).toBe(reads)
      const remaining = yield* AtomRegistry.getResult(sender, openImports)
      expect(remaining.imports).toEqual([])
      const entries = yield* client.ImportStatus.list(id, { atLeast: [] })
      expect(commands).toHaveLength(1)
      const removals = A.filter(entries.entries, ({ event }) => ImportRemoved.Event.is(event))
      expect(A.map(removals, ({ envelope }) => envelope.commandId)).toEqual(commands)
    })
  )

  it.effect(
    "follows the import being removed, and what could not be read being read again, on any of its steps",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
      const t = yield* world(pageStart)
      yield* readsAnswer
      yield* drawn(t.registry)
      const follows = (atom: Atom.Atom<unknown>) => A.some(mounted.mock.calls, ([one]) => one === atom)
      expect([follows(followRemovalOf(id)), follows(readAgainWhenBackOf(id))]).toEqual([true, true])
      // Found gone too: there is no step then, and the page still follows it.
      t.server.current = { ...t.server.current, answer: notFound }
      importViewOf(id).askAgain(t.registry, O.none())
      yield* readsAnswer
      yield* drawn(t.registry)
      expect(follows(followRemovalOf(id))).toBe(true)
    })
  )

  it.effect(
    "reads what could not be read again by itself: online, or once the server has answered anything",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world(pageStart)
      t.registry.mount(readAgainWhenBackOf(id))
      yield* readsAnswer
      for (const back of [() => window.dispatchEvent(new Event("online")), () => serverAnswered(200)]) {
        t.server.current = { ...t.server.current, answer: down }
        importViewOf(id).askAgain(t.registry, O.none())
        yield* readsAnswer
        expect(AsyncResult.isFailure(t.registry.get(importViewOf(id)))).toBe(true)
        t.server.current = {
          ...t.server.current,
          answer: Effect.succeed(viewAt({ id, change: 5, result: O.none() }))
        }
        back()
        yield* readsAnswer
        expect(AsyncResult.isSuccess(t.registry.get(importViewOf(id)))).toBe(true)
      }
    })
  )

  it.effect(
    "reads an answer the connection broke off again by itself, the import's own and its rows', and says so",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
      const t = yield* world(brokenOff)
      t.rows.current = brokenOff
      t.registry.mount(readAgainWhenBackOf(id))
      // The first try and the two quick ones after it.
      yield* readsAnswer
      yield* TestClock.adjust("2100 millis")
      yield* readsAnswer
      yield* TestClock.adjust("2100 millis")
      yield* readsAnswer
      const failed = yield* drawn(t.registry)
      expect([says(failed), Str.includes("It is read again by itself every half minute")(failed)]).toEqual([
        [couldNot],
        true
      ])
      expect(t.server.current.reads).toBe(3)
      t.server.current = { ...t.server.current, answer: pageStart }
      t.rows.current = Effect.succeed(emptyTable)
      yield* TestClock.adjust("31 seconds")
      yield* readsAnswer
      const back = yield* drawn(t.registry)
      expect(says(back)).toEqual(["THE REVIEW"])
    })
  )

  it.effect(
    "says that the review's answer could not be read after two more tries, and asks again when the person does or the browser is online",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const t = yield* reviewWorld
      t.answers.current = () => Effect.fail(unread)
      yield* reviewDrawn(t)
      // The first try, then the two more: the skeleton stays, and nothing is said yet.
      const first = yield* saidAndAsked(t)
      expect(first).toEqual({ said: ["THE REVIEW"], asked: 1 })
      yield* TestClock.adjust("2 seconds")
      const second = yield* saidAndAsked(t)
      expect(second).toEqual({ said: ["THE REVIEW"], asked: 2 })
      yield* TestClock.adjust("2 seconds")
      const said = yield* drawn(t.registry)
      expect([says(said), t.asked.current]).toEqual([[couldNot], 3])
      expect(said).toContain("Reload the page and try again.")
      expect(said).not.toContain("It is read again by itself")
      serverAnswered(200)
      yield* TestClock.adjust("5 minutes")
      expect(t.asked.current).toBe(3)
      t.registry.set(readAgain, id)
      yield* settle
      const pressed = yield* saidAndAsked(t)
      expect(pressed).toEqual({ said: [couldNot], asked: 4 })
      yield* TestClock.adjust("5 minutes")
      expect(t.asked.current).toBe(4)
      window.dispatchEvent(new Event("online"))
      yield* settle
      expect(t.asked.current).toBe(5)
    })
  )

  it.effect(
    "says nothing of an answer cut off once: the next one opens the review",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const t = yield* reviewWorld
      t.answers.current = (whole) => (t.asked.current === 1 ? Effect.fail(unread) : whole)
      yield* reviewDrawn(t)
      const cutOnce = yield* drawn(t.registry)
      expect(says(cutOnce)).toEqual(["THE REVIEW"])
      yield* TestClock.adjust("2 seconds")
      yield* reviewRead(t)
      const cut = yield* saidAndAsked(t)
      expect(cut).toEqual({ said: ["THE REVIEW"], asked: 2 })
      yield* TestClock.adjust("5 minutes")
      expect(t.asked.current).toBe(2)
    })
  )

  it.effect(
    "says that an import is not here any more when the review finds none and the import's own read agrees",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const t = yield* reviewWorld
      t.answers.current = () => Effect.fail(noSuchImport)
      yield* readsAnswer
      const before = t.server.current.reads
      t.server.current = { ...t.server.current, answer: notFound }
      yield* reviewDrawn(t)
      yield* readsAnswer
      const said = yield* saidAndAsked(t)
      expect([said, t.server.current.reads - before]).toEqual([{ said: [gone], asked: 1 }, 1])
    })
  )

  it.effect(
    "says that the review could not be opened when it finds no import and the import's own read still does",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const t = yield* reviewWorld
      t.answers.current = () => Effect.fail(noSuchImport)
      yield* readsAnswer
      const before = t.server.current.reads
      t.registry.mount(importReviewSaidOf(id))
      yield* settle
      // Asked for, and not answered yet: the skeleton stays.
      const asking = yield* saidAndAsked(t)
      expect(asking).toEqual({ said: ["THE REVIEW"], asked: 1 })
      yield* readsAnswer
      const said = yield* saidAndAsked(t)
      expect([said, t.server.current.reads - before]).toEqual([{ said: [couldNot], asked: 1 }, 1])
      // Once for each such answer, and never by itself.
      yield* TestClock.adjust("5 minutes")
      expect([t.asked.current, t.server.current.reads - before]).toEqual([1, 1])
      t.registry.set(readAgain, id)
      yield* settle
      // The second answer is the same as the first, and is checked for itself: nothing is said until it was.
      const askingAgain = yield* saidAndAsked(t)
      expect(askingAgain).toEqual({ said: ["THE REVIEW"], asked: 2 })
      yield* readsAnswer
      const pressed = yield* saidAndAsked(t)
      expect([pressed, t.server.current.reads - before]).toEqual([{ said: [couldNot], asked: 2 }, 2])
    })
  )

  it.effect(
    "says only that the import could not be read again while the read made for a review that finds none fails",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const t = yield* reviewWorld
      t.answers.current = () => Effect.fail(noSuchImport)
      t.registry.mount(readAgainWhenBackOf(id))
      yield* readsAnswer
      t.server.current = { ...t.server.current, answer: unreachable }
      yield* reviewDrawn(t)
      yield* readsAnswer
      const failed = yield* saidAndAsked(t)
      expect(failed).toEqual({ said: [line, "THE REVIEW"], asked: 1 })
      t.server.current = { ...t.server.current, answer: notFound }
      yield* TestClock.adjust("31 seconds")
      yield* readsAnswer
      const said = yield* saidAndAsked(t)
      expect(said).toEqual({ said: [gone], asked: 1 })
    })
  )

  it.effect(
    "says that the storage could not be reached for the review, and reads it again by itself",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const t = yield* reviewWorld
      t.answers.current = (whole) =>
        t.asked.current === 1 ? Effect.fail(StorageUnavailable.make({ during: "Read" })) : whole
      yield* reviewDrawn(t)
      const failed = yield* drawn(t.registry)
      expect([says(failed), Str.includes("It is read again by itself")(failed)]).toEqual([[couldNot], true])
      yield* TestClock.adjust("30 seconds")
      yield* reviewRead(t)
      const back = yield* saidAndAsked(t)
      expect(back).toEqual({ said: ["THE REVIEW"], asked: 2 })
    })
  )

  it.effect(
    "keeps a review that was read on the screen, with the line above it, when it cannot be read again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const t = yield* reviewWorld
      yield* reviewDrawn(t)
      yield* reviewRead(t)
      t.answers.current = () => Effect.fail(unread)
      t.registry.refresh(importReviewOf(id))
      yield* settle
      const again = yield* drawn(t.registry)
      expect(says(again)).toEqual(["THE REVIEW"])
      yield* TestClock.adjust("4 seconds")
      const said = yield* drawn(t.registry)
      expect([says(said), inStepBox(said)]).toEqual([[line, "THE REVIEW"], true])
    })
  )

  it.effect(
    "reads the import again when the person asks, and only what could not be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world(down)
      yield* readsAnswer
      const failed = [AsyncResult.isFailure(t.registry.get(importViewOf(id))), t.server.current.reads]
      t.server.current = { ...t.server.current, answer: Effect.succeed(viewAt({ id, change: 5, result: O.none() })) }
      t.registry.set(readAgain, id)
      yield* readsAnswer
      const after = [AsyncResult.isSuccess(t.registry.get(importViewOf(id))), t.server.current.reads]
      t.registry.set(readAgain, id)
      yield* readsAnswer
      expect([failed, after, t.server.current.reads]).toEqual([
        [true, failed[1]],
        [true, Number(failed[1]) + 1],
        Number(failed[1]) + 1
      ])
    })
  )
})
