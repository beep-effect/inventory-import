/**
 * Access to a draft read through the member Api.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import { SessionLookup } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { CurrentActor } from "../Actor/Actor.context.ts"
import { ImportNotFound, NoImportThere } from "../Import/Import.rejection.ts"
import { mayRead } from "../Import/ImportReader.rules.ts"
import type { ImportKey } from "../values/ImportKey.id.ts"
import { DraftStore } from "./DraftStore.port.ts"

/**
 * Resolve the store and check the current member against the staged import.
 *
 * @category programs
 */
export const accessToDraft = Effect.gen(function* () {
  const store = yield* DraftStore
  const sessions = yield* SessionLookup
  const notThere = ImportNotFound.make({ reason: NoImportThere })
  const memberOf = Effect.fn("MySteps.memberOf")(function* (
    importId: ImportKey
  ): Effect.fn.Return<string, ImportNotFound | StorageUnavailable, CurrentActor> {
    const actor = yield* CurrentActor
    const organization = yield* store.organizationOf(importId)
    if (!(yield* mayRead({ organization, actor, sessions }))) return yield* notThere
    return actor.memberId
  })
  return { store, memberOf }
})
