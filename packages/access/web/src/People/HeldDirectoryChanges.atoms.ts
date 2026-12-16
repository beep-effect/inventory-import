/**
 * Session-scoped directory review and the two admin actions.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import type { HeldDirectoryKey } from "@inventory/access-contract/People/values/HeldDirectoryChange.value"
import { invalidate, outlivesThePage } from "@inventory/client/Api.runtime"
import { optimisticWrite } from "@inventory/client/Optimistic.atoms"

import { accessKeys } from "../Access.data.ts"
import { accessApi } from "../Access.runtime.ts"

/** Directory changes awaiting this organization's admins.
 *
 * @category constants
 */
export const directoryChanges = accessApi.query((api) => api.people.directoryChanges(), {
  keep: "Unwatched",
  reactivityKeys: O.some(accessKeys.directoryChanges)
})

/** Confirm as the acting admin and refresh the membership and Activity reads after the model projects the act.
 *
 * @category programs
 */
export const confirmDirectoryChange = optimisticWrite({
  send: (payload: HeldDirectoryKey) =>
    accessApi.send((api) => outlivesThePage(api.people.confirmDirectoryChange({ payload }))),
  changes: [],
  failed: () => "The directory change was not confirmed.",
  settled: O.some(accessKeys.directoryChanges),
  onAnswer: () => {
    invalidate(accessKeys.people)
    invalidate(accessKeys.activity)
  }
})

/** Dismiss the proposal and refresh the review list.
 *
 * @category programs
 */
export const dismissDirectoryChange = optimisticWrite({
  send: (payload: HeldDirectoryKey) =>
    accessApi.send((api) => outlivesThePage(api.people.dismissDirectoryChange({ payload }))),
  changes: [],
  failed: () => "The directory change was not dismissed.",
  settled: O.some(accessKeys.directoryChanges)
})
