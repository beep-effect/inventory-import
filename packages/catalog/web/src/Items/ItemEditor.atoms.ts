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

import { query } from "@beep/browser/Dom"
import { perKey } from "@beep/browser/PerKey"

import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { fitsPastThePage, invalidate, outlivesThePage } from "@inventory/client/Api.runtime"
import { keptOfMember, memberKey } from "@inventory/client/Member.atoms"
import { optimisticWrite } from "@inventory/client/Optimistic.atoms"
import { optimisticChange } from "@inventory/client/Optimistic.rules"
import { readerWording } from "@inventory/client/Reader.atoms"
import { noProblems } from "@inventory/form/values/Problems.value"
import { sameMemberKey } from "@inventory/kernel/Member"
import { navigate } from "@inventory/ui/Route.browser"

import { catalogKeys } from "../Catalog.data.ts"
import type { CatalogClient } from "../Catalog.runtime.ts"
import { catalogApi } from "../Catalog.runtime.ts"
import type { ItemSaveFailure, ItemSaving } from "./ItemEdit.form.ts"
import type { ItemBoxes } from "./ItemEdit.form.ts"
import { boxesOf, encodeBoxesOf, itemEditFormFor, keepChangedBoxes } from "./ItemEdit.form.ts"
import { changedMeanwhile, newerOf, putItem, withEdit } from "./ItemEditor.rules.ts"
import * as ItemEditorState from "./ItemEditor.state.ts"
import { itemsPage } from "./Items.atoms.ts"
import type { ItemSave } from "./values/ItemSave.value.ts"

/**
 * The editors that are open, by item. Kept for the page's life, and small: an editor is in it only while its dialog
 * is open. A save outlives the row that pressed it (the person pages on, or opens another screen), so "Edit again"
 * on a save that failed must find its editor whether or not the row is drawn; held with the row, it was gone. What an
 * editor opens on is one member's: another member, or another organization, has none open.
 */
const openEditors = keptOfMember(() => HashMap.empty<string, ItemEditorState.State.Open>())

/**
 * What the server answered to the last save of each item: the item as stored, at its new revision. Kept while the same
 * member is signed in, also while that is asked again, and shown to nobody else: a page left for another person's, or a
 * sign-in page, is loaded anew, and another organization the person switches to starts with none. A save is counted
 * out until it answers, but the item's row is read again only after that item's last write in flight has answered
 * (each item's editor counts its own), and until then it shows the saved values on the old revision; an editor opened
 * in between takes its revision from here, or its save goes out on the old one and is refused as someone else's.
 */
const savedItems = keptOfMember(() => HashMap.empty<string, StoredItem>())

/**
 * One item's editor: closed with nothing in it until it is opened, and again once it is closed. Its base is never
 * older than the last save's answer, whether that answer came before the editor opened or while it was open.
 *
 * @category constructors
 */
export const itemEditorOf = perKey(
  (id: StoredItem["id"]): Atom.Writable<ItemEditorState.State, ItemEditorState.Message> =>
    Atom.writable(
      (get) => {
        const saved = HashMap.get(get(savedItems), id)
        return get(openEditors).pipe(
          HashMap.get(id),
          O.match({
            onNone: () => ItemEditorState.initial,
            onSome: (editor) => ({ ...editor, base: newerOf(editor.base, saved) })
          })
        )
      },
      (ctx, message) => {
        const current = ctx.get(itemEditorOf(id))
        const { state, intents } = ItemEditorState.update(current, message)
        if (state !== current) {
          const held = ctx.get(openEditors)
          ctx.set(
            openEditors,
            ItemEditorState.State.guards.Open(state) ? HashMap.set(held, id, state) : HashMap.remove(held, id)
          )
        }
        for (const intent of intents) ctx.set(editItemOf(id), intent.save)
      }
    )
)

/**
 * Opens one item's editor on the item as it stands: its boxes as the form's codec writes them, nothing marked and no
 * notice. Pressed from the row's Edit.
 *
 * @category constructors
 */
export const openEditorOf = perKey((id: StoredItem["id"]) =>
  Atom.fn<StoredItem>()(
    Effect.fnUntraced(function* (item: StoredItem): Effect.fn.Return<void, S.SchemaError, AtomRegistry.AtomRegistry> {
      const registry = yield* AtomRegistry.AtomRegistry
      const initial = yield* boxesOf(item)
      registry.set(itemEditorOf(id), ItemEditorState.Message.cases.Opened.make({ base: item, opened: initial }))
    })
  )
)

/**
 * The items with a save on its way, each with how many. Kept for the page's life: a save runs to its end after the
 * row that pressed it has left, and the row that comes back must still read it as out, or it would offer Edit on
 * the revision the first save is about to move.
 */
const savesOut = Atom.make(HashMap.empty<string, number>()).pipe(Atom.keepAlive)

/**
 * True while a save of this item is on its way, wherever it was pressed from.
 *
 * @category constructors
 */
export const saveOutOf = perKey((id: string) => Atom.map(savesOut, HashMap.has(id)))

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
  readonly editor: ItemEditorState.State.Open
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
    registry.set(itemEditorOf(base.id), ItemEditorState.Message.cases.Reopened.make({ editor }))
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
        const next = out.pipe(HashMap.get(id), O.match({ onNone: () => by, onSome: (count) => count + by }))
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
 *
 * @category constructors
 */
export const editItemOf = perKey((id: StoredItem["id"]) =>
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
        editor: ItemEditorState.State.cases.Open.make({
          base: save.base,
          opened: save.opened,
          initial: save.typed,
          problems: registry.get(readerItemForm).refusal(cause),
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
      error.pipe(
        changedMeanwhile,
        O.match({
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
                      editor: ItemEditorState.State.cases.Open.make({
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
    )
  })
)

/**
 * Saves from the editor's current base, including any revision the server answered while it was open.
 *
 * @category constructors
 */
export const saveEditorOf = perKey((id: StoredItem["id"]) =>
  Atom.fnSync<ItemSaving>()((save, ctx) => ctx.set(itemEditorOf(id), ItemEditorState.Message.cases.Saved.make(save)))
)

/**
 * Keeps the whole typed draft when an open editor's row leaves and comes back.
 *
 * @category constructors
 */
export const keepDraftOf = perKey((id: StoredItem["id"]) =>
  Atom.fnSync<ItemBoxes.Encoded>()((initial, ctx) =>
    ctx.set(itemEditorOf(id), ItemEditorState.Message.cases.DraftKept.make({ initial }))
  )
)

/**
 * The editor reads numbers by the same rules in each language and explains them to its reader.
 *
 * @category constants
 */
export const readerItemForm = Atom.map(readerWording, itemEditFormFor)
