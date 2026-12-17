/**
 * Writer selection checks the projection marker via {@link PeopleStore}, then asks {@link MemberCommands}
 * about founding if the marker is absent.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { MemberCommandsShape } from "./MemberCommands.port.ts"
import { MemberCommands } from "./MemberCommands.port.ts"
import type { PeopleFoundingShape } from "./PeopleFounding.port.ts"
import { PeopleFounding } from "./PeopleFounding.port.ts"
import type { PeopleStoreShape } from "./PeopleStore.port.ts"
import { PeopleStore } from "./PeopleStore.port.ts"

/**
 * Checks the projection marker through {@link PeopleStore}. If it is absent, asks {@link MemberCommands}
 * whether the model has recorded the founding.
 *
 * @category programs
 */
export const peopleFounded = ({
  store,
  commands
}: {
  readonly store: Pick<PeopleStoreShape, "rowsWritten">
  readonly commands: Pick<MemberCommandsShape, "founded">
}): PeopleFoundingShape["founded"] =>
  Effect.fn("PeopleFounding.founded")(function* (organization): Effect.fn.Return<boolean, StorageUnavailable> {
    if (yield* store.rowsWritten(organization)) return true
    return yield* commands.founded(organization)
  })

/**
 * Provides {@link PeopleFounding} using {@link PeopleStore} and {@link MemberCommands}.
 *
 * @category layers
 */
export const PeopleFoundingLive = Layer.effect(
  PeopleFounding,
  Effect.gen(function* () {
    const store = yield* PeopleStore
    const commands = yield* MemberCommands
    const founded: PeopleFoundingShape["founded"] = peopleFounded({ store, commands })
    return PeopleFounding.of({ founded })
  })
)
