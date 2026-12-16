/**
 * The delegated token provider reads a host-owned token cache before MSAL looks for an account, and with an empty cache
 * and no interactive authorizer it fails with the `Auth` reason without reaching the network or saving the cache.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertTrue, strictEqual } from "@effect/vitest/utils"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"

import type { M365TokenCachePersistence } from "@beep/m365/M365Auth"
import { M365Auth } from "@beep/m365/M365Auth"
import { M365ConfigInput } from "@beep/m365/M365Config"
import type { M365Error } from "@beep/m365/M365Error"

const config = M365ConfigInput.make({ tenantId: "organizations", clientId: "00000000-0000-0000-0000-000000000002" })

describe("M365Auth host token cache", () => {
  it.effect(
    "reads the host-owned cache before MSAL looks for an account",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, M365Error, Scope.Scope> {
      const loads = yield* Ref.make(0)
      const saves = yield* Ref.make(0)
      const tokenCache: M365TokenCachePersistence = {
        load: Ref.update(loads, Num.increment).pipe(Effect.as(O.none<string>())),
        save: () => Ref.update(saves, Num.increment)
      }
      const services = yield* Layer.build(M365Auth.makeLayer(config, { tokenCache }))
      // The empty cache sends MSAL straight to the absent interactive authorizer, so no network is reached.
      const error = yield* Context.get(services, M365Auth).acquireToken.pipe(Effect.flip, Effect.orDie)
      const loaded = yield* Ref.get(loads)
      const saved = yield* Ref.get(saves)

      strictEqual(error.reason, "Auth")
      assertTrue(loaded > 0)
      strictEqual(saved, 0)
    })
  )
})
