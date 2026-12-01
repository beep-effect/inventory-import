/**
 * What a test's press of Confirm, Take back or Remove sends besides the rows: a new id for the press, and what the
 * view it read names of the import (`ImportView.press`). The one thing not to break: a test that means a retry of one
 * press sends the same payload twice; each call of these makes a new press.
 *
 * @packageDocumentation
 */

import * as SecureRandom from "effect/crypto/SecureRandom"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { RemoveRequest, TakeBackRequest, pressOf } from "@inventory/catalog-contract/Import/Press.payload"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"

/** A confirm's new id and what `view` names: spread into `ConfirmRequest.make` beside the revision. */
export const pressed = (view: Pick<ImportView, "press">) => {
  const named = pressOf(view.press)
  return { commandId: ConfirmId.make(SecureRandom.uuidV4Unsafe()), seen: named.seen, shown: named.shown }
}

/** A take-back of the import `view` shows, as a new press. */
export const takeBackOf = (view: Pick<ImportView, "press">): TakeBackRequest =>
  TakeBackRequest.make({ commandId: SecureRandom.uuidV4Unsafe(), seen: pressOf(view.press).seen })

/** A removal of the import `view` shows, as a new press. */
export const removeOf = (view: Pick<ImportView, "press">): RemoveRequest =>
  RemoveRequest.make({ commandId: SecureRandom.uuidV4Unsafe(), seen: pressOf(view.press).seen })
