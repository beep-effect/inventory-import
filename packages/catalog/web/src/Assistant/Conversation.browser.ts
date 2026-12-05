/**
 * The assistant's conversation for one table, kept in this browser so a hard refresh brings it back: each request,
 * who answered, and the changes it made with what takes each back. It is keyed like the import's saved progress
 * (`progressKey`: per person, organization and screen; `conversationKey` in `Conversation.rules.ts`) and decoded on
 * the way back: a version 1 conversation is converted, so its Undo buttons and the columns it left come back; any
 * other shape is dropped.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { browserStorage, storageText } from "@beep/browser/Storage"

import { progressStorage } from "@inventory/review/SavedProgress/ProgressWrites.browser"
import type { ProgressScope } from "@inventory/review/SavedProgress/SavedProgress.rules"

import { conversationKey } from "./Conversation.rules.ts"
import { Conversation, emptyConversation } from "./values/Conversation.value.ts"
import { ConversationFromV1 } from "./values/ConversationFromV1.value.ts"

const decodeJson = S.decodeUnknownOption(S.fromJsonString(S.Unknown))
const decodeV2 = S.decodeUnknownOption(Conversation)
const decodeV1 = S.decodeUnknownOption(ConversationFromV1)
const changes: Readonly<Record<string, string>> = {
  sort: "Sort",
  filter: "Filter",
  search: "Search",
  show: "Show",
  hide: "Hide",
  clear: "Clear"
}
const directions: Readonly<Record<string, string>> = { asc: "Asc", desc: "Desc" }
const parts: Readonly<Record<string, string>> = {
  everything: "Everything",
  filters: "Filters",
  sorting: "Sorting",
  search: "Search",
  columns: "Columns"
}
const outcomes: Readonly<Record<string, string>> = { applied: "Applied", refused: "Refused", failed: "Failed" }
const word =
  (words: Readonly<Record<string, string>>) =>
  (value: unknown): unknown => {
    if (typeof value !== "string") return value
    const found = R.get(words, value)
    return O.isSome(found) ? found.value : value
  }

// Both stored versions used the original vocabulary. Only their discriminants change; prompts, notes, filters,
// search text and Undo's previous view keep their bytes.
const normalizeStoredConversation = (value: unknown): unknown =>
  P.isReadonlyObject(value) && A.isArray(value.entries)
    ? {
        ...value,
        entries: A.map(value.entries, (entry) => {
          if (!P.isReadonlyObject(entry)) return entry
          const { answeredBy, applied } = entry
          return {
            ...entry,
            outcome: word(outcomes)(entry.outcome),
            answeredBy:
              P.isReadonlyObject(answeredBy) && answeredBy.provider === "openrouter"
                ? { ...answeredBy, provider: "OpenRouter" }
                : answeredBy,
            applied: A.isArray(applied)
              ? A.map(applied, (one) => {
                  if (!P.isReadonlyObject(one) || !P.isReadonlyObject(one.change)) return one
                  const { change } = one
                  const kind = word(changes)(change.kind)
                  return {
                    ...one,
                    change:
                      kind === "Sort"
                        ? { ...change, kind, direction: word(directions)(change.direction) }
                        : kind === "Clear"
                          ? { ...change, kind, what: word(parts)(change.what) }
                          : { ...change, kind }
                  }
                })
              : applied
          }
        })
      }
    : value

const decode = (text: string): O.Option<Conversation> =>
  O.flatMap(O.map(decodeJson(text), normalizeStoredConversation), (saved) =>
    O.orElse(decodeV2(saved), () => decodeV1(saved))
  )
const encode = S.encodeOption(S.fromJsonString(Conversation))

// The global `localStorage`, as this module has always read it (the same storage as `window.localStorage`).
const conversations = progressStorage(browserStorage(() => localStorage))

/**
 * Reads the conversation, converting a version 1 one and dropping one that decodes as neither.
 *
 * @category programs
 */
export const readConversation = (key: string): Conversation =>
  // A private window or a refused store: the conversation starts empty, and the table still works.
  O.match(
    O.flatten(
      conversations.attempt((storage) => {
        const text = storageText(key)(storage)
        if (O.isNone(text)) return O.none()
        const found = decode(text.value)
        if (O.isNone(found)) storage.removeItem(key)
        return found
      })
    ),
    { onNone: () => emptyConversation, onSome: identity }
  )

/**
 * Writes the conversation. A refusal (a private window, a full disk) is ignored: only the refresh loses it.
 *
 * @category programs
 */
export const writeConversation: {
  /**
   * Data-first. Restoring a hidden column after saving the conversation.
   *
   * **Example** (Restoring a hidden column after saving the conversation)
   *
   * ```ts
   * import { writeConversation, readConversation } from "./Conversation.browser.ts"
   * import { Conversation } from "@inventory/catalog-web/Assistant/values/Conversation.value"
   * import { onTestFinished, vi } from "vitest"
   *
   * const entries = new Map<string, string>()
   * onTestFinished(() => { vi.unstubAllGlobals() })
   * vi.stubGlobal("localStorage", {
   *   getItem: (key: string) => entries.get(key) ?? null,
   *   setItem: (key: string, text: string) => { entries.set(key, text) },
   *   removeItem: (key: string) => { entries.delete(key) }
   * })
   * const hidden = Conversation.make({ visibility: { cost: false } })
   *
   * writeConversation("items", hidden)
   * readConversation("items").visibility // => { cost: false }
   * ```
   */
  (key: string, conversation: Conversation): void
  /**
   * Data-last. Saving one conversation without changing another.
   *
   * **Example** (Saving one conversation without changing another)
   *
   * ```ts
   * import { writeConversation, readConversation } from "./Conversation.browser.ts"
   * import { Conversation } from "@inventory/catalog-web/Assistant/values/Conversation.value"
   * import { onTestFinished, vi } from "vitest"
   *
   * const entries = new Map<string, string>()
   * onTestFinished(() => { vi.unstubAllGlobals() })
   * vi.stubGlobal("localStorage", {
   *   getItem: (key: string) => entries.get(key) ?? null,
   *   setItem: (key: string, text: string) => { entries.set(key, text) },
   *   removeItem: (key: string) => { entries.delete(key) }
   * })
   * const hidden = Conversation.make({ visibility: { cost: false } })
   *
   * writeConversation(hidden)("items")
   * readConversation("imports").visibility // => {}
   * ```
   */
  (conversation: Conversation): (key: string) => void
} = dual(2, (key: string, conversation: Conversation): void => {
  const text = encode(conversation)
  if (O.isNone(text)) return
  // Refused: kept in memory only.
  conversations.write(key, text.value)
})

/**
 * The columns the assistant has hidden or shown, kept from before a refresh, for the table's first state.
 *
 * @category getters
 */
export const keptVisibility: {
  /**
   * Data-last. Reading default visibility for a fresh scope.
   *
   * **Example** (Reading default visibility for a fresh scope)
   *
   * ```ts
   * import { keptVisibility } from "./Conversation.browser.ts"
   * import * as O from "effect/Option"
   *
   * const scope = { organizationId: "docs-example", memberId: "new-member" }
   * keptVisibility(O.some(scope))("items") // => O.some({})
   * ```
   */
  (scope: O.Option<Omit<ProgressScope, "screen">>): (table: string) => O.Option<Readonly<Record<string, boolean>>>
  /**
   * Data-first. Ignoring stored visibility before sign-in.
   *
   * **Example** (Ignoring stored visibility before sign-in)
   *
   * ```ts
   * import { keptVisibility } from "./Conversation.browser.ts"
   * import * as O from "effect/Option"
   *
   * O.isNone(keptVisibility("items", O.none())) // => true
   * ```
   */
  (table: string, scope: O.Option<Omit<ProgressScope, "screen">>): O.Option<Readonly<Record<string, boolean>>>
} = dual(
  2,
  (table: string, scope: O.Option<Omit<ProgressScope, "screen">>): O.Option<Readonly<Record<string, boolean>>> =>
    O.map(scope, (scope) => readConversation(conversationKey(scope, table)).visibility)
)
