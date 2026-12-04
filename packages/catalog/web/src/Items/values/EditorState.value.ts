/**
 * The item and form snapshots held by an open editor, or its closed state.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { Problems } from "@inventory/form/values/Problems.value"

import { $I } from "../../internal/identity.ts"
import { ItemBoxes } from "../ItemEdit.form.ts"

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
}).pipe(
  $I.annotate("EditorState", { description: "An item editor is closed, or open with its required item and typed form" })
)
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
