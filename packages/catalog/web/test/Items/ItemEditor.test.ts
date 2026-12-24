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
import { assertDefined, assertExitSuccess, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import type * as Cause from "effect/Cause"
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
import * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as RpcClientError from "effect/rpc/RpcClientError"
import * as TestClock from "effect/testing/TestClock"

import * as Domain from "@alchemy.run/domain"
import { FieldApi, FormApi } from "@tanstack/react-form"
import { vi } from "vitest"

import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { ItemPage, ItemPageRow, ModelItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import { ItemChanged } from "@inventory/catalog-domain/Item/commands/EditItem.command"
import { ItemValues } from "@inventory/catalog-domain/Item/values/ItemValues.value"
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
import { MemberId, OrganizationId, RequestId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Member } from "@inventory/kernel/Member"
import { DisplayName } from "@inventory/kernel/Text"

import { EditedItem, ItemSaving, itemEditForm } from "../../src/Items/ItemEdit.form.ts"
import {
  itemOnTheModel,
  itemsModelStart,
  itemsModelWith,
  registryOnTestClock,
  registryStart
} from "../support/catalog.ts"
import { receipt, save } from "../support/itemSave.ts"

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

const { base: item, edit, opened, typed, commandId, organizationId } = save
const itemId = item.id
const refused = NotPermitted.make({ required: "editor" })

type Edit = typeof itemsModelStart.edit
type Answer = Effect.Success<ReturnType<Edit>>
type Refusal = Effect.Error<ReturnType<Edit>> | HttpApiError.BadRequestProblem
type Request = { readonly commandId: string | undefined; readonly input: Parameters<Edit>[0] }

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
const signedIn = Atom.make(member("mem_dana", "org_prairie"))

/** The command can answer independently of the projection, including a field problem from the transport. */
const world = Effect.fnUntraced(function* (): Effect.fn.Return<
  {
    readonly registry: AtomRegistry.AtomRegistry
    readonly out: () => Deferred.Deferred<Answer, Refusal>
    readonly requests: ReadonlyArray<Request>
    readonly keptAlive: ReadonlyArray<boolean>
    readonly server: MutableRef.MutableRef<ItemPageRow>
    readonly behind: MutableRef.MutableRef<boolean>
    readonly waits: ReadonlyArray<unknown>
  },
  never,
  Scope.Scope
> {
  const answers: Array<Deferred.Deferred<Answer, Refusal>> = []
  const requests: Array<Request> = []
  const keptAlive: Array<boolean> = []
  const server = MutableRef.make(item)
  const behind = MutableRef.make(false)
  const waits: Array<unknown> = []
  const model = yield* itemsModelWith({
    ...itemsModelStart,
    page: (_input, options) =>
      Effect.suspend(() => {
        waits.push(options?.atLeast)
        if (MutableRef.get(behind)) {
          return Effect.fail(
            Domain.ConsistencyTimeout.make({
              stream: receipt.stream,
              version: receipt.version,
              view: "ItemRows",
              key: itemId
            })
          )
        }
        return Effect.succeed(ModelItemPage.make({ data: [MutableRef.get(server)], total: 1, pageCount: 1 }))
      })
  })
  // The field problem exercises the form's request validation path outside the model's declared refusals.
  const EditItem = (...[input, options]: Parameters<Edit>) =>
    FetchHttpClient.RequestInit.pipe(
      Effect.serviceOption,
      Effect.flatMap((init) => {
        requests.push({ input, commandId: options?.commandId })
        keptAlive.push(O.exists(init, (given) => given.keepalive === true))
        const answer = Deferred.makeUnsafe<Answer, Refusal>()
        answers.push(answer)
        return Deferred.await(answer)
      })
    )
  const registry = yield* registryOnTestClock({
    ...registryStart,
    endpoints: {},
    signedIn: O.some(signedIn),
    model: O.some(Object.assign(model, { EditItem })),
    idleTTL: O.some(20)
  })
  const out = () => {
    const answer = answers[answers.length - 1]
    assertDefined(answer)
    return answer
  }
  return { registry, out, requests, keptAlive, server, behind, waits }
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
    const base = yield* S.encodeEffect(ItemPageRow)(item)
    const payload = yield* ItemEdit.encodeEffect(edit)
    expect(encoded).toEqual({
      base,
      commandId,
      organizationId,
      expect: item.version,
      edit: payload,
      opened,
      typed
    })
  })
)

describe("Save, Edit again, then Save", () => {
  it.effect(
    "rolls back the pending row, reopens on the typed values and a refused box, then keeps the corrected edit",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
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

      const again = yield* A.last(page.toasts).pipe(
        O.flatMap((said) => said.again),
        Effect.fromOption
      )
      page.drawn = true
      again()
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
        ItemPageRow.make(
          Struct.assign(item, {
            name: typed.name,
            unitCost: BigDecimal.make(22n, 2),
            version: receipt.reply.version,
            revision: 4
          })
        )
      )
      yield* Deferred.succeed(out(), receipt)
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

describe("delivery of one Save", () => {
  it.effect(
    "resends the identical command after losing its receipt and edits the stored item only once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const held = yield* itemOnTheModel(item)
      const first = yield* held.stored
      const lost = RpcClientError.RpcClientError.make({
        reason: HttpClientError.HttpClientErrorSchema.fromHttpClientError(
          new HttpClientError.HttpClientError({
            reason: new HttpClientError.TransportError({
              request: HttpClientRequest.post("http://localhost/catalog"),
              cause: new TypeError("Failed to fetch")
            })
          })
        )
      })
      const attempts: Array<Request> = []
      const answers: Array<Answer> = []
      const dropped = yield* Deferred.make<void>()
      const model: typeof held.member = {
        ...held.member,
        EditItem: (input, options) =>
          held.member.EditItem(input, options).pipe(
            Effect.flatMap((answer) => {
              attempts.push({ input, commandId: options?.commandId })
              answers.push(answer)
              return answers.length === 1
                ? Deferred.succeed(dropped, undefined).pipe(Effect.andThen(Effect.fail(lost)))
                : Effect.succeed(answer)
            })
          ),
        ItemsPage: (input, options) => held.stored.pipe(Effect.andThen(held.member.ItemsPage(input, options)))
      }
      const registry = yield* registryOnTestClock({
        ...registryStart,
        endpoints: {},
        model: O.some(model),
        signedIn: O.some(signedIn)
      })
      const send = editItemOf(first.id)
      registry.mount(send)
      registry.set(send, ItemSave.make(Struct.assign(save, { base: first, expect: first.version })))
      yield* Deferred.await(dropped)
      yield* settle
      yield* TestClock.adjust("480 millis")
      const result = yield* Effect.exit(AtomRegistry.getResult(registry, send, { suspendOnWaiting: true }))
      const firstAnswer = answers[0]
      assertDefined(firstAnswer)
      assertExitSuccess(result, firstAnswer.reply)
      expect(attempts).toHaveLength(2)
      expect(attempts[0]).toEqual(attempts[1])
      expect(attempts[0]).toMatchObject({ commandId, input: { expect: first.version, organizationId } })
      expect(answers[0]).toEqual(answers[1])
      expect(answers[1]?.reply.wrote).toBe(true)
      const saved = yield* held.stored
      expect(saved).toMatchObject({ name: typed.name, revision: 2, version: answers[0]?.reply.version })
    })
  )

  it.effect(
    "keeps showing the edit through two page timeouts, then settles without another command or warning",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world()
      const { registry } = t
      const before = page.toasts.length
      registry.mount(itemsPage)
      registry.mount(editItemOf(itemId))
      yield* settle
      MutableRef.set(t.behind, true)
      registry.set(editItemOf(itemId), save)
      yield* settle
      const names: Array<string> = []
      const stop = registry.subscribe(
        itemsPage,
        (result) => {
          const row = result.pipe(
            AsyncResult.value,
            O.flatMap((value) => A.head(value.data))
          )
          O.map(row, (shown) => names.push(shown.name))
        },
        { immediate: true }
      )
      yield* Deferred.succeed(t.out(), receipt)
      yield* settle
      yield* TestClock.adjust("400 millis")
      yield* settle
      expect(A.takeRight(t.waits, 2)).toEqual([receipt.commits, receipt.commits])
      expect(registry.get(itemsPage).waiting).toBe(true)
      expect(AsyncResult.isSuccess(registry.get(itemsPage))).toBe(true)
      expect(registry.get(saveOutOf(itemId))).toBe(false)
      expect(registry.get(itemsPage.pending)).toHaveLength(1)
      MutableRef.set(
        t.server,
        ItemPageRow.make(
          Struct.assign(item, {
            name: typed.name,
            unitCost: edit.unitCost,
            version: receipt.reply.version,
            revision: 4
          })
        )
      )
      MutableRef.set(t.behind, false)
      yield* TestClock.adjust("400 millis")
      yield* settle
      stop()
      expect(A.dedupe(names)).toEqual([typed.name])
      expect(A.last(t.waits)).toEqual(O.some(receipt.commits))
      expect(registry.get(itemsPage.pending)).toEqual([])
      expect(registry.get(itemsPage).waiting).toBe(false)
      expect(t.requests).toHaveLength(1)
      expect(page.toasts).toHaveLength(before)
    })
  )

  it.effect(
    "a no-op keeps the opened version for the next Save",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world()
      t.registry.mount(editItemOf(itemId))
      t.registry.set(
        editItemOf(itemId),
        ItemSave.make(Struct.assign(save, { edit: ItemEdit.make(item), typed: opened }))
      )
      yield* settle
      yield* Deferred.succeed(t.out(), { ...receipt, commits: [], reply: { version: item.version, wrote: false } })
      yield* settle
      t.registry.set(openEditorOf(itemId), item)
      const { form } = openForm(t.registry)
      form.setFieldValue("name", typed.name)
      t.registry.set(itemEditForm.pressOf(form), form)
      yield* settle
      expect(t.requests[1]?.input.expect).toBe(item.version)
      expect(t.requests[1]?.commandId).not.toBe(commandId)
    })
  )

  it.effect(
    "a reused command id stops delivery and offers the untouched draft",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const t = yield* world()
      t.registry.mount(editItemOf(itemId))
      t.registry.set(editItemOf(itemId), save)
      yield* settle
      yield* Deferred.fail(t.out(), Domain.CommandIdReused.make({ commandId }))
      yield* TestClock.adjust("5 seconds")
      yield* settle
      expect(t.requests).toHaveLength(1)
      const said = page.toasts[page.toasts.length - 1]
      assertDefined(said)
      expect(said.title).toBe("The save could not be sent")
      const again = yield* Effect.fromOption(said.again)
      again()
      const editor = t.registry.get(itemEditorOf(itemId))
      assertTrue(ItemEditorState.State.guards.Open(editor))
      expect(editor.initial).toEqual(typed)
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
      yield* Deferred.succeed(t.out(), receipt)
      yield* settle
      // 20,000 characters of "é" are 40,000 bytes on the wire, over the 32 KiB a kept request is given here.
      const long = ItemEdit.make(Struct.assign(edit, { revision: 4, description: O.some(Str.repeat(20_000)("é")) }))
      t.registry.set(
        editItemOf(itemId),
        ItemSave.make(
          Struct.assign(save, {
            base: Struct.assign(item, { revision: 4, version: receipt.reply.version }),
            expect: receipt.reply.version,
            commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c62"),
            edit: long
          })
        )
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
      yield* Deferred.succeed(t.out(), receipt)
      yield* settle
      expect(t.registry.get(saveOutOf(itemId))).toBe(false)
    })
  )

  it.effect(
    "opens again on what the person typed, and takes them to the item when its row is not drawn",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      yield* libraryClockFaked
      const t = yield* world()
      const row = t.registry.mount(editItemOf(itemId))
      t.registry.set(editItemOf(itemId), save)
      yield* settle
      row()
      yield* afterIdle
      // The save is refused after the row has gone: the toast still says so, and offers "Edit again".
      yield* Deferred.fail(t.out(), refused)
      yield* settle
      const said = page.toasts[page.toasts.length - 1]
      assertDefined(said)
      const description = yield* Effect.fromOption(said.description)
      expect(description).toContain("Hex bolt M6 was not saved.")
      expect(t.registry.get(saveOutOf(itemId))).toBe(false)

      page.went.length = 0
      const again = yield* Effect.fromOption(said.again)
      again()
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
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Cause.NoSuchElementError, Scope.Scope> {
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
      expect(requests).toMatchObject([{ input: { expect: "initial" } }])
      const original = requests[0]
      assertDefined(original)
      expect(ItemValues.FromJson.decodeOption(original.input.values)).toMatchObject({ value: { quantityOnHand: 500 } })
      const theirs = ItemPageRow.make(Struct.assign(item, { quantityOnHand: 501, version: "another" }))
      MutableRef.set(server, theirs)
      const fields = yield* ItemFields.WriteFromJson.encodeEffect(fieldsOf(theirs))
      yield* Deferred.fail(out(), ItemChanged.make({ fields, aisle: "", version: theirs.version }))
      yield* answered
      const said = page.toasts[page.toasts.length - 1]
      assertDefined(said)
      expect(said.title).toBe("Changed by someone else")
      page.drawn = true
      page.went.length = 0
      const again = yield* Effect.fromOption(said.again)
      again()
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
      const retry = requests[1]
      assertDefined(retry)
      expect(retry.commandId).not.toBe(original.commandId)
      expect(retry.input.expect).toBe(theirs.version)
      expect(ItemValues.FromJson.decodeOption(retry.input.values)).toMatchObject({
        value: { name: typed.name, unitCost: BigDecimal.make(21n, 2), quantityOnHand: 501 }
      })
      MutableRef.set(
        server,
        ItemPageRow.make(
          Struct.assign(theirs, {
            name: typed.name,
            unitCost: BigDecimal.make(21n, 2),
            revision: 5,
            version: receipt.reply.version
          })
        )
      )
      yield* Deferred.succeed(out(), receipt)
      yield* answered
      expect(ItemEditorState.State.guards.Closed(registry.get(itemEditorOf(itemId)))).toBe(true)
    })
  )
})

describe("an item edited again after its save has answered, before the table is read again", () => {
  it.effect(
    "is saved on the revision the first save made, not refused as someone else's change",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      // The item is the catalog's real model's, in memory: `Item` takes an edit only on the version of the revision it
      // was made on, and refuses any other as changed since. The server answers a moment after the request (an answer
      // is never in the same tick as the press). The table's first read answers at once; every read after it (the one
      // a save asks for) waits until the test lets it through.
      const held = yield* itemOnTheModel(item)
      const reads = MutableRef.make(0)
      const late = Deferred.makeUnsafe<void>()
      const { member } = held
      const sent: Array<Request["input"]> = []
      const versions: Array<string> = []
      const model: typeof member = {
        ...member,
        EditItem: (input, options) => {
          sent.push(input)
          return member.EditItem(input, options).pipe(
            Effect.tap((answer) => Effect.sync(() => versions.push(answer.reply.version))),
            answersAfter("1 millis")
          )
        },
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
        endpoints: {},
        signedIn: O.some(signedIn),
        model: O.some(model)
      })
      const rowShown = () =>
        registry.get(itemsPage).pipe(
          AsyncResult.value,
          O.flatMap((shown) => A.head(shown.data)),
          O.filter(ItemPageRow.is),
          Effect.fromOption
        )
      // Each answer goes through the model's client in process: waited for by what it changes, not by turns.
      const pageRead = Effect.exit(AtomRegistry.getResult(registry, itemsPage, { suspendOnWaiting: true }))
      registry.mount(itemsPage)
      yield* pageRead
      // The model names the item by its own id, and counts its revisions from 1 as created.
      const first = yield* rowShown()
      expect(first).toMatchObject({ sku: item.sku, name: item.name, revision: 1 })
      const id = first.id
      registry.mount(editItemOf(id))
      const toastsBefore = page.toasts.length
      const saveOut = (out: boolean) =>
        AtomRegistry.toStream(registry, saveOutOf(id)).pipe(
          Stream.filter((saving) => saving === out),
          Stream.runHead
        )

      registry.mount(saveEditorOf(id))
      registry.set(openEditorOf(id), first)
      registry.set(saveEditorOf(id), ItemSaving.make({ edited: EditedItem.make(edit), typed }))
      yield* saveOut(true)
      expect(registry.get(saveOutOf(id))).toBe(true)
      yield* TestClock.adjust("1 millis")
      yield* saveOut(false)
      yield* settle
      // The save has answered and is no longer out, so Edit is offered; the table has not been read again, and its
      // row shows the saved values on the revision before the save.
      expect(registry.get(saveOutOf(id))).toBe(false)
      const pendingRow = yield* rowShown()
      expect(pendingRow).toMatchObject({ name: "Hex bolt M6 × 16", revision: 1 })

      // The person opens the editor from that row, as the pencil does, and saves again on the editor's base.
      registry.set(openEditorOf(id), pendingRow)
      const base = yield* ItemEditorState.State.match(registry.get(itemEditorOf(id)), {
        Closed: () => Effect.die(Invariant.make({ message: "the test opened the editor" })),
        Open: (editor) => Effect.succeed(editor.base)
      })
      expect(base.version).toBe(versions[0])
      const next = { ...typed, name: "Hex bolt M6 × 20" }
      const edited = EditedItem.make(Struct.assign(base, { name: next.name }))
      registry.set(saveEditorOf(id), ItemSaving.make({ edited, typed: next }))
      yield* saveOut(true)
      yield* TestClock.adjust("1 millis")
      yield* saveOut(false)
      yield* settle

      // Nobody else touched the item: the model kept the second save, on the revision the first one made.
      const refused = A.filter(A.drop(page.toasts, toastsBefore), (said) => said.title === "Changed by someone else")
      expect(refused).toEqual([])
      expect(A.map(sent, (input) => input.expect)).toEqual([first.version, versions[0]])
      // An independent press from a stale tab would put the first name back. The same model must refuse it,
      // even while the table is still waiting. A model accepting every version would pass both saves above.
      const original = yield* Effect.fromOption(A.head(sent))
      const stale = yield* member.EditItem(original, { commandId: "stale-tab" }).pipe(Effect.flip, Effect.orDie)
      assertTrue(ItemChanged.is(stale), "the tab still has the first revision")
      expect(stale.version).toBe(versions[1])
      const kept = yield* held.stored
      expect(kept).toMatchObject({ name: "Hex bolt M6 × 20", revision: 3 })

      yield* Deferred.succeed(late, undefined)
      yield* pageRead
      const settledRow = yield* rowShown()
      expect(settledRow).toMatchObject({ name: "Hex bolt M6 × 20", revision: 3 })
    })
  )
})

describe("an open editor and the server's answers to the item saves", () => {
  it.effect(
    "are one member's: in another organization nothing typed or answered is there, and nothing of it can be sent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const who = Atom.make(member("mem_dana", "org_prairie"))
      const model = yield* itemsModelWith({
        ...itemsModelStart,
        edit: () => Effect.succeed(receipt),
        page: () => Effect.succeed(ItemPage.make({ data: [], total: 0, pageCount: 0 }))
      })
      const registry = yield* registryOnTestClock({
        ...registryStart,
        endpoints: {},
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
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const who = Atom.make(member("mem_dana", "org_prairie"))
      const model = yield* itemsModelWith({
        ...itemsModelStart,
        edit: () => Effect.fail(refused),
        page: () => Effect.succeed(ItemPage.make({ data: [], total: 0, pageCount: 0 }))
      })
      const registry = yield* registryOnTestClock({
        ...registryStart,
        endpoints: {},
        model: O.some(model),
        signedIn: O.some(who)
      })
      registry.mount(editItemOf(itemId))
      registry.set(editItemOf(itemId), save)
      yield* settle
      const again = yield* A.last(page.toasts).pipe(
        O.flatMap((said) => said.again),
        Effect.fromOption
      )
      registry.set(who, member("mem_dana_northline", "org_northline"))
      page.went.length = 0
      again()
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
      const who = Atom.make(member("mem_dana", "org_prairie"))
      const model = yield* itemsModelWith({
        ...itemsModelStart,
        edit: () => Effect.succeed(receipt),
        page: () => Effect.succeed(ItemPage.make({ data: [], total: 0, pageCount: 0 }))
      })
      const registry = yield* registryOnTestClock({
        ...registryStart,
        endpoints: {},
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
