/**
 * The item editor's atoms: which editors are open and on what, the save of an item shown at once, and "Edit again".
 * Keep a save alive after its row leaves the table, open "Edit again" on what the person typed with the refusal on its
 * boxes, and use the server's latest accepted revision as the base for the next edit.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { toast } from "sonner"

import { query } from "@beep/browser/Dom.browser"

import { ItemChanged } from "@inventory/catalog-contract/Catalog.contract"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { fitsPastThePage, invalidate, outlivesThePage } from "@inventory/client/Api.runtime"
import { keptOfMember, memberKey } from "@inventory/client/Member.atoms"
import { optimisticWrite } from "@inventory/client/Optimistic.atoms"
import { optimisticChange } from "@inventory/client/Optimistic.rules"
import { Problems, noProblems } from "@inventory/form/values/Problems.value"
import { sameMemberKey } from "@inventory/kernel/Member"
import { navigate } from "@inventory/ui/Route.browser"

import { catalogKeys } from "./Catalog.data.ts"
import type { CatalogClient } from "./Catalog.runtime.ts"
import { catalogApi } from "./Catalog.runtime.ts"
import type { ItemSaveFailure, ItemSaving } from "./ItemEdit.form.ts"
import { ItemBoxes, boxesOf, encodeBoxesOf, itemEditForm, keepChangedBoxes } from "./ItemEdit.form.ts"
import { itemsPage } from "./Items/Items.atoms.ts"

/** An editor is closed, or open on its base, typed boxes, and opening problems. */
export const EditorState = S.TaggedUnion({
  Closed: {},
  Open: {
    base: S.Opaque<StoredItem>()(StoredItem.annotateKey({ description: "The item and revision this form edits" })),
    opened: S.toEncoded(ItemBoxes).annotateKey({ description: "The stored values shown before the person typed" }),
    initial: S.toEncoded(ItemBoxes).annotateKey({ description: "All fields as entered" }),
    problems: S.Opaque<Problems>()(Problems.annotateKey({ description: "The refusal that the editor opens with" })),
    notice: S.Option(S.String).annotateKey({ description: "Why another person changed the item before this save" })
  }
}).annotate({ description: "An item editor is closed, or open with its required item and typed form" })
export type EditorState = typeof EditorState.Type
export declare namespace EditorState {
  export type Closed = Extract<EditorState, { readonly _tag: "Closed" }>
  export namespace Closed {
    export interface Encoded {
      readonly _tag: "Closed"
    }
  }
  export type Open = Extract<EditorState, { readonly _tag: "Open" }>
  export namespace Open {
    export interface Encoded {
      readonly _tag: "Open"
      readonly base: StoredItem.Encoded
      readonly opened: ItemBoxes.Encoded
      readonly initial: ItemBoxes.Encoded
      readonly problems: Problems.Encoded
      readonly notice: O.Option<string>
    }
  }
  export type Encoded = Closed.Encoded | Open.Encoded
}

export type OpenEditor = EditorState.Open

/** The item with an edit's values in it: what the table shows the moment the person saves. */
const withEdit: {
  (edit: ItemEdit): (item: StoredItem) => StoredItem
  (item: StoredItem, edit: ItemEdit): StoredItem
} = dual(2, (item: StoredItem, edit: ItemEdit): StoredItem => {
  const { revision: _revision, ...values } = edit
  return StoredItem.make({ ...item, ...values }, { disableChecks: true })
})

/** Every fetched page of items, with `item` in place of the row that has its id. */
const putItem: {
  (item: StoredItem): (page: ItemPage) => ItemPage
  (page: ItemPage, item: StoredItem): ItemPage
} = dual(2, (page: ItemPage, item: StoredItem): ItemPage => ({
  ...page,
  data: A.map(page.data, (row) => (row.id === item.id ? item : row))
}))

const isItemChanged = S.is(ItemChanged)

/** `ItemChanged`: someone saved this item between the person opening it and saving it. */
const changedMeanwhile = (error: unknown): O.Option<StoredItem> =>
  O.map(O.liftPredicate(isItemChanged)(error), (changed) => changed.item)

/** An editor with nothing in it. */
export const closedEditor = EditorState.cases.Closed.make({})

/**
 * The editors that are open, by item. Kept for the page's life, and small: an editor is in it only while its dialog
 * is open. A save outlives the row that pressed it (the person pages on, or opens another screen), so "Edit again"
 * on a save that failed must find its editor whether or not the row is drawn; held with the row, it was gone. What an
 * editor opens on is one member's: another member, or another organization, has none open.
 */
const openEditors = keptOfMember(() => HashMap.empty<string, OpenEditor>())

/**
 * What the server answered to the last save of each item: the item as stored, at its new revision. Kept while the same
 * member is signed in, also while that is asked again, and shown to nobody else: a page left for another person's, or a
 * sign-in page, is loaded anew, and another organization the person switches to starts with none. A save is counted
 * out until it answers, but the item's row is read again only after that item's last write in flight has answered
 * (each item's editor counts its own), and until then it shows the saved values on the old revision; an editor opened
 * in between takes its revision from here, or its save goes out on the old one and is refused as someone else's.
 */
const savedItems = keptOfMember(() => HashMap.empty<string, StoredItem>())

/** The newer of the item an editor was opened on and the server's answer to its last save: the base of the next. */
const newerOf: {
  (saved: O.Option<StoredItem>): (base: StoredItem) => StoredItem
  (base: StoredItem, saved: O.Option<StoredItem>): StoredItem
} = dual(2, (base: StoredItem, saved: O.Option<StoredItem>): StoredItem =>
  O.match(saved, { onNone: () => base, onSome: (answer) => (answer.revision > base.revision ? answer : base) })
)

/**
 * One item's editor: closed with nothing in it until it is opened, and again once it is closed. Its base is never
 * older than the last save's answer, whether that answer came before the editor opened or while it was open.
 */
export const itemEditor = Atom.family((id: string) =>
  Atom.writable(
    (get) => {
      const saved = HashMap.get(get(savedItems), id)
      return O.match(HashMap.get(get(openEditors), id), {
        onNone: () => closedEditor,
        onSome: (editor) => ({ ...editor, base: newerOf(editor.base, saved) })
      })
    },
    (ctx, next: EditorState) =>
      ctx.set(
        openEditors,
        EditorState.guards.Open(next)
          ? HashMap.set(ctx.get(openEditors), id, next)
          : HashMap.remove(ctx.get(openEditors), id)
      )
  )
)

/**
 * Opens one item's editor on the item as it stands: its boxes as the form's codec writes them, nothing marked and no
 * notice. Pressed from the row's Edit.
 */
export const openEditor = Atom.family((id: string) =>
  Atom.fn<StoredItem>()(
    Effect.fnUntraced(function* (item: StoredItem): Effect.fn.Return<void, S.SchemaError, AtomRegistry.AtomRegistry> {
      const registry = yield* AtomRegistry.AtomRegistry
      const initial = yield* boxesOf(item)
      registry.set(
        itemEditor(id),
        EditorState.cases.Open.make({ base: item, opened: initial, initial, problems: noProblems, notice: O.none() })
      )
    })
  )
)

/**
 * The items with a save on its way, each with how many. Kept for the page's life: a save runs to its end after the
 * row that pressed it has left, and the row that comes back must still read it as out, or it would offer Edit on
 * the revision the first save is about to move.
 */
const savesOut = Atom.make(HashMap.empty<string, number>()).pipe(Atom.keepAlive)

/** True while a save of this item is on its way, wherever it was pressed from. */
export const saveOut = Atom.family((id: string) => Atom.map(savesOut, HashMap.has(id)))

/** One save of an item: the base revision, the edit, and the encoded boxes before and after typing. */
export class ItemSave extends S.Opaque<ItemSave, { readonly brand: unique symbol }>()(
  S.Struct({
    base: StoredItem,
    edit: ItemEdit,
    opened: S.toEncoded(ItemBoxes),
    typed: S.toEncoded(ItemBoxes)
  }).annotate({ identifier: "ItemSave", description: "The item edit, its base item and both encoded form snapshots" })
) {}

export declare namespace ItemSave {
  export interface Encoded {
    readonly base: StoredItem.Encoded
    readonly edit: ItemEdit.Encoded
    readonly opened: ItemBoxes.Encoded
    readonly typed: ItemBoxes.Encoded
  }
}

/** Where the Items table is, and how its address names a search. */
const itemsAddress = "/items"

/** The notice shown above the boxes after Edit again combines the two edits. */
const itemChangedNotice =
  "The boxes you changed still show what you entered. The other boxes show the latest saved values. Review them before saving."

/**
 * "Edit again" on a save that was not kept opens the prepared draft. When the item's row is not on screen
 * (they paged on, or opened another screen meanwhile) they are taken to it: the Items table, searched for its SKU.
 * Only where it was saved: after a switch of organization the item is not this one's, and the press says so.
 */
const editAgain = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly editor: OpenEditor
}): (() => void) => {
  const { editor, registry } = input
  const { base } = editor
  const savedAs = registry.get(memberKey)
  return () => {
    if (!sameMemberKey(registry.get(memberKey), savedAs)) {
      toast.error(`${base.name} is not in this organization`, {
        description: "It belongs to the one you were in when you saved it. Switch back to it, and edit it there."
      })
      return
    }
    registry.set(itemEditor(base.id), editor)
    const drawn = O.isSome(query({ selector: `[data-edit-item="${CSS.escape(base.id)}"]`, root: document }))
    if (!drawn) navigate(`${itemsAddress}?search=${encodeURIComponent(base.sku)}`, { replace: false })
  }
}

/** An edit as the JSON text that goes on the wire, to weigh it before it is sent; none when it cannot be encoded. */
const editOnTheWire = S.encodeOption(S.fromJsonString(S.toCodecJson(ItemEdit)))

/** The request that saves one item, counted as out from when it is sent until it has answered or failed. */
const sendEdit = (id: StoredItem["id"]) =>
  Effect.fnUntraced(function* (
    save: ItemSave
  ): Effect.fn.Return<StoredItem, ItemSaveFailure, AtomRegistry.AtomRegistry | CatalogClient> {
    const registry = yield* AtomRegistry.AtomRegistry
    const count = (by: number) =>
      registry.update(savesOut, (out) => {
        const next = O.match(HashMap.get(out, id), { onNone: () => by, onSome: (count) => count + by })
        return next > 0 ? HashMap.set(out, id, next) : HashMap.remove(out, id)
      })
    count(1)
    // Sent so that it reaches the server even when the page is left right after Save, while the browser can keep it:
    // a description may be long enough (32,767 characters) to weigh more than that, and is then sent as before.
    const kept = O.exists(editOnTheWire(save.edit), fitsPastThePage)
    return yield* catalogApi
      .send((api) => {
        const edit = api.items.edit({ params: { id }, payload: save.edit })
        return kept ? outlivesThePage(edit) : edit
      })
      .pipe(Effect.ensuring(Effect.sync(() => count(-1))))
  })

/**
 * Saving one item. Optimistic: the row shows the new values at once, and a refusal takes them back with the reason,
 * offering "Edit again" with what the person typed and the refusal on its boxes. Afterwards the item's import
 * (whether it can still be taken back), the filters' values and the audit trail are asked again. Someone else's save
 * in between supplies the revision and values for every box the person left alone.
 */
export const editItem = Atom.family((id: StoredItem["id"]) =>
  optimisticWrite({
    send: sendEdit(id),
    changes: [
      optimisticChange(itemsPage, (page: ItemPage, save: ItemSave) => {
        const row = A.findFirst(page.data, (entry) => entry.id === id)
        return O.match(row, { onNone: () => page, onSome: (found) => putItem(page, withEdit(found, save.edit)) })
      })
    ],
    failed: (save) => `${save.base.name} was not saved.`,
    retry: dual(3, (save: ItemSave, registry: AtomRegistry.AtomRegistry, cause: Cause.Cause<ItemSaveFailure>) => ({
      label: "Edit again",
      onClick: editAgain({
        registry,
        editor: EditorState.cases.Open.make({
          base: save.base,
          opened: save.opened,
          initial: save.typed,
          problems: itemEditForm.refusal(cause),
          notice: O.none()
        })
      })
    })),
    settled: O.some([...catalogKeys.imports, ...catalogKeys.itemFacets, ...catalogKeys.activity]),
    onAnswer: dual(3, (saved: StoredItem, _save: ItemSave, registry: AtomRegistry.AtomRegistry): void => {
      // An editor open on this item now, or opened before the row is read again, is on the saved revision.
      registry.update(savedItems, (held) => HashMap.set(held, id, saved))
      toast.success(`Saved ${saved.sku}`)
    }),
    onRefused: dual(3, (error: ItemSaveFailure, save: ItemSave, registry: AtomRegistry.AtomRegistry): boolean =>
      O.match(changedMeanwhile(error), {
        onNone: () => false,
        onSome: (now) => {
          invalidate(catalogKeys.items)
          const latest = encodeBoxesOf(now)
          const retry = Result.isSuccess(latest)
            ? {
                action: {
                  label: "Edit again",
                  onClick: editAgain({
                    registry,
                    editor: EditorState.cases.Open.make({
                      base: now,
                      opened: latest.success,
                      initial: keepChangedBoxes(save.typed, save.opened, latest.success),
                      problems: noProblems,
                      notice: O.some(itemChangedNotice)
                    })
                  })
                }
              }
            : {}
          toast.error("Changed by someone else", {
            description: `${now.name} was changed by someone else just before you saved, so your change was not saved. Their values are showing.`,
            ...retry
          })
          return true
        }
      })
    )
  })
)

/** Saves from the editor's current base, including any revision the server answered while it was open. */
export const saveEditor = Atom.family((id: StoredItem["id"]) =>
  Atom.fnSync<ItemSaving>()((save, ctx) => {
    const editor = ctx.registry.get(itemEditor(id))
    if (EditorState.guards.Open(editor)) {
      const { base, opened } = editor
      ctx.set(itemEditor(id), closedEditor)
      ctx.set(
        editItem(id),
        ItemSave.make({
          base,
          edit: ItemEdit.make({ ...save.edited, revision: base.revision }),
          opened,
          typed: save.typed
        })
      )
    }
  })
)

/** Keeps the whole typed draft when an open editor's row leaves and comes back. */
export const keepDraft = Atom.family((id: StoredItem["id"]) =>
  Atom.fnSync<ItemBoxes.Encoded>()((initial, ctx) => {
    const editor = ctx.registry.get(itemEditor(id))
    if (EditorState.guards.Open(editor)) ctx.set(itemEditor(id), { ...editor, initial })
  })
)
