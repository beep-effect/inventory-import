/**
 * The in-memory resource registry the infra tests evaluate a deploy program in: providers are local or stand-ins, the
 * settings are the test's own, and nothing is read from or sent to an account.
 *
 * @packageDocumentation
 */

import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as R from "effect/Record"
import * as TestConsole from "effect/testing/TestConsole"

import * as Cloudflare from "@alchemy.run/cloudflare"
import * as GitHub from "@alchemy.run/github"
import * as Neon from "@alchemy.run/neon"
import * as Stripe from "@alchemy.run/stripe"
import * as Alchemy from "alchemy"
import type { ProviderService } from "alchemy/Provider"

const collections = {
  kind: "ProviderCollection",
  get: () => undefined,
  providers: {}
} satisfies Cloudflare.Providers["Service"]

/** The provider service of a Worker, which a test may stand in for. */
export const workerProvider = Context.Service<Alchemy.Provider<Alchemy.ResourceLike>, ProviderService>()(
  Cloudflare.Worker.Type
)

/** What a deploy program needs to declare the resources of `stage`, given `env` as its settings. */
export const declarationLayer = ({
  stage,
  env
}: {
  readonly stage: string
  readonly env: R.ReadonlyRecord<string, string>
}) =>
  Layer.mergeAll(
    Layer.succeed(Alchemy.Stage, stage),
    Layer.succeed(Alchemy.AlchemyContext, { dev: false, dotAlchemy: ".alchemy", adopt: false }),
    Layer.effect(
      Alchemy.Stack,
      Effect.sync(() => ({
        name: "offline-inventory",
        stage,
        resources: {},
        bindings: {},
        actions: {}
      }))
    ),
    Layer.succeed(Cloudflare.Providers, collections),
    Layer.succeed(Neon.Providers, collections),
    Layer.succeed(Stripe.Providers, collections),
    Layer.succeed(GitHub.Providers, collections),
    // A binding inspects the provider registration even when no resource is applied. The local bucket
    // and random providers have no remote clients. Unknown types fall through to the alias scan.
    Alchemy.RandomProvider(),
    Cloudflare.R2.ProviderLocal(),
    Layer.mock(workerProvider, { aliases: [] }),
    TestConsole.layer,
    Path.layer,
    ConfigProvider.layer(ConfigProvider.fromUnknown(env)),
    Alchemy.inMemoryState()
  )
