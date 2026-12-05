/**
 * When an assistant's answer may still change the table: where a request is asked from now, read off the registry,
 * and whether an answer still belongs to the person, organization and drawing of the table that asked.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { memberKey } from "@inventory/client/Member.atoms"
import { sameMemberKey } from "@inventory/kernel/Member"

import { assistantScreenOf } from "./TableAssistant.atoms.ts"
import { AskedFrom } from "./values/AskedFrom.value.ts"

/**
 * Where a request asked now would be asked from.
 *
 * @category constructors
 */
export const askingFrom: {
  /**
   * Data-last. Leaving the request unowned before sign-in.
   *
   * **Example** (Leaving the request unowned before sign-in)
   *
   * ```ts
   * import { askingFrom } from "@inventory/catalog-web/Assistant/TableAssistant.runtime"
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   * import * as O from "effect/Option"
   *
   * const registry = AtomRegistry.make()
   *
   * O.isNone(askingFrom("imports")(registry).member) // => true
   * registry.dispose()
   * ```
   */
  (table: string): (registry: AtomRegistry.AtomRegistry) => AskedFrom
  /**
   * Data-first. Capturing a request before its table is mounted.
   *
   * **Example** (Capturing a request before its table is mounted)
   *
   * ```ts
   * import { askingFrom } from "@inventory/catalog-web/Assistant/TableAssistant.runtime"
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   * import * as O from "effect/Option"
   *
   * const registry = AtomRegistry.make()
   *
   * O.isNone(askingFrom(registry, "items").screen) // => true
   * registry.dispose()
   * ```
   */
  (registry: AtomRegistry.AtomRegistry, table: string): AskedFrom
} = dual(2, (registry: AtomRegistry.AtomRegistry, table: string): AskedFrom =>
  AskedFrom.make({
    member: registry.get(memberKey),
    screen: registry.get(assistantScreenOf(table))
  })
)

/**
 * True when an answer may still change the table: the same person is signed in to the same organization, and the
 * drawing of the assistant that asked is still the one on screen. The path alone does not say so: the person may have
 * left the table and come back to a fresh view of it, or switched organization without leaving the address.
 *
 * @category predicates
 */
export const stillAsked = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly table: string
  readonly asked: AskedFrom
}): boolean => {
  const now = askingFrom(input.registry, input.table)
  return (
    sameMemberKey(now.member, input.asked.member) &&
    O.exists(now.screen, (here) => O.exists(input.asked.screen, (asked) => asked.drawing === here.drawing))
  )
}
