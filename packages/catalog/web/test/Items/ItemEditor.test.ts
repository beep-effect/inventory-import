/**
 * One item's save, after the row that pressed it has left the screen. A save runs to its end whatever happens to its
 * row, so two things must outlive the row: that a save of the item is out (or the row that comes back offers Edit on
 * the revision the first save is about to move, and the second save is refused as "changed by someone else": their
 * own), and what the person typed (or "Edit again" on a save that failed opens nothing, and their typing is gone).
 * And once a save has answered, the next edit is made on the revision it answered with, even while the table, read
 * again only after it, still shows the saved values on the old one.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as TestClock from "effect/testing/TestClock"

import { FieldApi, FormApi } from "@tanstack/react-form"
import { vi } from "vitest"

import { ItemChanged } from "@inventory/catalog-contract/Catalog.contract"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { ItemPage, ItemPageRow, ModelItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { active } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import {
  editItemOf,
  itemEditorOf,
  openEditorOf,
  saveEditorOf,
  saveOutOf
} from "@inventory/catalog-web/Items/ItemEditor.atoms"
import * as ItemEditorState from "@inventory/catalog-web/Items/ItemEditor.state"
import { itemsPage } from "@inventory/catalog-web/Items/Items.atoms"
import { ItemSave } from "@inventory/catalog-web/Items/values/ItemSave.value"
import { answersAfter, libraryClockFaked, libraryTimePasses, settle } from "@inventory/client/TestWorld"
import { noProblems } from "@inventory/form/values/Problems.value"
import { AccessReason, Forbidden } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Member } from "@inventory/kernel/Member"
import { DisplayName } from "@inventory/kernel/Text"

import { itemEditForm } from "../../src/Items/ItemEdit.form.ts"
import {
  itemOnTheModel,
  itemsModelStart,
  itemsModelWith,
  registryOnTestClock,
  registryStart
} from "../support/catalog.ts"

// A desk-wide page on another screen than Items, with no row of any item drawn unless the test says so; where the
// page is taken to is kept, and so is every toast, so the test can press the button a failed save offers.
const page = vi.hoisted(() => {
  const state = {
    drawn: false,
    went: Array<string>(),
    toasts: Array<{
      readonly title: string
      readonly description: O.Option<string>
      readonly again: O.Option<() => void>
    }>()
  }
  Object.assign(globalThis, {
    document: { cookie: "", querySelector: () => (state.drawn ? {} : null) },
    window: {
      innerWidth: 1440,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      location: { pathname: "/activity", search: "" },
      history: {
        pushState: (_state: unknown, _title: string, to: string) => state.went.push(to),
        replaceState: () => undefined
      }
    },
    CSS: { escape: (text: string) => text }
  })
  return state
})
const toastModule = vi.hoisted(() => ({
  toast: Object.assign(() => "1", {
    dismiss: () => undefined,
    success: () => "1",
    error: (
      title: string,
      options?: { readonly description?: string; readonly action?: { readonly onAction: () => void } }
    ) => {
      page.toasts.push({
        title,
        description: O.fromUndefinedOr(options?.description),
        again: O.fromUndefinedOr(options?.action?.onAction)
      })
      return "1"
    }
  }),
  Toaster: () => null
}))
vi.mock("@inventory/ui/components/toast", () => toastModule)
// The client's own toasts (`Toast.browser.ts`) come from ui-sdk's module: they reach the same stub.
vi.mock("@ui-sdk/react/toast", () => ({ toast: toastModule.toast }))

// Hex bolt M6 as the API sends it, read through its own schema: a refusal that carries the item (`ItemChanged`) is
// built with its constructor, which checks the item it is given.
const item = StoredItem.make({
  id: ItemId.make("5b0f8a3e-2c41-4c7e-9a55-0f3c1d2e4b6a"),
  sku: "HXB-0616",
  name: "Hex bolt M6",
  description: O.none(),
  category: "Components",
  uom: "BX",
  unitCost: BigDecimal.make(19n, 2),
  quantityOnHand: 500,
  reorderPoint: O.none(),
  stocking: active,
  lotTracked: false,
  tags: [],
  firstReceivedOn: O.none(),
  dimensions: O.none(),
  vendors: [],
  createdAt: DateTime.makeUnsafe("2026-11-19T05:06:15.445Z"),
  createdBy: "Dana Whitfield",
  revision: 3
})
const itemId = item.id
const typed = itemEditForm.blank({
  name: "Hex bolt M6 × 16",
  unitCost: "0.21",
  category: item.category,
  uom: item.uom,
  quantityOnHand: `${item.quantityOnHand}`,
  isActive: true,
  lotTracked: item.lotTracked,
  description: "",
  reorderPoint: "",
  firstReceivedOn: "",
  discontinuedOn: ""
})
const edit = ItemEdit.make(Struct.assign(item, { name: "Hex bolt M6 × 16", revision: 3 }))
const opened = { ...typed, name: item.name, unitCost: "0.19" }
const save = ItemSave.make({ base: item, edit, opened, typed })

/** What the server refuses a save with: a role taken away, or someone else's save in between. */
type Refusal = Forbidden | ItemChanged | HttpApiError.BadRequestProblem

/** A server whose edit answers when the test says, with what the test says. */
const world = Effect.fnUntraced(function* (): Effect.fn.Return<
  {
    readonly registry: AtomRegistry.AtomRegistry
    readonly out: () => Deferred.Deferred<StoredItem, Refusal>
    readonly requests: ReadonlyArray<ItemEdit>
    readonly keptAlive: ReadonlyArray<boolean>
    readonly server: MutableRef.MutableRef<StoredItem>
  },
  never,
  Scope.Scope
> {
  const answers: Array<Deferred.Deferred<StoredItem, Refusal>> = []
  const requests: Array<ItemEdit> = []
  // Whether each save went as the browser keeps it when the page is left (`keepalive`).
  const keptAlive: Array<boolean> = []
  const server = MutableRef.make(item)
  const model = yield* itemsModelWith({
    ...itemsModelStart,
    page: () =>
      Effect.sync(() => {
        const current = MutableRef.get(server)
        const row = ItemPageRow.make(
          Struct.assign(current, { version: current.revision === 3 ? "initial" : "edit/saved" })
        )
        return ModelItemPage.make({ data: [row], total: 1, pageCount: 1 })
      })
  })
  const registry = yield* registryOnTestClock({
    ...registryStart,
    endpoints: {
      items: {
        edit: ({ payload }) =>
          FetchHttpClient.RequestInit.pipe(
            Effect.serviceOption,
            Effect.flatMap((init) => {
              requests.push(payload)
              keptAlive.push(O.exists(init, (given) => given.keepalive === true))
              const answer = Deferred.makeUnsafe<StoredItem, Refusal>()
              answers.push(answer)
              return Deferred.await(answer)
            })
          )
      }
    },
    model: O.some(model),
    idleTTL: O.some(20)
  })
  /** The save that is out. */
  const out = () => {
    const expectedSome1 = A.last(answers)
    assertTrue(O.isSome(expectedSome1), "expected A.last(answers)")
    return expectedSome1.value
  }
  return { registry, out, requests, keptAlive, server }
})

/** Opens the same form and connects the same submit and editor atoms as the dialog. */
const openForm = (registry: AtomRegistry.AtomRegistry) => {
  const editor = registry.get(itemEditorOf(itemId))
  assertTrue(ItemEditorState.State.guards.Open(editor))
  const form = new FormApi({
    ...itemEditForm.options(editor.initial),
    ...itemEditForm.saving((submission) =>
      registry.set(itemEditForm.submitOf(form), {
        ...submission,
        onDone: (read) => registry.set(saveEditorOf(itemId), read)
      })
    ),
    listeners: itemEditForm.opening(editor.problems)
  })
  const name = new FieldApi({ form, name: "name" })
  name.mount()
  new FieldApi({ form, name: "unitCost" }).mount()
  form.mount()
  registry.mount(itemEditForm.submitOf(form))
  registry.mount(itemEditForm.pressOf(form))
  return { form, name }
}

// The atom registry schedules its idle sweep against the wall clock with Date.now and setTimeout.
const afterIdle = libraryTimePasses("80 millis")

it.effect(
  "keeps the item save identifier and both encoded form snapshots",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    expect(S.resolveAnnotations(ItemSave)?.identifier).toBe("@inventory/catalog-web/ItemSave")
    const encoded = yield* ItemSave.encodeEffect(save)
    expect(encoded).toEqual({
      base: yield* StoredItem.encodeEffect(item),
      edit: yield* ItemEdit.encodeEffect(edit),
      opened,
      typed
    })
  })
)

describe("Save, Edit again, then Save", () => {
  it.effect(
    "rolls back the pending row, reopens on the typed values and a refused box, then keeps the corrected edit",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { registry, out, keptAlive, server } = yield* world()
      registry.mount(itemsPage)
      registry.mount(itemEditorOf(itemId))
      registry.mount(saveEditorOf(itemId))
      registry.mount(saveOutOf(itemId))
      registry.mount(editItemOf(itemId))

      const pending = AtomRegistry.toStream(registry, saveOutOf(itemId)).pipe(
        Stream.filter((saving) => saving),
        Stream.runHead
      )
      const answered = Effect.exit(AtomRegistry.getResult(registry, editItemOf(itemId), { suspendOnWaiting: true }))

      const shown = () =>
        registry.get(itemsPage).pipe(
          AsyncResult.value,
          O.flatMap((page) => A.head(page.data))
        )
      registry.set(openEditorOf(itemId), item)
      const { form: first } = openForm(registry)
      first.setFieldValue("name", typed.name)
      first.setFieldValue("unitCost", " 0.21 ")
      registry.set(itemEditForm.pressOf(first), first)
      yield* pending
      expect(registry.get(saveOutOf(itemId))).toBe(true)
      expect(shown()).toMatchObject({ value: { name: typed.name, revision: 3 } })
      expect(ItemEditorState.State.guards.Closed(registry.get(itemEditorOf(itemId)))).toBe(true)

      yield* Deferred.fail(
        out(),
        HttpApiError.BadRequestProblem.make({
          errors: [{ path: ["payload", "unitCost"], message: "Rejected by the test server" }]
        })
      )
      yield* answered
      expect(registry.get(saveOutOf(itemId))).toBe(false)
      expect(shown()).toMatchObject({ value: { name: item.name, revision: 3 } })

      const said = A.last(page.toasts)
      assertTrue(O.isSome(said) && O.isSome(said.value.again))
      page.drawn = true
      said.value.again.value()
      page.drawn = false
      const { form: reopened, name } = openForm(registry)
      name.handleBlur()
      expect(reopened.state.values).toMatchObject({ name: typed.name, unitCost: " 0.21 " })
      expect(reopened.getFieldMeta("unitCost")?.errorMap.onServer).toBe(
        "Unit cost was not accepted. Check it and try again."
      )
      expect(reopened.getFieldMeta("name")?.errorMap.onServer).toBeUndefined()

      reopened.setFieldValue("unitCost", "0.22")
      expect(reopened.getFieldMeta("unitCost")?.errorMap.onServer).toBeUndefined()
      registry.set(itemEditForm.pressOf(reopened), reopened)
      yield* pending
      expect(registry.get(saveOutOf(itemId))).toBe(true)
      MutableRef.set(
        server,
        StoredItem.make(
          Struct.assign(item, {
            name: typed.name,
            unitCost: BigDecimal.make(22n, 2),
            revision: 4
          })
        )
      )
      yield* Deferred.succeed(out(), MutableRef.get(server))
      yield* answered
      expect(registry.get(saveOutOf(itemId))).toBe(false)
      const saved = MutableRef.get(server)
      expect(shown()).toEqual(O.some(Struct.assign(saved, { version: "edit/saved" })))
      expect(ItemEditorState.State.guards.Closed(registry.get(itemEditorOf(itemId)))).toBe(true)
      // Each Save went as the browser keeps it when the page is left: one pressed just before leaving still lands.
      expect(keptAlive).toEqual([true, true])
    })
  )
})

describe("a save of an item and the page being left", () => {
  it.effect(
    "goes as the browser keeps it, unless its description weighs more than the browser can keep: then as before",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world()
      t.registry.mount(editItemOf(itemId))
      t.registry.set(editItemOf(itemId), save)
      yield* settle
      yield* Deferred.succeed(t.out(), Struct.assign(item, { revision: 4 }))
      yield* settle
      // 20,000 characters of "é" are 40,000 bytes on the wire, over the 32 KiB a kept request is given here.
      const long = ItemEdit.make(Struct.assign(edit, { revision: 4, description: O.some(Str.repeat(20_000)("é")) }))
      t.registry.set(
        editItemOf(itemId),
        ItemSave.make(Struct.assign(save, { base: Struct.assign(item, { revision: 4 }), edit: long }))
      )
      yield* settle
      expect(t.keptAlive).toEqual([true, false])
    })
  )
})

describe("a save of an item whose row has left the screen", () => {
  it.effect(
    "is still read as out by the row that comes back, until it has answered",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      yield* libraryClockFaked
      const t = yield* world()
      // The row is drawn: it reads its item's write and whether a save is out.
      const row = [t.registry.mount(editItemOf(itemId)), t.registry.mount(saveOutOf(itemId))]
      t.registry.set(editItemOf(itemId), save)
      yield* settle
      expect(t.registry.get(saveOutOf(itemId))).toBe(true)
      // The person pages on: the row leaves, and its atoms are let go.
      for (const leave of row) leave()
      yield* afterIdle
      // They come back before the save has answered. The write's own atom was let go with the row, and read anew it
      // knows of no press; that a save of the item is out is still known, so Edit waits.
      expect(t.registry.get(editItemOf(itemId)).waiting).toBe(false)
      expect(t.registry.get(saveOutOf(itemId))).toBe(true)
      yield* Deferred.succeed(t.out(), Struct.assign(item, { revision: 4 }))
      yield* settle
      expect(t.registry.get(saveOutOf(itemId))).toBe(false)
    })
  )

  it.effect(
    "opens again on what the person typed, and takes them to the item when its row is not drawn",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      yield* libraryClockFaked
      const t = yield* world()
      const row = t.registry.mount(editItemOf(itemId))
      t.registry.set(editItemOf(itemId), save)
      yield* settle
      row()
      yield* afterIdle
      // The save is refused after the row has gone: the toast still says so, and offers "Edit again".
      yield* Deferred.fail(
        t.out(),
        Forbidden.make({
          detail: AccessReason.cases.MemberRole.make({
            role: "viewer",
            organization: "Example Works",
            required: "editor"
          }),
          required: "editor"
        })
      )
      yield* settle
      const said = page.toasts[page.toasts.length - 1]
      assertDefined(said)
      assertTrue(O.isSome(said.description), "the failed item save has its description")
      expect(said.description.value).toContain("Hex bolt M6 was not saved.")
      expect(t.registry.get(saveOutOf(itemId))).toBe(false)

      page.went.length = 0
      assertTrue(O.isSome(said.again), "the refusal toast offers Edit again")
      said.again.value()
      // No row of the item is on screen: the person is taken to it, the Items table searched for its SKU.
      expect(page.went).toEqual(["/items?search=HXB-0616"])
      // And the editor is open on what they typed, for as long as it takes the row to be drawn.
      yield* afterIdle
      const editor = t.registry.get(itemEditorOf(itemId))
      assertTrue(ItemEditorState.State.guards.Open(editor))
      expect(editor.initial).toEqual(typed)
      expect(editor.base).toEqual(item)
    })
  )

  it.effect(
    "retries on the new revision with both typed boxes and the other person's value for the untouched box",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { registry, out, requests, server } = yield* world()
      registry.mount(itemsPage)
      registry.mount(itemEditorOf(itemId))
      registry.mount(saveEditorOf(itemId))
      registry.mount(saveOutOf(itemId))
      registry.mount(editItemOf(itemId))
      const pending = AtomRegistry.toStream(registry, saveOutOf(itemId)).pipe(
        Stream.filter((saving) => saving),
        Stream.runHead
      )
      const answered = Effect.exit(AtomRegistry.getResult(registry, editItemOf(itemId), { suspendOnWaiting: true }))

      registry.set(openEditorOf(itemId), item)
      const { form: first } = openForm(registry)
      first.setFieldValue("name", typed.name)
      first.setFieldValue("unitCost", " 0.21 ")
      registry.set(itemEditForm.pressOf(first), first)
      yield* pending
      expect(requests).toMatchObject([{ revision: 3, quantityOnHand: 500 }])
      const theirs = StoredItem.make(Struct.assign(item, { quantityOnHand: 501, revision: 4 }))
      MutableRef.set(server, theirs)
      yield* Deferred.fail(
        out(),
        ItemChanged.make({ reason: "Someone changed this item since you opened it.", item: theirs })
      )
      yield* answered
      const said = page.toasts[page.toasts.length - 1]
      assertDefined(said)
      expect(said.title).toBe("Changed by someone else")
      page.drawn = true
      page.went.length = 0
      assertTrue(O.isSome(said.again), "the refusal toast offers Edit again")
      said.again.value()
      page.drawn = false
      expect(page.went).toEqual([])
      const editor = registry.get(itemEditorOf(itemId))
      assertTrue(ItemEditorState.State.guards.Open(editor))
      expect(editor.base).toEqual(theirs)
      expect(editor.opened).toEqual({ ...opened, quantityOnHand: "501" })
      expect(editor.notice).toEqual(
        O.some(
          "The boxes you changed still show what you entered. The other boxes show the latest saved values. Review them before saving."
        )
      )
      expect(editor.problems).toEqual(noProblems)

      const { form: reopened } = openForm(registry)
      expect(reopened.state.values).toEqual({ ...typed, unitCost: " 0.21 ", quantityOnHand: "501" })
      registry.set(itemEditForm.pressOf(reopened), reopened)
      yield* pending
      expect(A.last(requests)).toMatchObject({
        value: { revision: 4, name: typed.name, unitCost: BigDecimal.make(21n, 2), quantityOnHand: 501 }
      })
      MutableRef.set(
        server,
        StoredItem.make(Struct.assign(theirs, { name: typed.name, unitCost: BigDecimal.make(21n, 2), revision: 5 }))
      )
      yield* Deferred.succeed(out(), MutableRef.get(server))
      yield* answered
      expect(ItemEditorState.State.guards.Closed(registry.get(itemEditorOf(itemId)))).toBe(true)
    })
  )
})

describe("an item edited again after its save has answered, before the table is read again", () => {
  it.effect(
    "is saved on the revision the first save made, not refused as someone else's change",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      // The item is the catalog's real model's, in memory: `Item` takes an edit only on the version of the revision it
      // was made on, and refuses any other as changed since. The server answers a moment after the request (an answer
      // is never in the same tick as the press). The table's first read answers at once; every read after it (the one
      // a save asks for) waits until the test lets it through.
      const held = yield* itemOnTheModel(item)
      const reads = MutableRef.make(0)
      const late = Deferred.makeUnsafe<void>()
      const { member } = held
      const model: typeof member = {
        ...member,
        ItemsPage: (input, options) =>
          Effect.suspend(() =>
            MutableRef.incrementAndGet(reads) === 1
              ? member.ItemsPage(input, options)
              : Deferred.await(late).pipe(Effect.andThen(member.ItemsPage(input, options)))
          ),
        ImportStatus: { ...member.ImportStatus, watch: itemsModelStart.status }
      }
      const registry = yield* registryOnTestClock({
        ...registryStart,
        endpoints: { items: { edit: (request) => answersAfter("1 millis")(held.edit(request)) } },
        model: O.some(model)
      })
      const rowShown = () => {
        const expectedSome2 = registry.get(itemsPage).pipe(
          AsyncResult.value,
          O.flatMap((shown) => A.head(shown.data))
        )
        assertTrue(
          O.isSome(expectedSome2),
          "expected registry.get(itemsPage).pipe(AsyncResult.value, O.flatMap((shown) => A.head(shown.data)))"
        )
        return expectedSome2.value
      }
      // Each answer goes through the model's client in process: waited for by what it changes, not by turns.
      const pageRead = Effect.exit(AtomRegistry.getResult(registry, itemsPage, { suspendOnWaiting: true }))
      registry.mount(itemsPage)
      yield* pageRead
      // The model names the item by its own id, and counts its revisions from 1 as created.
      const first = rowShown()
      expect(first).toMatchObject({ sku: item.sku, name: item.name, revision: 1 })
      const id = first.id
      registry.mount(editItemOf(id))
      const toastsBefore = page.toasts.length
      const saveOut = (out: boolean) =>
        AtomRegistry.toStream(registry, saveOutOf(id)).pipe(
          Stream.filter((saving) => saving === out),
          Stream.runHead
        )

      registry.set(
        editItemOf(id),
        ItemSave.make({
          base: first,
          edit: ItemEdit.make(Struct.assign(first, { name: "Hex bolt M6 × 16", revision: first.revision })),
          opened,
          typed
        })
      )
      yield* saveOut(true)
      expect(registry.get(saveOutOf(id))).toBe(true)
      yield* TestClock.adjust("1 millis")
      yield* saveOut(false)
      yield* settle
      // The save has answered and is no longer out, so Edit is offered; the table has not been read again, and its
      // row shows the saved values on the revision before the save.
      expect(registry.get(saveOutOf(id))).toBe(false)
      expect(rowShown()).toMatchObject({ name: "Hex bolt M6 × 16", revision: 1 })

      // The person opens the editor from that row, as the pencil does, and saves again on the editor's base.
      registry.set(
        itemEditorOf(id),
        ItemEditorState.Message.cases.Reopened.make({
          editor: ItemEditorState.State.cases.Open.make({
            base: rowShown(),
            opened,
            initial: typed,
            problems: noProblems,
            notice: O.none()
          })
        })
      )
      const base = yield* ItemEditorState.State.match(registry.get(itemEditorOf(id)), {
        Closed: () => Effect.die(Invariant.make({ message: "the test opened the editor" })),
        Open: (editor) => Effect.succeed(editor.base)
      })
      const again = ItemEdit.make(Struct.assign(base, { name: "Hex bolt M6 × 20", revision: base.revision }))
      registry.set(editItemOf(id), ItemSave.make({ base: StoredItem.make(base), edit: again, opened, typed }))
      yield* saveOut(true)
      yield* TestClock.adjust("1 millis")
      yield* saveOut(false)
      yield* settle

      // Nobody else touched the item: the model kept the second save, on the revision the first one made.
      const refused = A.filter(A.drop(page.toasts, toastsBefore), (said) => said.title === "Changed by someone else")
      expect(refused).toEqual([])
      const kept = yield* held.stored
      expect(kept).toMatchObject({ name: "Hex bolt M6 × 20", revision: 3 })

      yield* Deferred.succeed(late, undefined)
      yield* pageRead
      expect(rowShown()).toMatchObject({ name: "Hex bolt M6 × 20", revision: 3 })
    })
  )
})

describe("an open editor and the server's answers to the item saves", () => {
  it.effect(
    "are one member's: in another organization nothing typed or answered is there, and nothing of it can be sent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const member: {
        (organizationId: string): (id: string) => O.Option<Member>
        (id: string, organizationId: string): O.Option<Member>
      } = dual(2, (id: string, organizationId: string): O.Option<Member> =>
        O.some(
          Member.make({
            id: MemberId.make(id),
            name: DisplayName.make("Dana Whitfield"),
            role: "admin",
            organizationId: OrganizationId.make(organizationId),
            organizationName: DisplayName.make(organizationId)
          })
        )
      )
      const who = Atom.make(member("mem_dana", "org_prairie"))
      const model = yield* itemsModelWith({
        ...itemsModelStart,
        page: () => Effect.succeed(ItemPage.make({ data: [], total: 0, pageCount: 0 }))
      })
      const registry = yield* registryOnTestClock({
        ...registryStart,
        endpoints: {
          items: {
            edit: () => Effect.succeed(Struct.assign(item, { revision: 4 }))
          }
        },
        model: O.some(model),
        signedIn: O.some(who)
      })
      registry.mount(editItemOf(itemId))
      registry.mount(itemEditorOf(itemId))
      registry.set(editItemOf(itemId), save)
      yield* settle
      const editor = ItemEditorState.State.cases.Open.make({
        base: item,
        opened,
        initial: typed,
        problems: noProblems,
        notice: O.none()
      })
      registry.set(itemEditorOf(itemId), ItemEditorState.Message.cases.Reopened.make({ editor }))
      // Dana's save answered at revision 4: her editor opened on the row's revision 3 is on 4.
      expect(
        O.map(
          O.liftPredicate(ItemEditorState.State.guards.Open)(registry.get(itemEditorOf(itemId))),
          (editor) => editor.base.revision
        )
      ).toEqual(O.some(4))
      // The same member, as the session answers when it is asked again: everything stays.
      registry.set(who, member("mem_dana", "org_prairie"))
      expect(
        O.map(
          O.liftPredicate(ItemEditorState.State.guards.Open)(registry.get(itemEditorOf(itemId))),
          (editor) => editor.initial
        )
      ).toEqual(O.some(typed))
      // She switches to her other organization: no editor is open there, and nothing is typed in one.
      registry.set(who, member("mem_dana_northline", "org_northline"))
      expect(registry.get(itemEditorOf(itemId))).toEqual(ItemEditorState.State.cases.Closed.make({}))
      // Opened anew on the row's revision 3: the answer of the other organization's save is not taken for its base.
      registry.set(itemEditorOf(itemId), ItemEditorState.Message.cases.Reopened.make({ editor }))
      expect(
        O.map(
          O.liftPredicate(ItemEditorState.State.guards.Open)(registry.get(itemEditorOf(itemId))),
          (editor) => editor.base.revision
        )
      ).toEqual(O.some(3))
    })
  )

  it.effect(
    "'Edit again' of a save that was not kept opens no editor in another organization, and says why",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const member: {
        (organizationId: string): (id: string) => O.Option<Member>
        (id: string, organizationId: string): O.Option<Member>
      } = dual(2, (id: string, organizationId: string): O.Option<Member> =>
        O.some(
          Member.make({
            id: MemberId.make(id),
            name: DisplayName.make("Dana Whitfield"),
            role: "admin",
            organizationId: OrganizationId.make(organizationId),
            organizationName: DisplayName.make(organizationId)
          })
        )
      )
      const who = Atom.make(member("mem_dana", "org_prairie"))
      const model = yield* itemsModelWith({
        ...itemsModelStart,
        page: () => Effect.succeed(ItemPage.make({ data: [], total: 0, pageCount: 0 }))
      })
      const registry = yield* registryOnTestClock({
        ...registryStart,
        endpoints: {
          items: {
            edit: () =>
              Effect.fail(
                Forbidden.make({
                  detail: AccessReason.cases.MemberRole.make({
                    role: "viewer",
                    organization: "Example Works",
                    required: "editor"
                  }),
                  required: "editor"
                })
              )
          }
        },
        model: O.some(model),
        signedIn: O.some(who)
      })
      registry.mount(editItemOf(itemId))
      registry.set(editItemOf(itemId), save)
      yield* settle
      const said = A.last(page.toasts)
      assertTrue(O.isSome(said), "the failed save recorded a toast")
      const again = said.value.again
      assertTrue(O.isSome(again), "the failed save offers Edit again")
      registry.set(who, member("mem_dana_northline", "org_northline"))
      page.went.length = 0
      again.value()
      expect([
        ItemEditorState.State.guards.Open(registry.get(itemEditorOf(itemId))),
        page.went,
        page.toasts[page.toasts.length - 1]?.title
      ]).toEqual([false, [], "Hex bolt M6 is not in this organization"])
    })
  )
})

describe("the answer of an item's last save", () => {
  it.effect(
    "is let go the moment the person is in another organization, though no editor reads it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      yield* libraryClockFaked
      const member: {
        (organizationId: string): (id: string) => O.Option<Member>
        (id: string, organizationId: string): O.Option<Member>
      } = dual(2, (id: string, organizationId: string): O.Option<Member> =>
        O.some(
          Member.make({
            id: MemberId.make(id),
            name: DisplayName.make("Dana Whitfield"),
            role: "admin",
            organizationId: OrganizationId.make(organizationId),
            organizationName: DisplayName.make(organizationId)
          })
        )
      )
      const who = Atom.make(member("mem_dana", "org_prairie"))
      const model = yield* itemsModelWith({
        ...itemsModelStart,
        page: () => Effect.succeed(ItemPage.make({ data: [], total: 0, pageCount: 0 }))
      })
      const registry = yield* registryOnTestClock({
        ...registryStart,
        endpoints: {
          items: {
            edit: () => Effect.succeed(Struct.assign(item, { revision: 4 }))
          }
        },
        model: O.some(model),
        signedIn: O.some(who),
        idleTTL: O.some(20)
      })
      registry.mount(editItemOf(itemId))
      registry.set(editItemOf(itemId), save)
      yield* afterIdle
      // Answered at revision 4, with no editor open. She is in Northline a while, then back in Prairie.
      registry.set(who, member("mem_dana_northline", "org_northline"))
      yield* afterIdle
      registry.set(who, member("mem_dana", "org_prairie"))
      registry.mount(itemEditorOf(itemId))
      registry.set(
        itemEditorOf(itemId),
        ItemEditorState.Message.cases.Reopened.make({
          editor: ItemEditorState.State.cases.Open.make({
            base: item,
            opened,
            initial: typed,
            problems: noProblems,
            notice: O.none()
          })
        })
      )
      // Nothing of Prairie waited in memory while she was in Northline: the editor opens on the row's revision.
      expect(
        O.map(
          O.liftPredicate(ItemEditorState.State.guards.Open)(registry.get(itemEditorOf(itemId))),
          (editor) => editor.base.revision
        )
      ).toEqual(O.some(3))
    })
  )
})
