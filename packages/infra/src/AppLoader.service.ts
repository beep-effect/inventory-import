/**
 * Both entry paths share the host policy and one executor. No guest runs in this process.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"

import { HistoryUnavailable } from "./AppHistory.schema.ts"
import type { AppRepositoryShape } from "./AppRepository.service.ts"
import type { PublishedApp, SandboxLimits } from "./AppSandbox.schema.ts"
import { SandboxRefused } from "./AppSandbox.schema.ts"
import { $I } from "./internal/identity.ts"

type Run = Effect.Effect<string, SandboxRefused>

/**
 * Call a publication or run a fresh agent module. Results are inert text.
 *
 * @category services
 */
export interface AppLoaderShape {
  readonly published: (pin: PublishedApp) => Run
  readonly agent: (source: string) => Run
}

/**
 * The only inputs to an isolate. A null key prevents agent code from sharing state.
 *
 * @category models
 */
export interface SandboxExecutor {
  readonly execute: (input: {
    readonly key: string | null
    readonly source: string
    readonly limits: SandboxLimits
  }) => Run
}

const refused = () => SandboxRefused.make({})

/**
 * Runs an authorized app's published code, or source an agent supplies, in the sandbox within its limits. The caller owns authorization.
 *
 * @category services
 */
export class AppLoader extends Context.Service<AppLoader, AppLoaderShape>()($I.id("AppLoader")) {
  static readonly make = ({
    repository,
    executor,
    limits
  }: {
    readonly repository: Pick<AppRepositoryShape, "source">
    readonly executor: SandboxExecutor
    readonly limits: SandboxLimits
  }) => {
    const run = (key: string | null) => (source: string) =>
      S.decodeEffect(S.NonEmptyString)(source).pipe(
        Effect.mapError(refused),
        Effect.flatMap((code) => executor.execute({ key, source: code, limits }))
      )
    const bounded = Effect.timeoutOrElse({
      duration: Duration.millis(limits.timeMs),
      orElse: () => Effect.fail(refused())
    })
    const published: AppLoaderShape["published"] = (pin) =>
      repository.source(pin).pipe(Effect.mapError(refused), Effect.flatMap(run(`${pin.app}:${pin.version}`)), bounded)
    const agent: AppLoaderShape["agent"] = (source) => bounded(run(null)(source))
    return AppLoader.of({ published, agent })
  }

  static readonly layer = (options: Parameters<typeof AppLoader.make>[0]) =>
    Layer.sync(AppLoader, () => {
      const loader = AppLoader.make(options)
      const published: AppLoaderShape["published"] = loader.published
      const agent: AppLoaderShape["agent"] = loader.agent
      return AppLoader.of({ published, agent })
    })

  /** Resolve fixture commits without evaluating untrusted JavaScript on the host. */
  static readonly layerMemory = ({
    revisions,
    executor,
    limits
  }: {
    readonly revisions: ReadonlyArray<readonly [PublishedApp, string]>
    readonly executor: SandboxExecutor
    readonly limits: SandboxLimits
  }) =>
    AppLoader.layer({
      limits,
      executor,
      repository: {
        source: ({ app, version }) =>
          A.findFirst(revisions, ([pin]) => pin.app === app && pin.version === version).pipe(
            Effect.fromOption(() => HistoryUnavailable.make({ app })),
            Effect.map(([, source]) => source)
          )
      }
    })
}
