/**
 * How a row of a staged file becomes items where the confirm runs. The one thing a reader must not break: the
 * screen reviews with `itemsOfRow` too, so this default stays that function. Change the function in
 * `Review.rules.ts`, never this default: a different one here would make the server and the screen disagree about
 * which items a file holds. A test provides its own to try a file whose rows hold several.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"

import { $I } from "../internal/identity.ts"
import type { ItemsOfRow as ItemsOfRowShape } from "./Review.rules.ts"
import { itemsOfRow } from "./Review.rules.ts"

/**
 * How a row of a staged file becomes items on the server: `itemsOfRow` unless a test provides another, so the
 * confirm writes exactly the items the review screen showed.
 *
 * @category services
 */
export const ItemsOfRow = Context.Reference<ItemsOfRowShape>($I.id("ItemsOfRow"), {
  defaultValue: () => itemsOfRow
})
