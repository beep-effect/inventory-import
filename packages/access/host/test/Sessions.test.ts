/**
 * The {@link Sessions} answer as {@link accessServices} builds it, over the in-memory {@link MemberDirectory}
 * with nobody signed in ({@link BetterAuthTest.signedOut}): what the settings turn on is what the sign-in page is
 * told, and a production build offers no test accounts.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as SecureRandom from "effect/crypto/SecureRandom"

import { BetterAuthTest } from "@beep/better-auth/BetterAuthTest"

import { AccessMemoryRef } from "@inventory/access-domain/AccessState.memory"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { accessServices } from "@inventory/access-host/Host"
import { Sessions } from "@inventory/access-host/SessionIdentity"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

type Build = Parameters<typeof accessServices>[0]

const app: {
  (
    settings: Record<string, string>
  ): (build: Build) => Layer.Layer<SecureRandom.SecureRandom | Sessions, Config.ConfigError>
  (
    build: Build,
    settings: Record<string, string>
  ): Layer.Layer<SecureRandom.SecureRandom | Sessions, Config.ConfigError>
} = dual(
  2,
  (
    build: Build,
    settings: Record<string, string>
  ): Layer.Layer<SecureRandom.SecureRandom | Sessions, Config.ConfigError> =>
    accessServices(build).pipe(
      Layer.provide(MemberDirectory.memory.pipe(Layer.provide(AccessMemoryRef.seeded()))),
      Layer.provide(BetterAuthTest.signedOut),
      Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ ...settings })))
    )
)
const answer = Effect.flatMap(Sessions, (sessions) => sessions.state(new Headers()))

layer(app({ production: false }, {}))("a development build", (it) => {
  it.effect(
    "offers the test accounts the database holds (none here) and skips the breach check",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Sessions> {
      const state = yield* answer
      expect(state.status).toBe("SignedOut")
      assertSome(
        O.map(state.features.testAccounts, (offer) => offer.accounts),
        []
      )
      expect(state.features.pwnedPasswordCheck).toBe(false)
    })
  )
})

layer(app({ production: true }, {}))("a production build", (it) => {
  it.effect(
    "offers no test accounts and checks new passwords against known breaches",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Sessions> {
      const state = yield* answer
      assertNone(state.features.testAccounts)
      expect(state.features.pwnedPasswordCheck).toBe(true)
    })
  )
})

layer(app({ production: true }, { TEST_ACCOUNTS: "true", PWNED_PASSWORD_CHECK: "false" }))("the settings", (it) => {
  it.effect(
    "win over the build's defaults",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Sessions> {
      const state = yield* answer
      assertSome(
        O.map(state.features.testAccounts, (offer) => offer.accounts),
        []
      )
      expect(state.features.pwnedPasswordCheck).toBe(false)
    })
  )
})

for (const stage of [
  { label: "D1", build: { production: false }, linkedAccounts: true, connectedApps: true },
  {
    label: "PostgreSQL staging",
    build: { production: true, postgresAuth: true },
    linkedAccounts: false,
    connectedApps: false
  },
  {
    label: "PostgreSQL integration",
    build: { production: true, postgresAuth: true, trialPluginRoutes: true },
    linkedAccounts: false,
    connectedApps: true
  }
]) {
  layer(app(stage.build, {}))(stage.label, (it) => {
    it.effect(
      "publishes whether the site serves linked sign-ins and connected apps",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Sessions> {
        const state = yield* answer
        assertSome(state.features.linkedAccounts, stage.linkedAccounts)
        assertSome(state.features.connectedApps, stage.connectedApps)
      })
    )
  })
}

const discordId = { DISCORD_CLIENT_ID: "fixture-client" }
const discordSecret = { DISCORD_CLIENT_SECRET: "fixture-secret" }
for (const stage of [
  { label: "both settings", settings: { ...discordId, ...discordSecret }, offered: true },
  { label: "only the ID", settings: discordId, offered: false },
  { label: "only the secret", settings: discordSecret, offered: false },
  { label: "a blank ID", settings: { ...discordSecret, DISCORD_CLIENT_ID: "  " }, offered: false },
  { label: "a blank secret", settings: { ...discordId, DISCORD_CLIENT_SECRET: "  " }, offered: false },
  { label: "neither setting", settings: {}, offered: false }
]) {
  layer(app({ production: true }, stage.settings))(`Discord with ${stage.label}`, (it) => {
    it.effect(
      "offers sign-in only with a complete pair and keeps both settings private",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Sessions> {
        const state = yield* answer
        expect(state.status).toBe("SignedOut")
        expect(state.features.discord).toBe(stage.offered)
        expect(state.features).not.toHaveProperty("discordClientId")
        expect(state.features).not.toHaveProperty("discordClientSecret")
      })
    )
  })
}
