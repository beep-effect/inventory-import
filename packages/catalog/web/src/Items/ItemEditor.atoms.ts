/**
 * The item editor's atoms: which editors are open and on what, the save of an item shown at once, and "Edit again".
 * Keep a save alive after its row leaves the table, open "Edit again" on what the person typed with the refusal on its
 * boxes, and use the server's latest accepted version as the base for the next edit.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as Domain from "@alchemy.run/domain"

import { query } from "@beep/browser/Dom"
import { perKey } from "@beep/browser/PerKey"

import type { ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { ItemPageRow } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { commandAisle } from "@inventory/catalog-domain/Item/ItemEdit.rules"
import { ItemValues } from "@inventory/catalog-domain/Item/values/ItemValues.value"
import { fitsPastThePage, invalidate, outlivesThePage } from "@inventory/client/Api.runtime"
import { newRequestId } from "@inventory/client/Call.runtime"
import { keptOfMember, member, memberKey } from "@inventory/client/Member.atoms"
import { optimisticWrite } from "@inventory/client/Optimistic.atoms"
import { optimisticChange } from "@inventory/client/Optimistic.rules"
import { readerWording } from "@inventory/client/Reader.atoms"
import type { Problems } from "@inventory/form/values/Problems.value"
import { noProblems } from "@inventory/form/values/Problems.value"
import { sameMemberKey } from "@inventory/kernel/Member"
import { navigate } from "@inventory/ui/Route.browser"
import { toast } from "@inventory/ui/components/toast"

import { catalogKeys } from "../Catalog.data.ts"
import { catalogModel } from "../Catalog.runtime.ts"
import type { ItemSaveFailure, ItemSaving } from "./ItemEdit.form.ts"
import type { ItemBoxes } from "./ItemEdit.form.ts"
import { boxesOf, encodeBoxesOf, itemEditFormFor, keepChangedBoxes } from "./ItemEdit.form.ts"
import { itemEditorWords } from "./ItemEditor.data.ts"
import { changedMeanwhile, putItem, withEdit } from "./ItemEditor.rules.ts"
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

// A page may still show any earlier base in a run of acknowledged edits. Only advance those
// tokens. A different token might be a concurrent edit or a restore, even at the same revision.
interface SavedItem {
  readonly previous: ReadonlyArray<string>
  readonly row: ItemPageRow
}
const savedItems = keptOfMember(() => HashMap.empty<string, SavedItem>())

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
            onSome: (editor) =>
              O.isSome(saved) && A.contains(saved.value.previous, editor.base.version)
                ? { ...editor, base: saved.value.row }
                : editor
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
      // A host still serving the old page has no token to edit on. Never invent one from the revision.
      if (!ItemPageRow.is(item)) {
        invalidate(catalogKeys.items)
        toast.error(itemEditorWords.unavailable)
        return
      }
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

const draftAction = (input: {
  readonly save: ItemSave
  readonly registry: AtomRegistry.AtomRegistry
  readonly problems: Problems
}) => ({
  label: itemEditorWords.again,
  onAction: editAgain({
    registry: input.registry,
    editor: ItemEditorState.State.cases.Open.make({
      base: input.save.base,
      opened: input.save.opened,
      initial: input.save.typed,
      problems: input.problems,
      notice: O.none()
    })
  })
})

type ModelClient = Context.Service.Shape<typeof CatalogMemberApi.Client>
type EditReply = Effect.Success<ReturnType<ModelClient["EditItem"]>>["reply"]

/** Count the press until its command answers, independently of the projection reads. */
const sendEdit = (id: StoredItem["id"]) =>
  Effect.fnUntraced(function* (
    save: ItemSave
  ): Effect.fn.Return<
    EditReply,
    ItemSaveFailure,
    AtomRegistry.AtomRegistry | Context.Service.Identifier<typeof CatalogMemberApi.Client>
  > {
    const registry = yield* AtomRegistry.AtomRegistry
    const count = (by: number) =>
      registry.update(savesOut, (out) => {
        const next = out.pipe(HashMap.get(id), O.match({ onNone: () => by, onSome: (count) => count + by }))
        return next > 0 ? HashMap.set(out, id, next) : HashMap.remove(out, id)
      })
    const editable = ItemValues.make(save.edit)
    const values = yield* ItemValues.FromJson.encodeEffect(editable)
    const aisle = yield* commandAisle(save.edit.aisleLabel)
    const input = { organizationId: save.organizationId, sku: skuKey(save.base), expect: save.expect, values, aisle }
    count(1)
    return yield* catalogModel
      .sendCommand({
        commandId: save.commandId,
        reactivityKeys: [...catalogKeys.items, ...catalogKeys.itemFacets],
        send: ({ client, sent }) => {
          const edit = client.EditItem(input, sent)
          return fitsPastThePage(values) ? outlivesThePage(edit) : edit
        }
      })
      .pipe(
        Effect.map((receipt) => receipt.reply),
        Effect.ensuring(Effect.sync(() => count(-1)))
      )
  })

/**
 * Saving one item. Optimistic: the row shows the new values at once, and a refusal takes them back with the reason,
 * offering "Edit again" with what the person typed and the refusal on its boxes. Afterwards the item's import
 * (whether it can still be taken back), the filters' values and the audit trail are asked again. Someone else's save
 * in between supplies the version and values for every box the person left alone.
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
    retry: dual(3, (save: ItemSave, registry: AtomRegistry.AtomRegistry, cause: Cause.Cause<ItemSaveFailure>) =>
      draftAction({ save, registry, problems: registry.get(readerItemForm).refusal(cause) })
    ),
    settled: O.some([...catalogKeys.imports, ...catalogKeys.activity]),
    onAnswer: dual(3, (reply: EditReply, save: ItemSave, registry: AtomRegistry.AtomRegistry): void => {
      if (reply.wrote) {
        const edited = withEdit(save.base, save.edit)
        const row = ItemPageRow.make(
          Struct.assign(edited, { version: reply.version, revision: save.base.revision + 1 })
        )
        registry.update(savedItems, (held) => {
          const last = HashMap.get(held, id)
          const previous =
            O.isSome(last) && last.value.row.version === save.expect
              ? A.append(last.value.previous, save.expect)
              : [save.expect]
          return HashMap.set(held, id, { previous, row })
        })
      }
      invalidate(catalogKeys.itemFacets)
      toast.success(`Saved ${save.base.sku}`)
    }),
    onRefused: dual(3, (error: ItemSaveFailure, save: ItemSave, registry: AtomRegistry.AtomRegistry): boolean =>
      changedMeanwhile({ error, base: save.base }).pipe(
        O.match({
          onNone: () => {
            if (!S.is(Domain.CommandIdReused)(error)) return false
            toast.error(itemEditorWords.notSent, { action: draftAction({ save, registry, problems: noProblems }) })
            return true
          },
          onSome: (now) => {
            registry.update(savedItems, (held) => HashMap.remove(held, id))
            invalidate(catalogKeys.items)
            const latest = encodeBoxesOf(now)
            const retry = Result.isSuccess(latest)
              ? {
                  action: {
                    label: itemEditorWords.again,
                    onAction: editAgain({
                      registry,
                      editor: ItemEditorState.State.cases.Open.make({
                        base: now,
                        opened: latest.success,
                        initial: keepChangedBoxes(save.typed, save.opened, latest.success),
                        problems: noProblems,
                        notice: O.some(itemEditorWords.notice)
                      })
                    })
                  }
                }
              : {}
            toast.error(itemEditorWords.changed, {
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
 * Saves from the editor's current base, including any version the server answered while it was open.
 *
 * @category constructors
 */
export const saveEditorOf = perKey((id: StoredItem["id"]) =>
  Atom.fnSync<ItemSaving>()((save, ctx) => {
    const actor = ctx(member)
    if (O.isNone(actor)) return
    const press = Struct.assign(save, { commandId: newRequestId(), organizationId: actor.value.organizationId })
    ctx.set(itemEditorOf(id), ItemEditorState.Message.cases.Saved.make(press))
  })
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
