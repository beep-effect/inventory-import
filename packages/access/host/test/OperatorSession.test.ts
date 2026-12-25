/**
 * {@link Sessions} returns a {@link SessionState} with the operator's name from the marked {@link AuthSession}.
 * The signed-in person keeps their own membership.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { AuthSession } from "@beep/better-auth/BetterAuthSession"
import { BetterAuthTest } from "@beep/better-auth/BetterAuthTest"

import { SessionState } from "@inventory/access-contract/Session/SessionState.read"
import { AccessMemoryRef } from "@inventory/access-domain/AccessState.memory"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { accessServices } from "@inventory/access-host/Host"
import { Sessions } from "@inventory/access-host/SessionIdentity"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { dana, danaAccount, danaMembership, danaSession, sevenDayExpiry } from "./support/dana.ts"

const original = danaSession(sevenDayExpiry)
const markedFields = Struct.assign(original, { impersonatorName: O.some("Casey Operator") })
const marked = AuthSession.make(markedFields)
const services = accessServices({ production: false }).pipe(
  Layer.provide(BetterAuthTest.signedIn(marked)),
  Layer.provide(
    MemberDirectory.memory.pipe(
      Layer.provide(AccessMemoryRef.seeded({ accounts: [danaAccount], memberships: [danaMembership] }))
    )
  )
)

layer(services)("a marked session", (it) => {
  it.effect(
    "keeps the operator separate from the acting member across the wire",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable | S.SchemaError, Sessions> {
      const sessions = yield* Sessions
      const state = yield* sessions.state(new Headers())
      const wire = yield* SessionState.FromJson.encodeEffect(state)
      const browser = yield* SessionState.FromJson.decodeEffect(wire)
      expect(browser).toMatchObject({ status: "Ready", actor: dana, impersonatorName: O.some("Casey Operator") })
    })
  )
})
