/**
 * The Review step's confirm, wired to the import's read and to the server, without the screen: the one request a press
 * sends (the revision the screen holds and nothing else), what holds the button back when the server does not make it,
 * and what a made confirm does.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { vi } from "vitest"

import type { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { AcceptsTakenBack, AlreadyImported, DraftMoved } from "@inventory/catalog-contract/Import/Import.rejection"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { HeldBack } from "@inventory/catalog-web/Draft/values/HeldBack.value"
import { importViewOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import {
  confirmHeldBackOf,
  confirmOnScreenOf,
  confirmingOf,
  pressConfirmOf
} from "@inventory/catalog-web/Review/ReviewConfirm.atoms"
import { settle, testTime } from "@inventory/client/TestWorld"
import type { Member } from "@inventory/kernel/Member"

import { importNo, registryOnTime, registryStart, viewAt } from "../support/catalog.ts"
import { memberOf, memberStart } from "../support/session.ts"

// The page: where the person is taken, and what is said to them.
const page = vi.hoisted(() => {
  const state = { went: Array<string>(), said: Array<string>() }
  Object.assign(globalThis, {
    window: {
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      location: { pathname: "/", search: "" },
      history: {
        pushState: (_state: unknown, _title: string, to: string) => state.went.push(to),
        replaceState: () => undefined
      }
    }
  })
  return state
})
const toastModule = vi.hoisted(() => ({
  toast: Object.assign(
    (title: string) => {
      page.said.push(title)
      return "1"
    },
    {
      dismiss: () => undefined,
      success: () => "1",
      loading: () => "1",
      error: (title: string) => {
        page.said.push(title)
        return "1"
      }
    }
  ),
  Toaster: () => null
}))
vi.mock("@inventory/ui/components/toast", () => toastModule)
// The client's own toasts (`Toast.browser.ts`) come from ui-sdk's module: they reach the same stub.
vi.mock("@ui-sdk/react/toast", () => ({ toast: toastModule.toast }))

/** What the server refuses a confirm with. */
type Refusal = DraftMoved | AcceptsTakenBack | AlreadyImported

const dana = memberOf({ ...memberStart, account: "mem_dana", id: "mem_dana" })

/** What a test holds of its world: the registry, the requests the server was sent, and the person's moves. */
interface World {
  readonly registry: AtomRegistry.AtomRegistry
  readonly atRevision: (parts: Partial<ImportView> & { readonly revision: number }) => ImportView
  readonly gets: ReadonlyArray<Deferred.Deferred<ImportView>>
  readonly confirms: ReadonlyArray<{
    readonly payload: ConfirmRequest
    readonly answer: Deferred.Deferred<ImportView, Refusal>
    readonly keptAlive: boolean
  }>
  /** Who is signed in is asked again. */
  readonly asking: () => void
  /** And answered: nobody. */
  readonly signedOut: () => void
  readonly sent: () => ReadonlyArray<Pick<ConfirmRequest, "revision" | "madeOn" | "set" | "clear">>
  readonly press: () => void
  readonly confirming: () => boolean
  readonly heldBack: () => O.Option<HeldBack>
}

/**
 * A server for one import, with Dana signed in, on the clock of the `it.effect` test that asks for it: every request
 * answers only when the test says so, and is kept as it was sent. The Review step is drawn (`confirmOnScreenOf`
 * mounted) on the import at revision 10.
 */
const world = Effect.fnUntraced(function* (id: ImportId): Effect.fn.Return<World, never, Scope.Scope> {
  const time = yield* testTime
  const signedIn = Atom.make<O.Option<Member>>(dana).pipe(Atom.keepAlive)
  // True while who is signed in is being asked again: a press waits for the answer.
  const asked = Atom.make(false).pipe(Atom.keepAlive)
  const gets: Array<Deferred.Deferred<ImportView>> = []
  const confirms: Array<{
    readonly payload: ConfirmRequest
    readonly answer: Deferred.Deferred<ImportView, Refusal>
    readonly keptAlive: boolean
  }> = []
  const registry = yield* registryOnTime({
    ...registryStart,
    time,
    signedIn: O.some(signedIn),
    asked: O.some(asked),
    endpoints: {
      imports: {
        get: () => {
          const answer = Deferred.makeUnsafe<ImportView>()
          gets.push(answer)
          return Deferred.await(answer)
        },
        commit: (request: { readonly payload: ConfirmRequest }) =>
          FetchHttpClient.RequestInit.pipe(
            Effect.serviceOption,
            Effect.flatMap((init) => {
              const answer = Deferred.makeUnsafe<ImportView, Refusal>()
              const keptAlive = O.exists(init, (given) => given.keepalive === true)
              confirms.push({ payload: request.payload, answer, keptAlive })
              return Deferred.await(answer)
            })
          )
      }
    }
  })
  const atRevision = (parts: Partial<ImportView> & { readonly revision: number }) => viewAt({ id, ...parts })
  registry.set(importViewOf(id), atRevision({ revision: 10 }))
  registry.mount(confirmOnScreenOf(id))
  registry.mount(confirmHeldBackOf(id))
  page.went.length = 0
  page.said.length = 0
  return {
    registry,
    atRevision,
    gets,
    confirms,
    asking: () => registry.set(asked, true),
    signedOut: () => {
      registry.set(signedIn, O.none())
      registry.set(asked, false)
    },
    sent: () => A.map(confirms, ({ payload: { revision, madeOn, set, clear } }) => ({ revision, madeOn, set, clear })),
    press: () => registry.set(pressConfirmOf(id), undefined),
    confirming: () => registry.get(confirmingOf(id)),
    heldBack: () => registry.get(confirmHeldBackOf(id))
  }
})

describe("the review's confirm", () => {
  it.effect(
    "names the revision the screen holds and carries nothing else, as a new press, kept past the page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const t = yield* world(importNo(61))
      t.press()
      yield* settle
      expect([t.sent(), t.confirming()]).toEqual([[{ revision: 10, madeOn: {}, set: {}, clear: [] }], true])
      const first = yield* Effect.fromOption(A.head(t.confirms))
      expect([ConfirmId.is(first.payload.commandId), first.payload.seen, first.payload.shown]).toEqual([true, 0, ""])
      expect(first.keptAlive).toBe(true)
      // Pressed again while it is out: nothing more goes.
      t.press()
      yield* settle
      expect(t.confirms.length).toBe(1)
    })
  )

  it.effect(
    "made, puts the result in place and takes the person to it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const id = importNo(62)
      const t = yield* world(id)
      t.press()
      yield* settle
      const first = yield* Effect.fromOption(A.head(t.confirms))
      yield* Deferred.succeed(first.answer, t.atRevision({ revision: 11 }))
      yield* settle
      const held = yield* Effect.fromOption(importViewOf(id).peek(t.registry))
      expect([held.revision, t.confirming(), page.went]).toEqual([11, false, [`/?import=${id}&step=result`]])
    })
  )

  it.effect(
    "refused because the import moved on is held back, said above the review, until the newer picture is read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const t = yield* world(importNo(63))
      t.press()
      yield* settle
      const asked = t.gets.length
      const first = yield* Effect.fromOption(A.head(t.confirms))
      yield* Deferred.fail(
        first.answer,
        DraftMoved.make({ detail: ReviewFailure.cases.MovedConfirm.make({}), revision: 11 })
      )
      yield* settle
      expect([t.confirming(), t.heldBack(), page.said, page.went]).toEqual([
        true,
        O.some({ read: false, apart: 0, accepts: [], said: O.none() }),
        [],
        []
      ])
      expect(t.gets.length).toBe(asked + 1)
      // Pressed while the newer picture is read: the button waits.
      t.press()
      yield* settle
      expect(t.confirms.length).toBe(1)
      const newer = yield* Effect.fromOption(A.last(t.gets))
      yield* Deferred.succeed(newer, t.atRevision({ revision: 11 }))
      yield* settle
      expect([t.confirming(), t.heldBack()]).toEqual([
        false,
        O.some({ read: true, apart: 0, accepts: [], said: O.none() })
      ])
      // Confirmed again on the newer revision: the words above the review go.
      t.press()
      yield* settle
      expect([O.map(A.last(t.sent()), (sent) => sent.revision), t.heldBack()]).toEqual([O.some(11), O.none()])
    })
  )

  it.effect(
    "refused at the revision it named, because a stored item changed, says the server's words and waits for nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const t = yield* world(importNo(64))
      t.press()
      yield* settle
      const first = yield* Effect.fromOption(A.head(t.confirms))
      const refusal = DraftMoved.make({
        detail: ReviewFailure.cases.ChangedItem.make({ sku: "SHH-9574", name: "Oak Foam Insert, edited" }),
        revision: 10
      })
      yield* Deferred.fail(first.answer, refusal)
      yield* settle
      expect([t.confirming(), t.heldBack()]).toEqual([
        false,
        O.some({ read: true, apart: 0, accepts: [], said: O.some(refusal.reason) })
      ])
    })
  )

  it.effect(
    "refused because accepts were taken back names them, holds the confirm back, and asks for the import again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const t = yield* world(importNo(65))
      t.press()
      yield* settle
      const asked = t.gets.length
      const first = yield* Effect.fromOption(A.head(t.confirms))
      const accepts = [StaleAccept.make({ rowId: "row-4", field: "uom", kind: "Accept" }, { disableChecks: true })]
      yield* Deferred.fail(first.answer, AcceptsTakenBack.make({ accepts }))
      yield* settle
      expect([t.confirming(), t.heldBack(), page.said.length, t.gets.length]).toEqual([
        false,
        O.some({ read: true, apart: 0, accepts, said: O.none() }),
        1,
        asked + 1
      ])
    })
  )

  it.effect(
    "refused for another reason is said, and the button is free again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const t = yield* world(importNo(66))
      t.press()
      yield* settle
      const first = yield* Effect.fromOption(A.head(t.confirms))
      yield* Deferred.fail(
        first.answer,
        AlreadyImported.make({ detail: ReviewFailure.cases.AlreadyImported.make({ fileName: "items.csv" }) })
      )
      yield* settle
      expect([t.confirming(), t.heldBack(), page.said.length, page.went]).toEqual([false, O.none(), 1, []])
    })
  )

  it.effect(
    "pressed while who is signed in is asked, and answered signed out, sends nothing and says so",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world(importNo(67))
      t.asking()
      t.press()
      yield* settle
      expect([t.confirms.length, t.confirming()]).toEqual([0, true])
      t.signedOut()
      yield* settle
      expect([t.confirms.length, t.confirming(), page.said]).toEqual([0, false, ["Not imported: you are signed out"]])
    })
  )
})
