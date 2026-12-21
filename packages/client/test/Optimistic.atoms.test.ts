/**
 * Checks overlapping edits to one item when the second answer arrives first. Both edits appear immediately.
 * Refusing either edit removes just that change. Once both writes settle, accepted edits trigger one fresh read.
 * If both are refused, the screen returns to its starting value without another read.
 *
 * **Details**
 *
 * The test chooses when each answer arrives and uses `settle` to run pending work without advancing time.
 * The case where a row leaves the screen also advances the registry's wall clock with `libraryClockFaked`
 * so its idle sweep releases the write.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import type * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as TestClock from "effect/testing/TestClock"
import * as TestSchema from "effect/testing/TestSchema"

import { beforeEach, vi } from "vitest"

import { apiRuntime, makeApiAtoms } from "@inventory/client/Api.runtime"
import { ConsistencyTimeout } from "@inventory/client/ConsistencyTimeout.schema"
import type { NotSentElsewhere } from "@inventory/client/Member.runtime"
import { provideMember } from "@inventory/client/Member.runtime"
import { optimisticWrite, shown, untilCaughtUp } from "@inventory/client/Optimistic.atoms"
import { optimisticChange } from "@inventory/client/Optimistic.rules"

import { libraryClockFaked, libraryTimePasses, registryOnTestClock, settle } from "./TestWorld.fixture"
import { assertedValue, memberOf } from "./support"

class Item extends S.Opaque<Item, { readonly brand: unique symbol }>()(
  S.Struct({ name: S.String, unit: S.String }).annotate({
    identifier: "@inventory/client/test/Optimistic/Item",
    description: "The item read from the test server."
  })
) {
  static readonly applyEdit: {
    (item: Item, edit: Edit): Item
    (edit: Edit): (item: Item) => Item
  } = dual(2, (item: Item, edit: Edit): Item =>
    Item.make({
      name: O.match(edit.name, { onNone: () => item.name, onSome: (name) => name }),
      unit: O.match(edit.unit, { onNone: () => item.unit, onSome: (unit) => unit })
    })
  )
}

class Edit extends S.Opaque<Edit, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.OptionFromOptionalKey(S.String).pipe(S.withConstructorDefault(Effect.succeedNone)),
    unit: S.OptionFromOptionalKey(S.String).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).annotate({
    identifier: "@inventory/client/test/Optimistic/Edit",
    description: "The fields supplied by an item edit."
  })
) {}

class Refused extends S.TaggedError<Refused, { readonly brand: unique symbol }>()("Refused", { reason: S.String }) {}

it("generates valid items, edits and refusals", () => {
  new TestSchema.Asserts(Item).arbitrary().verifyGeneration()
  new TestSchema.Asserts(Edit).arbitrary().verifyGeneration()
  new TestSchema.Asserts(Refused).arbitrary().verifyGeneration()
})

const toast = vi.hoisted(() =>
  vi.fn<
    (
      title: string,
      options: {
        readonly description: string
        readonly action?: { readonly label: string; readonly onAction: () => void }
      }
    ) => void
  >()
)

vi.mock("@ui-sdk/react/toast", () => ({ toast: { error: toast } }))

beforeEach(() => {
  toast.mockClear()
})

/** A server that holds one item and answers each edit only when the test says so. */
interface ServerShape {
  /** The one item, as it is held now. */
  readonly read: Effect.Effect<Item>
  /** One edit, answered only when the test says so. */
  readonly edit: (edit: Edit) => Effect.Effect<Item, Refused>
}
class Server extends Context.Service<Server, ServerShape>()("@inventory/client/test/Optimistic.atoms.test/Server") {}

const worldStart = {
  idleTTL: O.none<number>(),
  readAgainAfterRefusal: false,
  handlesRefusal: true,
  disposeOnAnswer: false,
  trackSettled: false
}
const dependentKeys = ["editor:dependent"] as const
/** One item on screen and the write that edits it, in a registry on the test's clock. */
interface World {
  readonly registry: AtomRegistry.AtomRegistry
  readonly source: Atom.Atom<AsyncResult.AsyncResult<Item, never>>
  readonly finalized: ReadonlyArray<string>
  /** The item as the screen shows it, and whether a write is still out. */
  readonly seen: () => { readonly item: Item; readonly waiting: boolean }
  /** The person saves an edit. */
  readonly press: (input: Edit) => void
  /** The server answers the `n`th edit it was sent, with the item it saved if it says. */
  readonly answer: {
    (saved: O.Option<Item>): (n: number) => Effect.Effect<boolean>
    (n: number, saved: O.Option<Item>): Effect.Effect<boolean>
  }
  /** The server refuses the `n`th edit it was sent, with its own refusal if it says. */
  readonly refuse: {
    (failure: O.Option<Refused>): (n: number) => Effect.Effect<boolean>
    (n: number, failure: O.Option<Refused>): Effect.Effect<boolean>
  }
  /** The row that holds the write leaves the screen. */
  readonly leave: () => void
  /** The write's own result, as the row's Save button reads it. */
  readonly write: () => { readonly waiting: boolean; readonly tag: string }
  /** The person switches to another organization. */
  readonly switchTo: (organization: string) => void
  /** The reads the server answered. */
  readonly reads: () => number
  /** The item as the server holds it. */
  readonly stored: (organization: string) => Item
  readonly dependent: Atom.Atom<AsyncResult.AsyncResult<string, never>>
  readonly dependentReads: () => number
  readonly setDependent: (answer: string) => void
  readonly holdRead: (answer: Deferred.Deferred<Item>) => void
  readonly retried: ReadonlyArray<Edit>
  readonly answered: ReadonlyArray<readonly [Item, Edit, AtomRegistry.AtomRegistry]>
  readonly refused: ReadonlyArray<readonly [Refused | NotSentElsewhere, Edit, AtomRegistry.AtomRegistry]>
}
const world = Effect.fnUntraced(function* (
  overrides: Partial<typeof worldStart>
): Effect.fn.Return<World, never, Scope.Scope> {
  const options = { ...worldStart, ...overrides }
  let organization = "org_prairie"
  const items = MutableHashMap.fromIterable([
    ["org_prairie", Item.make({ name: "Bolt", unit: "each" })],
    ["org_lakeside", Item.make({ name: "Washer", unit: "bag" })]
  ])
  const stored = (at: string) => items.pipe(MutableHashMap.get(at), assertedValue)
  let dependentAnswer = "before"
  let dependentReads = 0
  let reads = 0
  let heldRead = O.none<Deferred.Deferred<Item>>()
  const retried: Array<Edit> = []
  const finalized: Array<string> = []
  const signedIn = Atom.make(memberOf("org_prairie"))
  const answered: Array<World["answered"][number]> = []
  const refused: Array<World["refused"][number]> = []
  const answers: Array<Deferred.Deferred<O.Option<Item>, Refused>> = []
  const layer = Layer.sync(Server, () => {
    const read: ServerShape["read"] = Effect.suspend(() => {
      reads++
      const sender = organization
      const answer = heldRead
      heldRead = O.none()
      return O.match(answer, {
        onNone: () => Effect.succeed(stored(sender)),
        onSome: (answer) =>
          Deferred.await(answer).pipe(
            Effect.tap((answer) =>
              Effect.sync(() => {
                MutableHashMap.set(items, sender, answer)
              })
            ),
            Effect.ensuring(
              Effect.sync(() => {
                finalized.push("read")
              })
            )
          )
      })
    })
    const edit: ServerShape["edit"] = Effect.fnUntraced(function* (edit: Edit): Effect.fn.Return<Item, Refused> {
      const target = organization
      const answer = Deferred.makeUnsafe<O.Option<Item>, Refused>()
      answers.push(answer)
      const response = yield* Deferred.await(answer)
      const saved = O.match(response, { onNone: () => Item.applyEdit(stored(target), edit), onSome: (saved) => saved })
      MutableHashMap.set(items, target, saved)
      return saved
    })
    return Server.of({ read, edit })
  })
  const api = makeApiAtoms(Server)
  const itemShown = shown(api.query((server) => server.read, { keep: "Unwatched", reactivityKeys: O.none() }))
  const dependent = api.query(
    () =>
      Effect.sync(() => {
        dependentReads++
        return dependentAnswer
      }),
    { keep: "Unwatched", reactivityKeys: O.some(dependentKeys) }
  )
  const edit = optimisticWrite({
    settled: options.trackSettled ? O.some(dependentKeys) : O.none(),
    send: (input: Edit) =>
      api
        .send((server) => server.edit(input))
        .pipe(
          Effect.ensuring(
            Effect.sync(() => {
              finalized.push("send")
            })
          )
        ),
    changes: [optimisticChange<Item, never, Edit>(itemShown, Item.applyEdit)],
    failed: () => "The item was not saved.",
    onAnswer: dual(3, (answer: Item, input: Edit, registry: AtomRegistry.AtomRegistry): void => {
      answered.push([answer, input, registry])
      if (options.disposeOnAnswer) registry.dispose()
    }),
    onRefused: dual(
      3,
      (error: NotSentElsewhere | Refused, input: Edit, registry: AtomRegistry.AtomRegistry): boolean => {
        refused.push([error, input, registry])
        return options.handlesRefusal
      }
    ),
    retry: dual(
      3,
      (input: Edit, _registry: AtomRegistry.AtomRegistry, _cause: Cause.Cause<NotSentElsewhere | Refused>) => ({
        label: "Edit again",
        onAction: () => {
          retried.push(input)
        }
      })
    ),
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
  const answer: World["answer"] = dual(2, (n: number, saved: O.Option<Item>): Effect.Effect<boolean> => {
    const answer = answers[n]
    assertDefined(answer)
    return Deferred.succeed(answer, saved)
  })
  const refuse: World["refuse"] = dual(2, (n: number, failure: O.Option<Refused>): Effect.Effect<boolean> => {
    const answer = answers[n]
    assertDefined(answer)
    return Deferred.fail(
      answer,
      O.match(failure, {
        onNone: () => Refused.make({ reason: "This item was changed by someone else." }),
        onSome: (error) => error
      })
    )
  })
  /** The write's own result, as the row's Save button reads it: busy while a press is out, then the answer. */
  const write = () => {
    const result = registry.get(edit)
    return { waiting: result.waiting, tag: result._tag }
  }
  /** The person switches to another organization: the session now acts for it. */
  const switchTo = (next: string): void => {
    organization = next
    registry.set(signedIn, memberOf(next))
  }
  return {
    registry,
    source: itemShown.source,
    finalized,
    seen,
    press,
    answer,
    refuse,
    leave,
    write,
    switchTo,
    reads: () => reads,
    stored,
    dependent,
    dependentReads: () => dependentReads,
    setDependent: (answer) => {
      dependentAnswer = answer
    },
    holdRead: (answer) => {
      heldRead = O.some(answer)
    },
    retried,
    answered,
    refused
  }
})

describe("a successful write whose refreshed read has no value", () => {
  it.effect(
    "keeps the overlay through repeated timeouts and retires only presses covered by the read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { registry } = yield* world({})
      const timeout = ConsistencyTimeout.make({ view: "Items", stream: "Item", key: "bolt", version: 2 })
      const second = yield* Deferred.make<string>()
      let writes = 0
      let reads = 0
      const source = apiRuntime.atom(
        Effect.suspend(() => {
          reads += 1
          if (reads === 1) return Effect.succeed("old")
          if (reads <= 3) return Effect.fail(timeout)
          return Effect.succeed(reads === 4 ? "first" : "second")
        }).pipe(untilCaughtUp)
      )
      const read = shown(source)
      const save = optimisticWrite({
        send: (name: string) => {
          writes += 1
          return writes === 1 ? Effect.succeed(name) : Deferred.await(second)
        },
        changes: [optimisticChange(read, (_old: string, name: string) => name)],
        failed: () => "Save failed",
        settled: O.none()
      })
      registry.mount(read)
      registry.mount(save)
      yield* settle
      registry.set(save, "first")
      yield* settle
      yield* TestClock.adjust("400 millis")
      expect([reads, writes, registry.get(read).waiting]).toEqual([3, 1, true])
      expect(AsyncResult.value(registry.get(read))).toEqual(O.some("first"))
      registry.set(save, "second")
      yield* settle
      yield* TestClock.adjust("400 millis")
      yield* settle
      expect(registry.get(read.pending)).toHaveLength(1)
      expect(AsyncResult.value(registry.get(read))).toEqual(O.some("second"))
      expect(writes).toBe(2)
      yield* Deferred.succeed(second, "second")
      yield* settle
      expect(registry.get(read.pending)).toEqual([])
      expect(AsyncResult.value(registry.get(read))).toEqual(O.some("second"))
      expect(toast).not.toHaveBeenCalled()
    })
  )

  for (const result of [
    AsyncResult.initial<Item, Refused>(),
    AsyncResult.fail(Refused.make({ reason: "Unavailable" }))
  ]) {
    it.effect(
      `clears the pending edit and leaves ${result._tag} on the read`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
        const { registry } = yield* world({})
        const read = shown(Atom.make<AsyncResult.AsyncResult<Item, Refused>>(result))
        const save = optimisticWrite({
          send: (input: Edit) => Effect.succeed(input),
          changes: [optimisticChange<Item, Refused, Edit>(read, Item.applyEdit)],
          failed: () => "The item was not saved.",
          settled: O.none()
        })
        registry.mount(save)
        registry.set(save, Edit.make({ name: O.some("Hex bolt") }))
        yield* settle
        expect(AsyncResult.isSuccess(registry.get(save))).toBe(true)
        expect(registry.get(save).waiting).toBe(false)
        expect(registry.get(read.pending)).toEqual([])
        expect(registry.get(read)).toBe(result)
        expect(toast).not.toHaveBeenCalled()
      })
    )
  }
})

describe("two optimistic edits in flight", () => {
  it.effect(
    "refreshes a settled dependent once after both saves and reconciliation",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world({ trackSettled: true })
      t.registry.mount(t.dependent)
      yield* settle
      const dependent = () => AsyncResult.value(t.registry.get(t.dependent))
      expect(dependent()).toEqual(O.some("before"))
      t.setDependent("after")
      t.press(Edit.make({ name: O.some("Hex bolt") }))
      t.press(Edit.make({ unit: O.some("box") }))
      yield* settle
      yield* t.answer(0, O.none())
      yield* settle
      expect([dependent(), t.dependentReads()]).toEqual([O.some("before"), 1])

      const refreshed = yield* Deferred.make<Item>()
      t.holdRead(refreshed)
      yield* t.answer(1, O.none())
      yield* settle
      expect(t.reads()).toBe(2)
      expect([dependent(), t.dependentReads()]).toEqual([O.some("before"), 1])

      yield* Deferred.succeed(refreshed, t.stored("org_prairie"))
      yield* settle
      expect(t.seen()).toEqual({ item: { name: "Hex bolt", unit: "box" }, waiting: false })
      expect([dependent(), t.dependentReads()]).toEqual([O.some("after"), 2])
    })
  )

  it.effect(
    "shows both at once and ends with both, read again once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world({})
      yield* settle
      t.press(Edit.make({ name: O.some("Hex bolt") }))
      t.press(Edit.make({ unit: O.some("box") }))
      yield* settle
      expect(t.seen()).toEqual({ item: { name: "Hex bolt", unit: "box" }, waiting: true })
      yield* t.answer(1, O.none())
      yield* settle
      expect(t.seen()).toEqual({ item: { name: "Hex bolt", unit: "box" }, waiting: true })
      yield* t.answer(0, O.none())
      yield* settle
      expect(t.seen()).toEqual({ item: { name: "Hex bolt", unit: "box" }, waiting: false })
      expect(t.stored("org_prairie")).toEqual({ name: "Hex bolt", unit: "box" })
      // The first read, and one read after the last answer.
      expect(t.reads()).toBe(2)
      // The write itself has settled: the button that pressed it is free again.
      expect(t.write()).toEqual({ waiting: false, tag: "Success" })
    })
  )

  it.effect(
    "takes a refused edit back at once, keeps the other, and ends at the server's word",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world({})
      yield* settle
      t.press(Edit.make({ name: O.some("Hex bolt") }))
      t.press(Edit.make({ unit: O.some("box") }))
      yield* settle
      yield* t.refuse(0, O.none())
      yield* settle
      expect(toast).not.toHaveBeenCalled()
      // Before the other edit has answered: the refused name is back, the other edit still shows, and waits.
      expect(t.seen()).toEqual({ item: { name: "Bolt", unit: "box" }, waiting: true })
      expect(t.reads()).toBe(1)
      yield* t.answer(1, O.none())
      yield* settle
      expect(t.seen()).toEqual({ item: { name: "Bolt", unit: "box" }, waiting: false })
      expect(t.reads()).toBe(2)
    })
  )

  it.effect(
    "ends where it started, without reading again, when both are refused",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world({})
      yield* settle
      t.press(Edit.make({ name: O.some("Hex bolt") }))
      t.press(Edit.make({ unit: O.some("box") }))
      yield* settle
      yield* t.refuse(1, O.none())
      yield* settle
      expect(t.seen()).toEqual({ item: { name: "Hex bolt", unit: "each" }, waiting: true })
      yield* t.refuse(0, O.none())
      yield* settle
      expect(t.seen()).toEqual({ item: { name: "Bolt", unit: "each" }, waiting: false })
      expect(t.reads()).toBe(1)
    })
  )
})

describe("an optimistic edit whose row leaves the screen", () => {
  it.effect(
    "runs to its end: saved, nothing left on its way, read again once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      // The registry lets an atom nobody reads go after 20 ms, as the app's does after 400, on the library's wall clock.
      yield* libraryClockFaked
      const t = yield* world({ idleTTL: O.some(20) })
      yield* settle
      t.press(Edit.make({ name: O.some("Hex bolt") }))
      yield* settle
      expect(t.seen()).toEqual({ item: { name: "Hex bolt", unit: "each" }, waiting: true })
      // The row unmounts (another page, another screen) while the save is still out, and its atom is let go: past the
      // registry's idle sweep (20 ms of the library's clock), which is what lets it go.
      t.leave()
      yield* libraryTimePasses("80 millis")
      yield* t.answer(0, O.none())
      yield* settle
      expect(t.stored("org_prairie")).toEqual({ name: "Hex bolt", unit: "each" })
      expect(t.seen()).toEqual({ item: { name: "Hex bolt", unit: "each" }, waiting: false })
      expect(t.reads()).toBe(2)
      // A later edit of the same item still settles: the first left nothing counted in flight.
      t.press(Edit.make({ unit: O.some("box") }))
      yield* settle
      yield* t.answer(1, O.none())
      yield* settle
      expect(t.seen()).toEqual({ item: { name: "Hex bolt", unit: "box" }, waiting: false })
      expect(t.reads()).toBe(3)
    })
  )
})

describe("an optimistic edit that answers after the person switched organization", () => {
  it.effect(
    "is not drawn on the new organization's screen while it is still on its way",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world({})
      yield* settle
      t.press(Edit.make({ name: O.some("Hex bolt") }))
      yield* settle
      expect(t.seen()).toEqual({ item: { name: "Hex bolt", unit: "each" }, waiting: true })
      t.switchTo("org_lakeside")
      yield* settle
      // Lakeside's own item, not waiting: the press is Prairie's.
      expect(t.seen()).toEqual({ item: { name: "Washer", unit: "bag" }, waiting: false })
      t.switchTo("org_prairie")
      yield* settle
      // Back in Prairie while the press is still out: it shows there again.
      expect(t.seen()).toEqual({ item: { name: "Hex bolt", unit: "each" }, waiting: true })
    })
  )

  it.effect(
    "takes its change off and reads nothing again: the reads on screen are the other organization's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world({})
      yield* settle
      expect(t.reads()).toBe(1)
      t.press(Edit.make({ name: O.some("Hex bolt") }))
      yield* settle
      // The save is still out when the person switches. The new organization reads its own item, once.
      t.switchTo("org_lakeside")
      yield* settle
      expect(t.reads()).toBe(2)
      yield* t.answer(0, O.none())
      yield* settle
      expect(t.stored("org_prairie")).toEqual({ name: "Hex bolt", unit: "each" })
      expect(t.stored("org_lakeside")).toEqual({ name: "Washer", unit: "bag" })
      expect(t.reads()).toBe(2)
      expect(t.seen()).toEqual({ item: { name: "Washer", unit: "bag" }, waiting: false })
    })
  )

  it.effect(
    "reports a refusal from the previous organization without refreshing or reopening an editor in the current one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world({ readAgainAfterRefusal: true, handlesRefusal: true })
      yield* settle
      t.press(Edit.make({ name: O.some("Hex bolt") }))
      yield* settle
      t.switchTo("org_lakeside")
      yield* settle
      const reads = t.reads()
      yield* t.refuse(0, O.none())
      yield* settle
      expect(t.reads()).toBe(reads)
      expect(t.refused).toHaveLength(0)
      expect(toast).toHaveBeenCalledExactlyOnceWith("That did not work", {
        description: "The item was not saved. This item was changed by someone else."
      })
    })
  )

  it.effect(
    "still reads again what the person signed in now saved, when an older save for another answers last",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world({})
      yield* settle
      t.press(Edit.make({ name: O.some("Hex bolt") }))
      yield* settle
      t.switchTo("org_lakeside")
      yield* settle
      expect(t.reads()).toBe(2)
      // Their own save in the new organization answers first; the older one, pressed in the other, last.
      t.press(Edit.make({ unit: O.some("box") }))
      yield* settle
      yield* t.answer(1, O.none())
      yield* settle
      expect(t.reads()).toBe(2)
      yield* t.answer(0, O.none())
      yield* settle
      expect(t.reads()).toBe(3)
      expect(t.stored("org_prairie")).toEqual({ name: "Hex bolt", unit: "each" })
      expect(t.stored("org_lakeside")).toEqual({ name: "Washer", unit: "box" })
      expect(t.seen()).toEqual({ item: { name: "Washer", unit: "box" }, waiting: false })
    })
  )
})

it.effect(
  "passes each editor callback the server result, original input and originating registry",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const t = yield* world({})
    yield* settle
    const input = Edit.make({ name: O.some("Hex bolt") })
    const saved = Item.make({ name: "HEX BOLT", unit: "box" })
    const refresh = yield* Deferred.make<Item>()
    t.holdRead(refresh)
    t.press(input)
    yield* settle
    yield* t.answer(0, O.some(saved))
    yield* settle
    expect(t.reads()).toBe(2)
    expect(t.write().waiting).toBe(true)
    expect(t.answered).toHaveLength(1)
    const answer = t.answered[0]
    assertDefined(answer)
    expect(answer[0]).toBe(saved)
    expect(answer[1]).toBe(input)
    expect(answer[2]).toBe(t.registry)

    yield* Deferred.succeed(refresh, saved)
    yield* settle
    const rejected = Edit.make({ unit: O.some("bag") })
    const refusal = Refused.make({ reason: "The item changed while the editor was open." })
    t.press(rejected)
    yield* settle
    yield* t.refuse(1, O.some(refusal))
    yield* settle
    expect(t.write()).toEqual({ waiting: false, tag: "Failure" })
    expect(t.answered).toHaveLength(1)
    expect(t.refused).toHaveLength(1)
    const refused = t.refused[0]
    assertDefined(refused)
    expect(refused[0]).toBe(refusal)
    expect(refused[1]).toBe(rejected)
    expect(refused[2]).toBe(t.registry)
    expect(toast).not.toHaveBeenCalled()
  })
)

describe("a refused write that asks for its reads again", () => {
  it.effect(
    "takes the change back at once, then shows what the server holds now",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      // A remove refused because someone else already removed it: the list must not keep showing what is gone.
      const t = yield* world({ readAgainAfterRefusal: true })
      yield* settle
      t.press(Edit.make({ name: O.some("Hex bolt") }))
      yield* settle
      const refresh = yield* Deferred.make<Item>()
      t.holdRead(refresh)
      yield* t.refuse(0, O.none())
      yield* settle
      expect(t.seen()).toEqual({ item: { name: "Bolt", unit: "each" }, waiting: true })
      expect(t.reads()).toBe(2)
      yield* Deferred.succeed(refresh, Item.make({ name: "Lag bolt", unit: "bag" }))
      yield* settle
      expect(t.seen()).toEqual({ item: { name: "Lag bolt", unit: "bag" }, waiting: false })
    })
  )
})

it.effect(
  "shows a refusal with Edit again and gives the editor the rejected input",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
    const t = yield* world({ handlesRefusal: false })
    yield* settle
    const rejected = Edit.make({ name: O.some("Hex bolt"), unit: O.some("box") })
    t.press(rejected)
    yield* settle
    yield* t.refuse(0, O.none())
    yield* settle
    expect(t.seen()).toEqual({ item: { name: "Bolt", unit: "each" }, waiting: false })
    expect(toast).toHaveBeenCalledExactlyOnceWith("That did not work", {
      description: "The item was not saved. This item was changed by someone else.",
      action: { label: "Edit again", onAction: expect.any(Function) }
    })
    expect(t.retried).toEqual([])
    const call = toast.mock.calls[0]
    assertDefined(call)
    assertDefined(call[1].action)
    call[1].action.onAction()
    expect(t.retried).toEqual([rejected])
  })
)

it.effect("decodes omitted edit fields as absent", () =>
  Effect.all(
    [
      new TestSchema.Asserts(Edit)
        .decoding()
        .succeedEffect({ name: "Hex bolt" }, Edit.make({ name: O.some("Hex bolt") })),
      new TestSchema.Asserts(Edit).decoding().succeedEffect({ unit: "box" }, Edit.make({ unit: O.some("box") }))
    ],
    { concurrency: 1 }
  )
)

it.effect(
  "skips reconciliation when the answer callback closes the registry",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const t = yield* world({ disposeOnAnswer: true })
    yield* settle
    t.press(Edit.make({ name: O.some("Hex bolt") }))
    yield* settle
    const get = vi.spyOn(t.registry, "get")
    yield* t.answer(0, O.none())
    yield* settle
    expect(t.answered).toHaveLength(1)
    expect(get.mock.results).not.toContainEqual(expect.objectContaining({ type: "throw" }))
    expect(t.reads()).toBe(1)
  })
)

it.effect(
  "interrupts a blocked send when the registry closes",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const t = yield* world({})
    yield* settle
    t.press(Edit.make({ name: O.some("Hex bolt") }))
    yield* settle
    expect(t.seen().waiting).toBe(true)
    expect(t.finalized).toEqual([])
    const set = vi.spyOn(t.registry, "set")
    const update = vi.spyOn(t.registry, "update")
    t.registry.dispose()
    yield* settle
    expect(t.finalized).toEqual(["send"])
    yield* t.answer(0, O.none())
    yield* settle
    expect(t.stored("org_prairie").name).toBe("Bolt")
    expect(set).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
  })
)

it.effect(
  "interrupts a blocked reconciliation when the registry closes",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const t = yield* world({})
    yield* settle
    const refresh = yield* Deferred.make<Item>()
    t.holdRead(refresh)
    t.press(Edit.make({ name: O.some("Hex bolt") }))
    yield* settle
    const subscribe = t.registry.subscribe.bind(t.registry)
    const stopped = vi.fn<() => void>()
    vi.spyOn(t.registry, "subscribe").mockImplementation((atom, listener, options) => {
      const stop = subscribe(atom, listener, options)
      return atom === t.source && options?.immediate === true
        ? () => {
            stopped()
            stop()
          }
        : stop
    })
    yield* t.answer(0, O.none())
    yield* settle
    expect(t.reads()).toBe(2)
    expect(t.finalized).toEqual(["send"])
    expect(stopped).not.toHaveBeenCalled()
    expect(t.seen().waiting).toBe(true)
    const set = vi.spyOn(t.registry, "set")
    const update = vi.spyOn(t.registry, "update")
    t.registry.dispose()
    yield* settle
    expect(t.finalized).toEqual(["send", "read"])
    expect(stopped).toHaveBeenCalledOnce()
    yield* Deferred.succeed(refresh, Item.make({ name: "Late bolt", unit: "box" }))
    yield* settle
    expect(set).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
  })
)
