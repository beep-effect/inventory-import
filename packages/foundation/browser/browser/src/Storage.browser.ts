/**
 * The browser's storages (the one every tab shares, the tab's own, and the file database) as calls that answer an
 * Option instead of throwing. The one thing a reader must not break: the browser may refuse any of them at any time,
 * so no caller may count on one: a private window refuses even to hand over the storage, a full disk (the quota)
 * refuses a write, and site data blocked by the person refuses everything. A refusal is none, and each caller decides
 * what it means for the person (usually: what was to be kept lasts as long as the page).
 *
 * **Details**
 *
 * `sharedStorage` looks up storage inside every call's error handling. `localStore` looks it up once so a caller
 * can build a store over the same instance. The review region uses that instance to keep row height and progress.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

/**
 * One of the browser's storages, every call answering none where the browser refuses it (a private window, a full
 * disk, site data blocked) or there is no browser at all (a test, a server).
 *
 * @category models
 */
export interface BrowserStorage {
  /** The text kept under `key`: none when nothing is kept there, or when the browser refuses the read. */
  readonly read: (key: string) => O.Option<string>
  /** Keeps `text` under `key`: none when the browser refuses (full, private, blocked), and then nothing was kept. */
  readonly write: {
    /**
     * Data-last. Set the text once and then choose a storage key.
     *
     * **Example** (Reuse a preference for more than one key)
     *
     * ```ts
     * import * as O from "effect/Option"
     *
     * import { type BrowserStorage, browserStorage } from "@beep/browser/Storage"
     *
     * const entries = new Map<string, string>()
     * const store: BrowserStorage = browserStorage(() => ({
     *   get length() {
     *     return entries.size
     *   },
     *   clear: () => entries.clear(),
     *   getItem: (key) => entries.get(key) ?? null,
     *   key: (index) => Array.from(entries.keys())[index] ?? null,
     *   removeItem: (key) => {
     *     entries.delete(key)
     *   },
     *   setItem: (key, value) => {
     *     entries.set(key, value)
     *   }
     * }))
     *
     * const chooseDark = store.write("dark")
     * chooseDark("theme")
     * chooseDark("previewTheme")
     *
     * O.getOrNull(store.read("previewTheme"))
     * // => "dark"
     * ```
     */
    (text: string): (key: string) => O.Option<void>
    /**
     * Data-first. Supply the key and text in the same call.
     *
     * **Example** (Keep an empty value distinct from a missing key)
     *
     * ```ts
     * import * as O from "effect/Option"
     *
     * import { type BrowserStorage, browserStorage } from "@beep/browser/Storage"
     *
     * const entries = new Map<string, string>()
     * const store: BrowserStorage = browserStorage(() => ({
     *   get length() {
     *     return entries.size
     *   },
     *   clear: () => entries.clear(),
     *   getItem: (key) => entries.get(key) ?? null,
     *   key: (index) => Array.from(entries.keys())[index] ?? null,
     *   removeItem: (key) => {
     *     entries.delete(key)
     *   },
     *   setItem: (key, value) => {
     *     entries.set(key, value)
     *   }
     * }))
     *
     * store.write("caption", "")
     *
     * O.getOrNull(store.read("caption"))
     * // => ""
     * O.getOrNull(store.read("unknown"))
     * // => null
     * ```
     */
    (key: string, text: string): O.Option<void>
  }
  /** Forgets what is kept under `key`: none when the browser refuses, and then it may still be there. */
  readonly remove: (key: string) => O.Option<void>
  /** Every key kept now, in the storage's own order: none when the browser refuses to list them. */
  readonly keys: () => O.Option<ReadonlyArray<string>>
  /**
   * Several steps on the storage as one: what `use` answers, or none when the browser refuses any of them, and then
   * the steps after the refused one did not happen. For work that must stop at the first refusal (read, then erase).
   */
  readonly attempt: <A>(use: (storage: Storage) => A) => O.Option<A>
}

/**
 * Reads an entry without catching a refusal: the owning storage transaction decides its error policy.
 *
 * @category getters
 */
export const storageText =
  (key: string) =>
  (storage: Storage): O.Option<string> =>
    O.fromNullOr(storage.getItem(key))

/**
 * Reads one key in the browser's own order without catching a refusal.
 *
 * @category getters
 */
export const storageKey =
  (index: number) =>
  (storage: Storage): O.Option<string> =>
    O.fromNullOr(storage.key(index))

/**
 * The calls on the storage `lookup` finds. Finding it is itself inside the refusal: a private window throws on
 * `window.localStorage`, and with no window at all (a test) there is nothing to find. A caller that reads the storage
 * under another name than `window.localStorage` (a module that reads the global `localStorage`) passes its own lookup,
 * so what it reads is unchanged.
 *
 * **Example** (Reading a saved theme when storage is available)
 *
 * ```ts
 * import { browserStorage } from "@beep/browser/Storage"
 * import * as O from "effect/Option"
 *
 * const saved: Storage = {
 *   length: 1,
 *   key: (index) => index === 0 ? "theme" : null,
 *   getItem: (key) => key === "theme" ? "dark" : null,
 *   setItem: () => undefined,
 *   removeItem: () => undefined,
 *   clear: () => undefined
 * }
 * const storage = browserStorage(() => saved)
 * storage.read("theme") // => O.some("dark")
 * storage.read("missing") // => O.none()
 * ```
 *
 * @category constructors
 */
export const browserStorage = (lookup: () => Storage): BrowserStorage => {
  // Everything the browser may refuse goes through here: the lookup and the call, together.
  const attempt = <A>(use: (storage: Storage) => A): O.Option<A> => O.liftThrowable(() => use(lookup()))()
  return {
    read: (key) => O.flatten(attempt(storageText(key))),
    write: dual(2, (key: string, text: string): O.Option<void> => attempt((storage) => storage.setItem(key, text))),
    remove: (key) => attempt((storage) => storage.removeItem(key)),
    // `makeBy` makes at least one: an empty storage's `key(0)` is null, and so nothing.
    keys: () => attempt((storage) => A.getSomes(A.makeBy(storage.length, (index) => storageKey(index)(storage)))),
    attempt
  }
}

/**
 * The storage every tab of this browser shares (`window.localStorage`), which outlives the page and the tab.
 *
 * @category constants
 */
export const sharedStorage: BrowserStorage = browserStorage(() => window.localStorage)

/**
 * The tab's own storage (`window.sessionStorage`): a reload of the tab keeps it, a new tab starts without it.
 *
 * @category constants
 */
export const tabStorage: BrowserStorage = browserStorage(() => window.sessionStorage)

/**
 * The shared storage itself, looked up once: none where reading `window.localStorage` is itself refused (some private
 * windows). Every later call on it keeps its own error handling.
 *
 * @category getters
 */
export const localStore = (): O.Option<Storage> =>
  O.flatMap(O.liftThrowable(() => window.localStorage)(), O.fromUndefinedOr)

/**
 * The browser's file database (IndexedDB): none in server rendering and on test platforms that have none.
 *
 * @category getters
 */
export const fileDatabase = (): O.Option<IDBFactory> => O.fromUndefinedOr(globalThis.indexedDB)
