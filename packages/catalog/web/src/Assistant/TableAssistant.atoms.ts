/**
 * The table assistant's state: each person's conversation about each table, the panel open or not with what was typed,
 * the request on its way, which drawing of the assistant is on screen, and the one request sent to the server.
 *
 * @packageDocumentation
 */

import * as Eq from "effect/Equal"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import type { ViewRequest } from "@inventory/catalog-contract/Assistant/View.payload"
import { apiRuntime } from "@inventory/client/Api.runtime"
import { ofMember } from "@inventory/client/Member.atoms"

import { catalogApi } from "../Catalog.runtime.ts"
import { readConversation, writeConversation } from "./Conversation.browser.ts"
import { AssistantScreen } from "./values/AssistantScreen.value.ts"
import type { Conversation } from "./values/Conversation.value.ts"
import { emptyConversation } from "./values/Conversation.value.ts"

/**
 * One person's conversation with the assistant about one table, kept in this browser (`writeConversation`).
 *
 * @category constructors
 */
export const conversationOf = perKey((key: string) =>
  Atom.writable(
    () => readConversation(key),
    (ctx, next: Conversation) => {
      writeConversation(key, next)
      ctx.setSelf(next)
    }
  )
)

/**
 * The conversation while nobody is known yet: nothing to keep.
 *
 * @category constants
 */
export const noConversation = Atom.make<Conversation>(emptyConversation)

/** One table's assistant on screen: open or not, and what the person signed in has typed. */
interface AssistantUi {
  readonly open: boolean
  readonly prompt: string
}
/**
 * Keep the assistant’s open state and current prompt separately for each table and signed-in member.
 *
 * @category constructors
 */
export const assistantOf = perKey((_table: string) => ofMember((): AssistantUi => ({ open: false, prompt: "" })))

/**
 * The request on its way for one person's conversation about one table: what they asked. Kept while it is out, since
 * the request outlives the screen: a person who leaves the table and comes back before the answer still reads
 * "Working", and cannot ask a second time.
 *
 * @category constructors
 */
export const assistantPendingOf = perKey((_conversation: string) =>
  Atom.make<O.Option<string>>(O.none()).pipe(Atom.keepAlive)
)
/**
 * An assistant input with no unanswered prompt.
 *
 * @category constants
 */
export const noPending = Atom.make<O.Option<string>>(O.none())

/** Counts the drawings of every assistant, so no two are the same. */
const drawings = Atom.make(0).pipe(Atom.keepAlive)

/**
 * Which drawing of a table's assistant is on screen now; none while it is not drawn.
 *
 * @category constructors
 */
export const assistantScreenOf = perKey((_table: string) =>
  Atom.make<O.Option<AssistantScreen>>(O.none()).pipe(Atom.keepAlive)
)

/**
 * Mounted while a table's assistant is drawn: names this drawing as the one on screen, and takes that back the moment
 * it leaves (no idle time: an answer that lands just after must not find the screen it left).
 *
 * @category constructors
 */
export const assistantPresentOf = perKey((table: string) =>
  Atom.setIdleTTL(
    Atom.readable((get) => {
      const registry = get.registry
      registry.update(drawings, (n) => n + 1)
      const drawing = registry.get(drawings)
      registry.set(assistantScreenOf(table), AssistantScreen.makeOption({ table, drawing }))
      get.addFinalizer(() =>
        registry.update(assistantScreenOf(table), (now) =>
          O.exists(now, (drawn) => drawn.drawing === drawing) ? O.none() : now
        )
      )
    }),
    0
  )
)

/**
 * Where one table's conversation ends now: a new value when it has a new last line.
 *
 * @category models
 */
export type LastLine = {
  readonly table: string
  readonly entries: number
  readonly pending: O.Option<string>
  readonly open: boolean
}

/**
 * What says the conversation about one table has a new last line: a line was added, a request started or ended, or
 * the panel opened. One atom per table and conversation.
 *
 * @category constructors
 */
export const lastLineOf = perKey((table: string) =>
  perKey((conversation: string) =>
    Atom.withEquality(
      Atom.readable((get): LastLine => ({
        table,
        entries: get(conversationOf(conversation)).entries.length,
        pending: get(assistantPendingOf(conversation)),
        open: get(assistantOf(table)).open
      })),
      (before, next) =>
        before.entries === next.entries && before.open === next.open && Eq.equals(before.pending, next.pending)
    )
  )
)
/**
 * The assistant’s empty last-line state before a conversation has an entry.
 *
 * @category constants
 */
export const noLine: Atom.Atom<LastLine> = Atom.make<LastLine>({
  table: "",
  entries: 0,
  pending: O.none(),
  open: false
})

/**
 * One request to the table assistant, sent once: a model's answer is not asked for twice. The request comes built, as
 * the person typed it (`TableAssistant.component.tsx`).
 *
 * @category constants
 */
export const askAssistant = apiRuntime.fn<ViewRequest>()((payload: ViewRequest) =>
  catalogApi.ask((api) => api.assistant.view({ payload }))
)
