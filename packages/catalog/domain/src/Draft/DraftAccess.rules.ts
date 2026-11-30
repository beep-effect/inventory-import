/**
 * Access to a draft read through the member Api.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { SessionLookup } from "@inventory/kernel/SessionLookup"

import { CurrentActor } from "../Actor/Actor.context.ts"
import { ImportNotFound, NoImportThere } from "../Import/Import.rejection.ts"
import type { ImportKey } from "../values/ImportKey.id.ts"
import { DraftStore } from "./DraftStore.port.ts"

/** Resolve the store and check the current member against the staged import. */
export const accessToDraft = Effect.gen(function* () {
  const store = yield* DraftStore
  const sessions = yield* SessionLookup
  const notThere = ImportNotFound.make({ reason: NoImportThere })
  const memberOf = Effect.fn("MySteps.memberOf")(function* (
    importId: ImportKey
  ): Effect.fn.Return<string, ImportNotFound, CurrentActor> {
    const actor = yield* CurrentActor
    const organization = yield* store.organizationOf(importId)
    if (!O.exists(organization, (id) => id === actor.organizationId)) return yield* notThere
    const member = yield* sessions.memberNow({
      id: MemberId.make(actor.memberId),
      organizationId: OrganizationId.make(actor.organizationId)
    })
    if (O.isNone(member)) return yield* notThere
    return actor.memberId
  })
  return { store, memberOf }
})
