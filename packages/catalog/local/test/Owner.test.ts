/**
 * Tabs ask the one worker that holds the lock, over real channels. Only that worker uses the network: it reads when the
 * server offers the feed, and sends a draft when it was told for whom and the person shared it.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import * as Ref from "effect/Ref"
import * as TestClock from "effect/testing/TestClock"

import type { Source } from "@inventory/catalog-local/Draft"
import { Command, Reply, SharingCommand } from "@inventory/catalog-local/Draft"

import { memberHeader, uploadsPath } from "../src/internal/draftDeliveryHttp.ts"
import { itemMessage, markerMessage, stored, until, upToDate } from "./feedServer.ts"
import type { Failure, Services, Tab } from "./ownedTabs.ts"
import { compare, denied, isVerified, memory, oak, open, running } from "./ownedTabs.ts"
import { draftSource } from "./savedDraft.ts"

it.layer(open(memory))("The feed offered", (it) => {
  it.effect(
    "answers a second tab from the owner's copy, and nobody once access is gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
      const { access, first, second, server } = yield* running({ feed: true })
      const request = yield* server.next
      const early = yield* first.ask(compare)
      expect(Reply.guards.Compared(early)).toBe(true)
      expect(early).toMatchObject({ coverage: { kind: "Never" }, items: [] })
      const fields = stored([oak, "12.5"])
      const marker = yield* markerMessage({ items: [fields], position: 2 })
      request.answer({ messages: [itemMessage({ fields }), marker, upToDate], offset: "1_0" })
      yield* server.next
      yield* until({ look: first.ask(compare), wanted: isVerified })
      const replies = yield* Effect.forEach([first, second], (tab) => tab.ask(compare), { concurrency: 1 })
      for (const reply of replies)
        expect(reply).toMatchObject({ coverage: { kind: "Verified" }, items: [{ sku: oak }] })
      // Both tabs were answered while one request, the owner's, stayed open.
      const others = yield* Queue.size(server.asked)
      expect(others).toBe(0)
      yield* Ref.set(access, Effect.fail(denied))
      const refused = yield* second.ask(compare)
      expect(Reply.guards.Failed(refused)).toBe(true)
    })
  )
})

it.layer(open(memory))("The feed not offered", (it) => {
  it.effect(
    "makes no request at all and keeps the draft as before",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
      const { first, second, server } = yield* running({})
      const source = yield* draftSource
      const staged = yield* first.ask(Command.cases.Stage.make({ source }))
      expect(Reply.guards.Saved(staged)).toBe(true)
      for (const _ of A.range(1, 5)) {
        yield* TestClock.adjust("1 minute")
        const seen = yield* second.ask(Command.cases.Read.make({}))
        expect(seen).toMatchObject({ draft: { value: { revision: 0 } } })
      }
      const found = yield* second.ask(compare)
      expect(found).toMatchObject({ coverage: { kind: "Never" }, items: [] })
      const request = yield* Queue.poll(server.asked)
      assertNone(request)
      expect(MutableRef.get(server.heads)).toBe(0)
    })
  )
})

const share = ({ id }: Source) => SharingCommand.cases.Share.make({ id })

/** Five minutes in which a second tab reads the draft, and whatever would be sent has time to go. */
const waits = Effect.fnUntraced(function* (tab: Tab): Effect.fn.Return<void, Failure, Services> {
  for (const _ of A.range(1, 5)) {
    yield* TestClock.adjust("1 minute")
    const seen = yield* tab.ask(Command.cases.Read.make({}))
    expect(Reply.guards.Saved(seen)).toBe(true)
  }
})

it.layer(open(memory))("Sharing not offered", (it) => {
  // Breaks when the worker sends for a page that did not say whose drafts it may send.
  it.effect(
    "sends nothing of a draft that is shared",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
      const { first, second, server } = yield* running({})
      const source = yield* draftSource
      yield* first.ask(Command.cases.Stage.make({ source }))
      const answer = yield* first.ask(share(source))
      expect(answer).toMatchObject({ sharing: { value: { sharing: { state: { kind: "Uploading" } } } } })
      yield* waits(second)
      const request = yield* Queue.poll(server.asked)
      assertNone(request)
    })
  )
})

it.layer(open(memory))("Sharing offered", (it) => {
  // Breaks when a draft goes out before the person shared it, when a tab has to wait for the server to answer a
  // delivery, or when the tabs are not told that it paused.
  it.effect(
    "sends only what is shared, answers tabs meanwhile and tells them of a pause",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
      const { delivered, first, second, server } = yield* running({ sharesAs: O.some("ana/org_prairie") })
      const source = yield* draftSource
      yield* first.ask(Command.cases.Stage.make({ source }))
      yield* waits(second)
      const early = yield* Queue.poll(server.asked)
      assertNone(early)
      yield* first.ask(share(source))
      const { refuse, request, url } = yield* server.next
      expect(request.method).toBe("POST")
      expect(url.pathname).toBe(uploadsPath)
      expect(request.headers.get(memberHeader)).toBe("ana/org_prairie")
      const meanwhile = yield* second.ask(Command.cases.Read.make({}))
      expect(meanwhile).toMatchObject({ sharing: { value: { sharing: { paused: false } } } })
      refuse(403)
      const told = yield* Queue.take(delivered).pipe(Effect.repeat({ until: ({ sharing }) => sharing.paused }))
      expect(told.draftId).toBe(source.id)
      yield* waits(second)
      const again = yield* Queue.poll(server.asked)
      assertNone(again)
    })
  )
})
