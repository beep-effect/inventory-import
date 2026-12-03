/**
 * The assistant's conversation for one table, kept in this browser so a hard refresh brings it back: each request,
 * who answered, and the changes it made with what takes each back. It is keyed like the import's saved progress
 * (`progressKey`: per person, organization and screen; `conversationKey` in `Conversation.rules.ts`) and decoded on
 * the way back: a version 1 conversation is converted, so its Undo buttons and the columns it left come back; any
 * other shape is dropped.
 *
 * @packageDocumentation
 */

import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { browserStorage, storageText } from "@beep/browser/Storage.browser"

import type { ProgressScope } from "@inventory/review/SavedProgress/SavedProgress.rules"

import { conversationKey } from "./Conversation.rules.ts"
import { Conversation, emptyConversation } from "./values/Conversation.value.ts"
import { ConversationFromV1 } from "./values/ConversationFromV1.value.ts"

const decodeV2 = S.decodeUnknownOption(S.fromJsonString(Conversation))
const decodeV1 = S.decodeUnknownOption(S.fromJsonString(ConversationFromV1))
// Version 2 first, then version 1 converted: both read as version 2, so no union of the two can tell them apart.
const decode = (text: string): O.Option<Conversation> => O.orElse(decodeV2(text), () => decodeV1(text))
const encode = S.encodeOption(S.fromJsonString(Conversation))

// The global `localStorage`, as this module has always read it (the same storage as `window.localStorage`).
const conversations = browserStorage(() => localStorage)

/** Reads the conversation, converting a version 1 one and dropping one that decodes as neither. */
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

/** Writes the conversation. A refusal (a private window, a full disk) is ignored: only the refresh loses it. */
export const writeConversation: {
  (key: string, conversation: Conversation): void
  (conversation: Conversation): (key: string) => void
} = dual(2, (key: string, conversation: Conversation): void => {
  const text = encode(conversation)
  if (O.isNone(text)) return
  // Refused: kept in memory only.
  conversations.write(key, text.value)
})

/** The columns the assistant has hidden or shown, kept from before a refresh, for the table's first state. */
export const keptVisibility: {
  (scope: O.Option<Omit<ProgressScope, "screen">>): (table: string) => O.Option<Readonly<Record<string, boolean>>>
  (table: string, scope: O.Option<Omit<ProgressScope, "screen">>): O.Option<Readonly<Record<string, boolean>>>
} = dual(
  2,
  (table: string, scope: O.Option<Omit<ProgressScope, "screen">>): O.Option<Readonly<Record<string, boolean>>> =>
    O.map(scope, (scope) => readConversation(conversationKey(scope, table)).visibility)
)
