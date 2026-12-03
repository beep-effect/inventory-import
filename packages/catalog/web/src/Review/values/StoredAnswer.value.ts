/**
 * The answers that settle a difference between a file row and a stored item.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { StoredChoiceKind } from "@inventory/catalog-contract/Import/values/StoredChoice.value"

/** The answers a person gives to a stored item that differs: keep it, or replace it with the file's row. */
export const StoredAnswer = StoredChoiceKind.pick(["keep", "replace"])
/** One of the two `StoredAnswer` names. */
export type StoredAnswer = typeof StoredAnswer.Type

/** Whether a value the region holds under `storedChoice` is a keep-or-replace answer. */
export const isStoredAnswer = S.is(StoredAnswer)
