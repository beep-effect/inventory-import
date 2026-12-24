/**
 * The item and form snapshots held by an open editor, or its closed state.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { ItemPageRow } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { Problems, noProblems } from "@inventory/form/values/Problems.value"
import { OrganizationId, RequestId } from "@inventory/kernel/Ids"

import { $I } from "../internal/identity.ts"
import { EditedItem, ItemBoxes } from "./ItemEdit.form.ts"
import { ItemSave } from "./values/ItemSave.value.ts"

/**
 * An item editor is closed, or open with its required item and typed form
 *
 * @see {@link State.Encoded} for the input alternatives `Closed.Encoded` and `Open.Encoded`
 * @category models
 */
export const State = S.TaggedUnion({
  Closed: {},
  Open: {
    base: S.Opaque<ItemPageRow>()(ItemPageRow.annotateKey({ description: "The item and revision this form edits" })),
    opened: S.toEncoded(ItemBoxes).annotateKey({ description: "The stored values shown before the person typed" }),
    initial: S.toEncoded(ItemBoxes).annotateKey({ description: "All fields as entered" }),
    problems: S.Opaque<Problems>()(Problems.annotateKey({ description: "The refusal that the editor opens with" })),
    notice: S.Option(S.String).annotateKey({ description: "Why another person changed the item before this save" })
  }
}).pipe(
  $I.annotate("EditorState", { description: "An item editor is closed, or open with its required item and typed form" })
)
export type State = typeof State.Type
export declare namespace State {
  /**
   * The editor has no draft.
   *
   * @category models
   */
  export type Closed = Extract<State, { readonly _tag: "Closed" }>
  /**
   * The stored form of a closed editor.
   *
   * @category models
   */
  export namespace Closed {
    /**
     * Only the closed tag is stored.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Closed"
    }
  }
  /**
   * The item, its opening values and the current draft.
   *
   * @category models
   */
  export type Open = Extract<State, { readonly _tag: "Open" }>
  /**
   * The stored form of an editor with a draft.
   *
   * @category models
   */
  export namespace Open {
    /**
     * The stored base revision, opening values, typed values and feedback.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Open"
      readonly base: ItemPageRow.Encoded
      readonly opened: ItemBoxes.Encoded
      readonly initial: ItemBoxes.Encoded
      readonly problems: Problems.Encoded
      readonly notice: O.Option<string>
    }
  }
  /**
   * The editor as stored, whether open or closed.
   *
   * @see {@link State} for the schema that distinguishes the cases `Closed.Encoded` and `Open.Encoded`
   * @category models
   */
  export type Encoded = Closed.Encoded | Open.Encoded
}

/**
 * Actions taken on the editor for one item
 *
 * @see {@link Message.Encoded} for the cases tagged `Opened` and `Reopened` among others
 * @category models
 */
export const Message = S.TaggedUnion({
  Opened: {
    base: S.Opaque<ItemPageRow>()(ItemPageRow.annotateKey({ description: "The stored item selected for editing" })),
    opened: S.toEncoded(ItemBoxes).annotateKey({ description: "The boxes displayed when the editor opened" })
  },
  Reopened: {
    editor: State.cases.Open.annotateKey({ description: "The prepared draft and feedback after a refusal" })
  },
  DraftKept: {
    initial: S.toEncoded(ItemBoxes).annotateKey({ description: "The inputs retained when the row leaves the page" })
  },
  Saved: {
    commandId: RequestId.annotateKey({ description: "The id made by this press of Save" }),
    organizationId: OrganizationId.annotateKey({ description: "The organization the editor belongs to" }),
    edited: S.Opaque<EditedItem>()(EditedItem.annotateKey({ description: "The values decoded by the submitted form" })),
    typed: S.toEncoded(ItemBoxes).annotateKey({ description: "The exact inputs submitted by the person" })
  },
  Closed: {}
}).pipe($I.annotate("ItemEditorMessage", { description: "Actions taken on the editor for one item" }))
export type Message = typeof Message.Type
export declare namespace Message {
  /**
   * The action and its form values as stored.
   *
   * @see {@link Message} for the schema that checks the cases tagged `Opened` and `Reopened` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Opened"; readonly base: ItemPageRow.Encoded; readonly opened: ItemBoxes.Encoded }
    | { readonly _tag: "Reopened"; readonly editor: State.Open.Encoded }
    | { readonly _tag: "DraftKept"; readonly initial: ItemBoxes.Encoded }
    | {
        readonly _tag: "Saved"
        readonly commandId: RequestId.Encoded
        readonly organizationId: OrganizationId.Encoded
        readonly edited: EditedItem.Encoded
        readonly typed: ItemBoxes.Encoded
      }
    | { readonly _tag: "Closed" }
}

/**
 * Work to perform after applying an editor action
 *
 * @see {@link Intent.Encoded} for the `Send` record
 * @category models
 */
export const Intent = S.TaggedUnion({
  Send: {
    save: S.Opaque<ItemSave>()(ItemSave.annotateKey({ description: "The revision, edit and form snapshots to submit" }))
  }
}).pipe($I.annotate("ItemEditorIntent", { description: "Work to perform after applying an editor action" }))
export type Intent = typeof Intent.Type
export declare namespace Intent {
  /**
   * The save request as stored.
   *
   * @see {@link Intent} for the schema that checks the `Send` record
   * @category models
   */
  export type Encoded = { readonly _tag: "Send"; readonly save: ItemSave.Encoded }
}

/**
 * The editor starts closed.
 *
 * @category constants
 */
export const initial = State.cases.Closed.make({})

/**
 * Applies one editor action, preserving the revision and form snapshots used by a save.
 *
 * @category combinators
 */
export const update: {
  /**
   * Data-last: supply the action for an editor in a pipe.
   *
   * **Example** (Closing in a pipe)
   *
   * ```ts
   * import { strict as assert } from "node:assert"
   * import { pipe } from "effect/Function"
   * import * as ItemEditorState from "@inventory/catalog-web/Items/ItemEditor.state"
   *
   * const next = pipe(ItemEditorState.initial, ItemEditorState.update(ItemEditorState.Message.cases.Closed.make({})))
   * assert.deepEqual(next, { state: ItemEditorState.initial, intents: [] })
   * ```
   */
  (message: Message): (state: State) => { readonly state: State; readonly intents: ReadonlyArray<Intent> }
  /**
   * Data-first: apply the action to the current editor.
   *
   * **Example** (Closing an idle editor)
   *
   * ```ts
   * import { strict as assert } from "node:assert"
   * import * as ItemEditorState from "@inventory/catalog-web/Items/ItemEditor.state"
   *
   * const next = ItemEditorState.update(ItemEditorState.initial, ItemEditorState.Message.cases.Closed.make({}))
   * assert.deepEqual(next, { state: ItemEditorState.initial, intents: [] })
   * ```
   */
  (state: State, message: Message): { readonly state: State; readonly intents: ReadonlyArray<Intent> }
} = dual(2, (state: State, message: Message) =>
  Message.match(message, {
    Opened: ({ base, opened }) => ({
      state: State.cases.Open.make({ base, opened, initial: opened, problems: noProblems, notice: O.none() }),
      intents: []
    }),
    Reopened: ({ editor }) => ({ state: editor, intents: [] }),
    DraftKept: ({ initial }) => ({ state: State.guards.Open(state) ? { ...state, initial } : state, intents: [] }),
    Saved: ({ commandId, organizationId, edited, typed }) =>
      State.guards.Open(state)
        ? {
            state: initial,
            intents: [
              Intent.cases.Send.make({
                save: ItemSave.make({
                  base: state.base,
                  commandId,
                  organizationId,
                  expect: state.base.version,
                  opened: state.opened,
                  edit: ItemEdit.make(Struct.assign(edited, { revision: state.base.revision, sku: state.base.sku })),
                  typed
                })
              })
            ]
          }
        : { state, intents: [] },
    Closed: () => ({ state: initial, intents: [] })
  })
)
