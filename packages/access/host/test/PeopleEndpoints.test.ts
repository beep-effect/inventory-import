/**
 * Request scope isolation in `peopleEndpoints`: capturing only its ports keeps each call on the caller's request
 * `Scope` instead of overwriting it with the layer-build `Scope`.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Scope from "effect/Scope"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { Team } from "@inventory/access-contract/People/values/Team.value"
import { accessMemory } from "@inventory/access-domain/Access.memory"
import type { GroupStoreShape } from "@inventory/access-domain/People/GroupStore.port"
import { GroupStore } from "@inventory/access-domain/People/GroupStore.port"
import { peopleEndpoints } from "@inventory/access-host/Http"
import { CurrentActor } from "@inventory/kernel/Actor"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { dana, danaAccount, danaMembership } from "./support/dana.ts"

const twins = Layer.merge(
  accessMemory({ accounts: [danaAccount], memberships: [danaMembership] }),
  SecureRandom.layerWebCrypto
)

layer(twins)("peopleEndpoints request scope", (it) => {
  it.effect(
    "preserves each request's Scope instead of overwriting it with the layer-build Scope",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Layer.Success<typeof twins>> {
      const observed = yield* Ref.make<ReadonlyArray<O.Option<Scope.Scope>>>([])
      const base = yield* GroupStore
      const recording: GroupStoreShape = {
        ...base,
        listTeams: Effect.fn("RecordingGroupStore.listTeams")(function* (
          organization: OrganizationId
        ): Effect.fn.Return<ReadonlyArray<Team>, StorageUnavailable> {
          const current = yield* Effect.serviceOption(Scope.Scope)
          yield* Ref.update(observed, (entries) => A.append(entries, current))
          return yield* base.listTeams(organization)
        })
      }
      const layerScope = yield* Scope.make()
      const firstScope = yield* Scope.make()
      const secondScope = yield* Scope.make()
      const exercise = Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        StorageUnavailable,
        Layer.Success<typeof twins>
      > {
        const endpoints = yield* peopleEndpoints.pipe(
          Effect.provideService(GroupStore, recording),
          Effect.provideService(Scope.Scope, layerScope)
        )
        yield* endpoints
          .listTeams()
          .pipe(Effect.provideService(CurrentActor, dana), Effect.provideService(Scope.Scope, firstScope))
        yield* endpoints
          .listTeams()
          .pipe(Effect.provideService(CurrentActor, dana), Effect.provideService(Scope.Scope, secondScope))
      })
      yield* exercise().pipe(
        Effect.ensuring(
          Effect.all(
            [
              Scope.close(firstScope, Exit.void),
              Scope.close(secondScope, Exit.void),
              Scope.close(layerScope, Exit.void)
            ],
            { concurrency: "unbounded", discard: true }
          )
        )
      )

      const seen = yield* Ref.get(observed)
      expect(A.length(seen)).toBe(2)
      const first = A.get(seen, 0).pipe(O.flatten)
      const second = A.get(seen, 1).pipe(O.flatten)
      expect(O.exists(first, (scope) => scope === firstScope)).toBe(true)
      expect(O.exists(second, (scope) => scope === secondScope)).toBe(true)
      expect(O.exists(first, (scope) => scope === layerScope)).toBe(false)
      expect(O.exists(second, (scope) => scope === layerScope)).toBe(false)
    })
  )
})
