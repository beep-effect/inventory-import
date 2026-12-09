/**
 * The kernel's `SessionLookup` as the catalog's own tests give it (`packages/catalog/domain/test/session.ts`, which a
 * package does not export): every member asked about is still in their organization, and `verdictOf` refuses every
 * call, since the driver names who acts.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as O from "effect/Option"

import { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, noVerdict } from "@inventory/kernel/SessionLookup"

/** Every member asked about is still in their organization. */
export const EveryoneStillIn = Layer.sync(SessionLookup, () => {
  const memberNow: SessionLookupShape["memberNow"] = Effect.fn("SessionLookup.memberNow")(function* (
    asked: Pick<Member, "id" | "organizationId">
  ): Effect.fn.Return<O.Option<Member>> {
    return yield* Effect.succeedSome(
      Member.make({
        id: asked.id,
        name: `Member ${asked.id}`,
        role: "viewer",
        organizationId: asked.organizationId,
        organizationName: `Organization ${asked.organizationId}`
      })
    )
  })
  const verdictOf: SessionLookupShape["verdictOf"] = noVerdict
  return SessionLookup.of({ verdictOf, memberNow })
})
