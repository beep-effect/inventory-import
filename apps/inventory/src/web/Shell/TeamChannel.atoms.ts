/**
 * The saved channel follows the session. Keep each member's edits and write result
 * separate, including when the person changes organization during a save.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { perKey } from "@beep/browser/PerKey"

import { actor } from "@inventory/access-web/Session/Session.atoms"
import { catalogApi } from "@inventory/catalog-web/Catalog.runtime"
import { outlivesThePage } from "@inventory/client/Api.runtime"
import type { MemberKey } from "@inventory/kernel/Member"
import { Member } from "@inventory/kernel/Member"

/**
 * The current organization's destination as last read or saved.
 *
 * @category constants
 */
export const savedChannel = catalogApi.query((api) => api.imports.teamChannel(), {
  keep: "Unwatched",
  reactivityKeys: O.none()
})

/**
 * An empty edit is still a Save. Only Clear sends a deletion.
 *
 * @category constructors
 */
export const channelEditorOf = perKey((key: MemberKey) => {
  const draft = Atom.make(O.none<string>())
  const change = catalogApi.write<O.Option<string>>()(
    (api, input) => {
      const request = O.isSome(input)
        ? api.imports.setTeamChannel({ payload: { channelId: input.value } })
        : api.imports.clearTeamChannel()
      return outlivesThePage(request).pipe(
        Effect.tap((answer) =>
          Effect.map(AtomRegistry.AtomRegistry, (registry) => {
            if (
              O.exists(registry.get(actor), (member) => Member.key(member) === key && Member.allows(member, "admin"))
            ) {
              registry.set(savedChannel, answer)
              registry.set(draft, O.none())
            }
          })
        )
      )
    },
    { reactivityKeys: O.none() }
  )
  return { draft, change }
})
