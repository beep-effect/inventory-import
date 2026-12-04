/**
 * An explicit sign-out ends this browser's session in every tab. A tab still finishing work under the departing
 * session cannot put that work back into browser storage after cleanup begins.
 * @packageDocumentation
 */

import * as Equal from "effect/Equal"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { BrowserStorage } from "@beep/browser/Storage.browser"
import { sharedStorage } from "@beep/browser/Storage.browser"

const generationKey = "inventory:progress-generation"
let pageGeneration = sharedStorage.read(generationKey)
let opened = false
let retired = false

/**
 * Takes the current generation when this page first settles as a member. A tab opened on the sign-in screen
 * can join the next generation, while a tab that already held a member's work keeps its original generation.
 *
 * @category programs
 */
export const startProgressWrites = (): void => {
  if (opened || retired) return
  pageGeneration = sharedStorage.read(generationKey)
  opened = true
}

/**
 * Whether this page still owns its generation of browser progress.
 * @category predicates
 */
export const canWriteProgress = (): boolean =>
  !retired && Equal.equals(pageGeneration, sharedStorage.read(generationKey))

/**
 * Retires progress writes in this page and its peers before erasing the departing account's data.
 * @category programs
 */
export const retireProgressWrites = (): O.Option<void> => {
  retired = true
  return sharedStorage.write(generationKey, SecureRandom.uuidV4Unsafe())
}

/**
 * The progress store for a page. Older pages may continue to draw what they already hold in memory.
 * @category constructors
 */
export const progressStorage = (storage: BrowserStorage): BrowserStorage => ({
  ...storage,
  write: dual(2, (key: string, text: string) => (canWriteProgress() ? storage.write(key, text) : O.none())),
  remove: (key) => (canWriteProgress() ? storage.remove(key) : O.none()),
  attempt: (use) => (canWriteProgress() ? storage.attempt(use) : O.none())
})
