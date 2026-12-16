import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
/** Per-test memory backing and execution lifecycle for the model's Better Auth adapter. */
import * as Num from "effect/Number"
import type * as R from "effect/Record"
import * as Ref from "effect/Ref"

import type { DatabaseService as DatabaseShape } from "@alchemy.run/better-auth/Database"
import { Database } from "@alchemy.run/better-auth/Database"
import type { MemoryDB } from "better-auth/adapters/memory"
import { memoryAdapter } from "better-auth/adapters/memory"

import { ModelSignIn, secureCookiesSetting } from "../../src/SignIn.layer.ts"
import { authStore } from "./signIn.ts"

export interface AuthStoreShape {
  readonly rows: MemoryDB
  readonly acquired: Ref.Ref<number>
  readonly released: Ref.Ref<number>
}

export class AuthStore extends Context.Service<AuthStore, AuthStoreShape>()(
  "@inventory/model-app/test/support/modelAuth/AuthStore"
) {}

const Store = Layer.effect(
  AuthStore,
  Effect.gen(function* () {
    const acquired: AuthStoreShape["acquired"] = yield* Ref.make(0)
    const released: AuthStoreShape["released"] = yield* Ref.make(0)
    const rows: AuthStoreShape["rows"] = authStore()
    return AuthStore.of({ rows, acquired, released })
  })
)

const TrackedDatabase = Layer.effect(
  Database,
  Effect.gen(function* () {
    const store = yield* AuthStore
    const provider: DatabaseShape["provider"] = "sqlite"
    const runtime: DatabaseShape["runtime"] = Effect.acquireRelease(
      Ref.update(store.acquired, Num.increment).pipe(Effect.as(memoryAdapter(store.rows))),
      () => Ref.update(store.released, Num.increment)
    )
    return Database.of({ provider, runtime })
  })
)

export const modelAuth = (settings: R.ReadonlyRecord<string, string>) =>
  secureCookiesSetting.pipe(
    Effect.map((secureCookies) => ModelSignIn({ secureCookies })),
    Layer.unwrap,
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(settings))),
    Layer.provide(TrackedDatabase),
    Layer.provideMerge(Store)
  )
