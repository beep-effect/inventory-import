/**
 * Without the patch, state reads cannot request Alchemy's read-only mode and can change the store.
 *
 * @packageDocumentation
 */

import { expect, it, layer } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as HttpClient from "effect/http/HttpClient"

import * as Alchemy from "alchemy"
import { StackModuleLoader } from "alchemy/Alchemist/Entrypoint"
import * as AlchemyContext from "alchemy/AlchemyContext"
import * as ArtifactStore from "alchemy/Artifacts"
import * as AuthProvider from "alchemy/Auth/AuthProvider"
import * as Credentials from "alchemy/Auth/Credentials"
import * as Profile from "alchemy/Auth/Profile"
import * as Auth from "alchemy/Auth/Resolve"
import * as StateCommand from "alchemy/Cli/commands/state"
import * as Interaction from "alchemy/Interaction"
import * as State from "alchemy/State"
import * as Provisioning from "alchemy/State/Provisioning"
import * as Platform from "alchemy/Util/PlatformServices"
import { vi } from "vitest"

const context = { dotAlchemy: ".", dev: false, adopt: false, updateStateStore: true }
const store = { backend: "test", label: "Synthetic store" }

/** The synthetic test attempted an action that state inspection must never take. */
class UnexpectedInspectionAction extends S.TaggedError<UnexpectedInspectionAction, { readonly brand: unique symbol }>()(
  "UnexpectedInspectionAction",
  { message: S.String.pipe(S.annotateKey({ description: "The unexpected action attempted by the state inspection" })) }
) {}

it.effect(
  "read-only mode refuses to initialize, converge or upgrade a state store even when updates were requested",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const mutation = Effect.die(
      UnexpectedInspectionAction.make({ message: "The read tried to mutate the state store" })
    )
    const [initialized, converged, upgraded] = yield* Effect.all(
      [
        Provisioning.deployMissing(store, mutation).pipe(Effect.result),
        Provisioning.convergeSettings({ ...store, problem: "settings need convergence" }, mutation).pipe(Effect.result),
        Provisioning.upgradeOutdated({ ...store, observed: 1, expected: 2 }, mutation).pipe(Effect.result)
      ],
      { concurrency: 1 }
    ).pipe(
      Effect.provideService(State.StateAccess, "read-only"),
      Effect.provideService(Provisioning.MaintenanceAllowed, false),
      Effect.provideService(AlchemyContext.AlchemyContext, context),
      Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromEnv({ env: R.singleton("CI", "false") }))
    )
    assertFailure(
      Result.mapError(initialized, (error) => error instanceof State.StateStoreError),
      true
    )
    assertSuccess(converged, undefined)
    assertFailure(
      Result.mapError(upgraded, (error) => error instanceof State.StateStoreError),
      true
    )
  })
)

it.effect(
  "the existing deploy-plan access mode can still upgrade its store when asked",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError | State.StateStoreError> {
    const upgraded = yield* Provisioning.upgradeOutdated(
      { ...store, observed: 1, expected: 2 },
      Effect.succeed("upgraded")
    ).pipe(
      Effect.provideService(State.StateAccess, "read-only"),
      Effect.provideService(AlchemyContext.AlchemyContext, context)
    )
    expect(upgraded).toBe("upgraded")
  })
)

/** Synthetic provider configuration loaded from the selected profile. */
class SavedAccount extends S.Opaque<SavedAccount, { readonly brand: unique symbol }>()(
  S.Struct({
    method: S.Literal("Stored").pipe(S.annotateKey({ description: "The synthetic provider's saved-profile method" })),
    account: S.String.pipe(S.annotateKey({ description: "The account represented by the selected synthetic profile" }))
  }).pipe(S.annotate({ identifier: "SavedAccount", description: "Synthetic saved account configuration" }))
) {}
const unexpectedAuth = () =>
  Effect.die(UnexpectedInspectionAction.make({ message: "Profile selection tried to log in or prompt" }))
const syntheticAuth = AuthProvider.AuthProviderLayer<SavedAccount, string>()("Synthetic", {
  configSchema: S.toType(SavedAccount),
  configure: unexpectedAuth,
  login: unexpectedAuth,
  logout: unexpectedAuth,
  details: unexpectedAuth,
  read: (_profile, config) => Effect.succeed(config.account)
})

const selectedProfile = Config.String("ALCHEMY_PROFILE")
const profiles = Layer.mock(Profile.ProfileStore)({
  current: Effect.map(selectedProfile, (name): Profile.ProfileSelection => ({ name, source: "configuration" })).pipe(
    Effect.orDie
  ),
  loadProviderConfig: (auth, profile) => auth.decodeConfig(profile, { method: "Stored", account: profile })
})

const fixture = (expectedProfile: string) =>
  Alchemy.Stack(
    "inventory",
    {
      providers: Layer.empty,
      state: Layer.effect(
        State.State,
        Effect.gen(function* () {
          const access = yield* State.StateAccess
          const maintenance = yield* Provisioning.MaintenanceAllowed
          const supplied = yield* ConfigProvider.ConfigProvider
          const config = ConfigProvider.orElse(ConfigProvider.fromEnv({ env: R.singleton("CI", "false") }), supplied)
          const loaded = yield* Auth.resolveProviderConfig<SavedAccount, string>("Synthetic").pipe(
            Effect.provideService(ConfigProvider.ConfigProvider, config)
          )
          expect(access).toBe("read-only")
          expect(maintenance).toBe(false)
          expect(loaded).toMatchObject({
            source: "profile",
            profileName: expectedProfile,
            config: { account: expectedProfile }
          })
        }).pipe(
          Effect.orDie,
          Effect.as(State.InMemoryService({ inventory: { "pr-42": {} } }, { inventory: { prod: { verified: true } } }))
        )
      ).pipe(Layer.provide(syntheticAuth))
    },
    Effect.die(UnexpectedInspectionAction.make({ message: "The state command evaluated the application stack" }))
  )

const run = Command.runWith(StateCommand.stateCommand([]), { version: "0.0.0", renderErrors: false })

const stateCli = Layer.mergeAll(
  Layer.succeed(AlchemyContext.AlchemyContext, context),
  Layer.succeed(ArtifactStore.ArtifactStore, ArtifactStore.createArtifactStore()),
  Layer.provide(Credentials.CredentialsStoreLive, Platform.PlatformServices),
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make(() =>
      Effect.die(UnexpectedInspectionAction.make({ message: "The state inspection made an HTTP request" }))
    )
  ),
  Interaction.layerNonInteractive(),
  profiles
)

layer(Layer.mergeAll(Platform.PlatformServices, stateCli))("state inspection with saved profiles", (it) => {
  it.effect.each([
    { operation: "read", path: "inventory/prod/output", profile: "inventory-production" },
    { operation: "list", path: "inventory/pr-42", profile: "inventory-preview" }
  ])("passes read-only mode and the selected profile to the configured store", ({ operation, path, profile }) =>
    run([operation, path, "--read-only", "--profile", profile, "--config", import.meta.filename]).pipe(
      Effect.provideService(StackModuleLoader, {
        import: vi.fn<StackModuleLoader["import"]>().mockResolvedValue({ default: fixture(profile) })
      }),
      Effect.scoped
    )
  )
})
