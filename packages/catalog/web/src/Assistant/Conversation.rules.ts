/**
 * What the assistant's panel reads off a kept conversation: who answered, in a name, whether the rules answered last,
 * and the storage key one table's conversation is kept under for one person.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import type { ProgressScope } from "@inventory/review/SavedProgress/SavedProgress.rules"
import { progressKey } from "@inventory/review/SavedProgress/SavedProgress.rules"

import type { Entry } from "./values/Entry.value.ts"

/**
 * The name an entry's "Answered by" line gives: "Rules", or the model's own name.
 *
 * @category getters
 */
export const answererName: (answeredBy: AnsweredBy) => string = AnsweredBy.match({
  Rules: () => "Rules",
  Model: (by) => by.model
})

/**
 * True when the rules answered the conversation's last request, told by the case: a model whose name were "Rules" is
 * still a model, and the line on what the rules read is not shown under it.
 *
 * @category predicates
 */
export const lastAnsweredByRules = (entries: ReadonlyArray<Entry>): boolean =>
  A.last(entries).pipe(
    O.flatMap((entry) => entry.answeredBy),
    O.exists(AnsweredBy.guards.Rules)
  )

/**
 * The storage key of one table's conversation for one person.
 *
 * @category getters
 */
export const conversationKey: {
  /**
   * Data-last. Escaping a separator inside the table name.
   *
   * **Example** (Escaping a separator inside the table name)
   *
   * ```ts
   * import { conversationKey } from "@inventory/catalog-web/Assistant/Conversation.rules"
   * const scope = { organizationId: "org-a", memberId: "member-1" }
   *
   * conversationKey("items:all")(scope) // => "progress:v1:org-a:member-1:assistant%3Aitems%3Aall"
   * ```
   */
  (table: string): (scope: Omit<ProgressScope, "screen">) => string
  /**
   * Data-first. Scoping an assistant conversation to the member and table.
   *
   * **Example** (Scoping an assistant conversation to the member and table)
   *
   * ```ts
   * import { conversationKey } from "@inventory/catalog-web/Assistant/Conversation.rules"
   * const scope = { organizationId: "org-a", memberId: "member-1" }
   *
   * conversationKey(scope, "items") // => "progress:v1:org-a:member-1:assistant%3Aitems"
   * ```
   */
  (scope: Omit<ProgressScope, "screen">, table: string): string
} = dual(2, (scope: Omit<ProgressScope, "screen">, table: string): string =>
  progressKey({ ...scope, screen: `assistant:${table}` })
)
