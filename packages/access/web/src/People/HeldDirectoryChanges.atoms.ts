/**
 * Session-scoped directory review and the two admin actions.
 *
 * **Details**
 *
 * Admins review {@link directoryChanges} and resolve each proposal with {@link confirmDirectoryChange} or
 * {@link dismissDirectoryChange}.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { HeldDirectoryKey } from "@inventory/access-contract/People/values/HeldDirectoryChange.value"
import { invalidate, outlivesThePage } from "@inventory/client/Api.runtime"
import { optimisticWrite } from "@inventory/client/Optimistic.atoms"

import { accessKeys } from "../Access.data.ts"
import { accessApi } from "../Access.runtime.ts"

/** Directory changes this organization's admins can settle with {@link confirmDirectoryChange} or
 * {@link dismissDirectoryChange}.
 *
 * @category constants
 */
export const directoryChanges = accessApi.query((api) => api.people.directoryChanges(), {
  keep: "Unwatched",
  reactivityKeys: O.some(accessKeys.directoryChanges)
})

/** A confirmed change wrote the membership: the People list and Activity are read again. */
const refreshPeople: {
  <Input>(input: Input, registry: AtomRegistry.AtomRegistry): (answer: unknown) => void
  <Input>(answer: unknown, input: Input, registry: AtomRegistry.AtomRegistry): void
} = dual(3, <Input>(_answer: unknown, _input: Input, _registry: AtomRegistry.AtomRegistry): void => {
  invalidate(accessKeys.people)
  invalidate(accessKeys.activity)
})

/** Confirm the proposal identified by {@link HeldDirectoryKey} as the acting admin and refresh the membership and
 * Activity reads after the membership write. Refresh {@link directoryChanges} when the request settles.
 *
 * @category programs
 */
export const confirmDirectoryChange = optimisticWrite({
  send: (payload: HeldDirectoryKey) =>
    accessApi.send((api) => outlivesThePage(api.people.confirmDirectoryChange({ payload }))),
  changes: [],
  failed: () => "The directory change was not confirmed.",
  settled: O.some(accessKeys.directoryChanges),
  onAnswer: refreshPeople
})

/** Dismiss the proposal identified by {@link HeldDirectoryKey} and refresh {@link directoryChanges}.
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
