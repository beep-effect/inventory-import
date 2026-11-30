/**
 * Two edits of one item in flight, the second answered first: the screen shows both at once, ends with both after the
 * server has answered, and reads the item again once, not twice (goals/atoms/PLAN.md, "two writes in flight"). A
 * refused edit is taken back the moment it is refused while the other keeps showing (Benjamin: "Take it back at
 * once"), and the screen ends at the server's word; two refused edits end where the screen started, unread.
 *
 * On the test's clock (`./TestWorld.fixture`): the server answers when the test says so, and what a write starts runs
 * with time standing still (`settle`). One test crosses a time a library reads from the wall clock: the registry's
 * idle sweep (`setTimeout` and `Date.now()` in `effect/reactivity/AtomRegistry.ts`), which lets the write of a row that
 * left the screen go. It fakes that clock with vi for its own run (`libraryClockFaked`) and moves it by hand.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type { Scope } from "effect/Scope"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { makeApiAtoms } from "@inventory/client/Api"
import { provideMember } from "@inventory/client/MemberAtoms"
import { optimisticChange, optimisticWrite, shown } from "@inventory/client/OptimisticAtoms"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { DisplayName } from "@inventory/kernel/Text"

import { libraryClockFaked, libraryTimePasses, registryOnTestClock, settle } from "./TestWorld.fixture"
import { assertedValue } from "./support"

type Item = { readonly name: string; readonly unit: string }
type Edit = Partial<Item>

class Refused extends S.TaggedError<Refused, { readonly brand: unique symbol }>()("Refused", {}) {}

/** A server that holds one item and answers each edit only when the test says so. */
interface ServerShape {
  /** The one item, as it is held now. */
  readonly read: Effect.Effect<Item>
  /** One edit, answered only when the test says so. */
  readonly edit: (edit: Edit) => Effect.Effect<Item, Refused>
}
class Server extends Context.Service<Server, ServerShape>()("@inventory/client/test/Optimistic.atoms.test/Server") {}

const memberOf = (organization: string) =>
  O.some(
    Member.make({
      id: MemberId.make("mem_dana"),
      name: DisplayName.make("Dana Whitfield"),
      role: "admin",
      organizationId: OrganizationId.make(organization),
      organizationName: DisplayName.make(organization)
    })
  )

const worldStart = { idleTTL: O.none<number>(), readAgainAfterRefusal: false }
/** One item on screen and the write that edits it, in a registry on the test's clock. */
interface World {
  /** The item as the screen shows it, and whether a write is still out. */
  readonly seen: () => { readonly item: Item; readonly waiting: boolean }
  /** The person saves an edit. */
  readonly press: (input: Edit) => void
  /** The server answers the `n`th edit it was sent. */
  readonly answer: (n: number) => Effect.Effect<boolean>
  /** The server refuses the `n`th edit it was sent. */
  readonly refuse: (n: number) => Effect.Effect<boolean>
  /** The row that holds the write leaves the screen. */
  readonly leave: () => void
  /** The write's own result, as the row's Save button reads it. */
  readonly write: () => { readonly waiting: boolean; readonly tag: string }
  /** The person switches to another organization. */
  readonly switchTo: (organization: string) => void
  /** The reads the server answered. */
  readonly reads: () => number
  /** The item as the server holds it. */
  readonly stored: () => Item
}
const world = Effect.fnUntraced(function* (overrides: Partial<typeof worldStart>): Effect.fn.Return<World> {
  const options = { ...worldStart, ...overrides }
  let item: Item = { name: "Bolt", unit: "each" }
  let reads = 0
  const signedIn = Atom.make(memberOf("org_prairie"))
  const answers: Array<Deferred.Deferred<void, Refused>> = []
  const layer = Layer.sync(Server, () => {
    const read: ServerShape["read"] = Effect.sync(() => {
      reads++
      return item
    })
    const edit: ServerShape["edit"] = Effect.fnUntraced(function* (edit: Edit): Effect.fn.Return<Item, Refused> {
      const answer = Deferred.makeUnsafe<void, Refused>()
      answers.push(answer)
      yield* Deferred.await(answer)
      item = { ...item, ...edit }
      return item
    })
    return Server.of({ read, edit })
  })
  const api = makeApiAtoms(Server)
  const itemShown = shown(api.query((server) => server.read, { keep: "unwatched", reactivityKeys: O.none() }))
  const edit = optimisticWrite({
    settled: O.none(),
    send: (input: Edit) => api.send((server) => server.edit(input)),
    changes: [optimisticChange(itemShown, (now: Item, input: Edit) => ({ ...now, ...input }))],
    failed: () => "The item was not saved.",
    onRefused: () => true,
    readAgainAfterRefusal: options.readAgainAfterRefusal
  })
  const registry = yield* registryOnTestClock({
    api: layer,
    initialValues: [provideMember(signedIn)],
    idleTTL: options.idleTTL
  })
  registry.mount(itemShown)
  // The row that holds the write: let go when the row leaves the screen.
  const leave = registry.mount(edit)
  const seen = () => {
    const result = registry.get(itemShown)
    return { item: result.pipe(AsyncResult.value, assertedValue), waiting: result.waiting }
  }
  const press = (input: Edit) => registry.set(edit, input)
  const answer = (n: number) => {
    const answer = answers[n]
    assertDefined(answer)
    return Deferred.succeed(answer, undefined)
  }
  const refuse = (n: number) => {
    const answer = answers[n]
    assertDefined(answer)
    return Deferred.fail(answer, Refused.make({}))
  }
  /** The write's own result, as the row's Save button reads it: busy while a press is out, then the answer. */
  const write = () => {
    const result = registry.get(edit)
    return { waiting: result.waiting, tag: result._tag }
  }
  /** The person switches to another organization: the session now acts for it. */
  const switchTo = (organization: string) => registry.set(signedIn, memberOf(organization))
  return { seen, press, answer, refuse, leave, write, switchTo, reads: () => reads, stored: () => item }
})

describe("two optimistic edits in flight", () => {
  it.effect(
    "shows both at once and ends with both, read again once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const t = yield* world({})
      yield* settle
      t.press({ name: "Hex bolt" })
      t.press({ unit: "box" })
      yield* settle
      expect(t.seen()).toEqual({ item: { name: "Hex bolt", unit: "box" }, waiting: true })
      yield* t.answer(1)
      yield* settle
      expect(t.seen()).toEqual({ item: { name: "Hex bolt", unit: "box" }, waiting: true })
      yield* t.answer(0)
      yield* settle
      expect(t.seen()).toEqual({ item: { name: "Hex bolt", unit: "box" }, waiting: false })
      expect(t.stored()).toEqual({ name: "Hex bolt", unit: "box" })
      // The first read, and one read after the last answer.
      expect(t.reads()).toBe(2)
      // The write itself has settled: the button that pressed it is free again.
      expect(t.write()).toEqual({ waiting: false, tag: "Success" })
    })
  )

  it.effect(
    "takes a refused edit back at once, keeps the other, and ends at the server's word",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const t = yield* world({})
      yield* settle
      t.press({ name: "Hex bolt" })
      t.press({ unit: "box" })
      yield* settle
      yield* t.refuse(0)
      yield* settle
      // Before the other edit has answered: the refused name is back, the other edit still shows, and waits.
      expect(t.seen()).toEqual({ item: { name: "Bolt", unit: "box" }, waiting: true })
      expect(t.reads()).toBe(1)
      yield* t.answer(1)
      yield* settle
      expect(t.seen()).toEqual({ item: { name: "Bolt", unit: "box" }, waiting: false })
      expect(t.reads()).toBe(2)
    })
  )

  it.effect(
    "ends where it started, without reading again, when both are refused",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const t = yield* world({})
      yield* settle
      t.press({ name: "Hex bolt" })
      t.press({ unit: "box" })
      yield* settle
      yield* t.refuse(1)
      yield* settle
      expect(t.seen()).toEqual({ item: { name: "Hex bolt", unit: "each" }, waiting: true })
      yield* t.refuse(0)
      yield* settle
      expect(t.seen()).toEqual({ item: { name: "Bolt", unit: "each" }, waiting: false })
      expect(t.reads()).toBe(1)
    })
  )
})

describe("an optimistic edit whose row leaves the screen", () => {
  it.effect(
    "runs to its end: saved, nothing left on its way, read again once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope> {
      // The registry lets an atom nobody reads go after 20 ms, as the app's does after 400, on the library's wall clock.
      yield* libraryClockFaked
      const t = yield* world({ idleTTL: O.some(20) })
      yield* settle
      t.press({ name: "Hex bolt" })
      yield* settle
      expect(t.seen()).toEqual({ item: { name: "Hex bolt", unit: "each" }, waiting: true })
      // The row unmounts (another page, another screen) while the save is still out, and its atom is let go: past the
      // registry's idle sweep (20 ms of the library's clock), which is what lets it go.
      t.leave()
      yield* libraryTimePasses("80 millis")
      yield* t.answer(0)
      yield* settle
      expect(t.stored()).toEqual({ name: "Hex bolt", unit: "each" })
      expect(t.seen()).toEqual({ item: { name: "Hex bolt", unit: "each" }, waiting: false })
      expect(t.reads()).toBe(2)
      // A later edit of the same item still settles: the first left nothing counted in flight.
      t.press({ unit: "box" })
      yield* settle
      yield* t.answer(1)
      yield* settle
      expect(t.seen()).toEqual({ item: { name: "Hex bolt", unit: "box" }, waiting: false })
      expect(t.reads()).toBe(3)
    })
  )
})

describe("an optimistic edit that answers after the person switched organization", () => {
  it.effect(
    "takes its change off and reads nothing again: the reads on screen are the other organization's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const t = yield* world({})
      yield* settle
      expect(t.reads()).toBe(1)
      t.press({ name: "Hex bolt" })
      yield* settle
      // The save is still out when the person switches. The new organization reads its own item, once.
      t.switchTo("org_lakeside")
      yield* settle
      expect(t.reads()).toBe(2)
      yield* t.answer(0)
      yield* settle
      // The save landed, for the organization it was pressed in.
      expect(t.stored()).toEqual({ name: "Hex bolt", unit: "each" })
      // Nothing was asked again with the new session, for either organization, and nothing is left on its way.
      expect(t.reads()).toBe(2)
      expect(t.seen().waiting).toBe(false)
    })
  )

  it.effect(
    "still reads again what the person signed in now saved, when an older save for another answers last",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const t = yield* world({})
      yield* settle
      t.press({ name: "Hex bolt" })
      yield* settle
      t.switchTo("org_lakeside")
      yield* settle
      expect(t.reads()).toBe(2)
      // Their own save in the new organization answers first; the older one, pressed in the other, last.
      t.press({ unit: "box" })
      yield* settle
      yield* t.answer(1)
      yield* settle
      expect(t.reads()).toBe(2)
      yield* t.answer(0)
      yield* settle
      expect(t.reads()).toBe(3)
      expect(t.seen().waiting).toBe(false)
    })
  )
})

describe("a refused write that asks for its reads again", () => {
  it.effect(
    "takes the change back at once, then shows what the server holds now",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      // A remove refused because someone else already removed it: the list must not keep showing what is gone.
      const t = yield* world({ readAgainAfterRefusal: true })
      yield* settle
      t.press({ name: "Hex bolt" })
      yield* settle
      yield* t.refuse(0)
      yield* settle
      expect(t.seen()).toEqual({ item: { name: "Bolt", unit: "each" }, waiting: false })
      // The first read, and one more after the refusal.
      expect(t.reads()).toBe(2)
    })
  )
})
