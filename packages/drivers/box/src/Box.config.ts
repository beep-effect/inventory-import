/**
 * How the Box driver signs in: a developer token for local work, or a Client Credentials Grant for an enterprise
 * application, and the layers that supply them.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { BoxError, BoxErrorReason } from "./Box.errors.ts"
import { $I } from "./internal/identity.ts"

/**
 * A developer token for Box, held redacted.
 *
 * **Example** (A developer token)
 *
 * ```ts
 * import * as Redacted from "effect/Redacted"
 * import { BoxDeveloperTokenConfig } from "@beep/box/BoxConfig"
 *
 * Redacted.value(BoxDeveloperTokenConfig.make({ token: Redacted.make("a token") }).token) // => "a token"
 * ```
 *
 * @see {@link BoxDeveloperTokenConfig.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxDeveloperTokenConfig extends S.Opaque<BoxDeveloperTokenConfig, { readonly brand: unique symbol }>()(
  S.Struct({
    token: S.Redacted(S.String).annotateKey({ description: "The developer token, held redacted." })
  }).pipe(
    $I.annotate("BoxDeveloperTokenConfig", {
      description: "A developer token for Box, held redacted."
    })
  )
) {}

export declare namespace BoxDeveloperTokenConfig {
  /**
   * Encoded representation of {@link BoxDeveloperTokenConfig}.
   *
   * @see {@link BoxDeveloperTokenConfig} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly token: Redacted.Redacted<string>
  }
}

/**
 * A Client Credentials Grant for a Box enterprise application, signed in as exactly one subject.
 *
 * **Gotchas**
 *
 * Exactly one of `enterpriseId` and `userId` is set: `enterpriseId` signs in as the application's service account,
 * `userId` as that Box user. Both, or neither, does not decode.
 *
 * **Example** (A grant for the service account)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as Redacted from "effect/Redacted"
 * import { BoxCcgConfig } from "@beep/box/BoxConfig"
 *
 * const config = BoxCcgConfig.make({
 *   clientId: "a client",
 *   clientSecret: Redacted.make("a secret"),
 *   enterpriseId: O.some("an enterprise")
 * })
 * O.isNone(config.userId) // => true
 * ```
 *
 * @see {@link BoxCcgConfig.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class BoxCcgConfig extends S.Opaque<BoxCcgConfig, { readonly brand: unique symbol }>()(
  S.Struct({
    clientId: S.String.annotateKey({ description: "The application's client id." }),
    clientSecret: S.Redacted(S.String).annotateKey({ description: "The application's client secret, held redacted." }),
    enterpriseId: S.OptionFromOptionalKey(S.String).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "The enterprise whose service account signs in." })
    ),
    userId: S.OptionFromOptionalKey(S.String).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "The Box user who signs in." })
    )
  }).pipe(
    S.check(
      S.makeFilter((config) => O.isSome(config.enterpriseId) !== O.isSome(config.userId), {
        title: "Box CCG subject",
        description: "Exactly one of an enterprise id and a user id.",
        expected: "exactly one of enterpriseId and userId"
      })
    ),
    $I.annotate("BoxCcgConfig", {
      description: "A Client Credentials Grant for a Box enterprise application, signed in as exactly one subject."
    })
  )
) {}

export declare namespace BoxCcgConfig {
  /**
   * Encoded representation of {@link BoxCcgConfig}.
   *
   * @see {@link BoxCcgConfig} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly clientId: string
    readonly clientSecret: Redacted.Redacted<string>
    readonly enterpriseId?: string
    readonly userId?: string
  }
}

/**
 * What the Box configuration service holds: the developer token, kept redacted.
 *
 * @category services
 */
export interface BoxConfigShape {
  readonly token: Redacted.Redacted<string>
}

/**
 * The developer token the Box service signs in with.
 *
 * **Example** (Read the token the service holds)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Redacted from "effect/Redacted"
 * import { BoxConfig } from "@beep/box/BoxConfig"
 *
 * const token = BoxConfig.pipe(
 *   Effect.map((config) => Redacted.value(config.token)),
 *   Effect.provideService(BoxConfig, BoxConfig.of({ token: Redacted.make("a token") }))
 * )
 * Effect.runSync(token) // => "a token"
 * ```
 *
 * @category services
 */
export class BoxConfig extends Context.Service<BoxConfig, BoxConfigShape>()($I.id("BoxConfig")) {
  /**
   * The developer token read from `CLOUD_BOX_TOKEN`.
   *
   * **Details**
   *
   * A missing variable fails the build with a `BoxError` whose reason is `Config`.
   *
   * **Example** (The token from the environment)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   * import { BoxConfig } from "@beep/box/BoxConfig"
   *
   * Layer.isLayer(BoxConfig.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<BoxConfig, BoxError> = Layer.effect(
    BoxConfig,
    Effect.gen(function* () {
      const token: BoxConfigShape["token"] = yield* Config.Redacted("CLOUD_BOX_TOKEN").pipe(
        Effect.mapError((cause) => BoxError.fromReason(BoxErrorReason.Enum.Config, { cause }))
      )
      return BoxConfig.of({ token })
    })
  )

  /**
   * A developer token the caller already holds.
   *
   * **Example** (A held token)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   * import * as Redacted from "effect/Redacted"
   * import { BoxConfig } from "@beep/box/BoxConfig"
   *
   * Layer.isLayer(BoxConfig.layerToken(Redacted.make("a token"))) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerToken = (held: Redacted.Redacted<string>): Layer.Layer<BoxConfig> =>
    Layer.sync(BoxConfig, () => {
      const token: BoxConfigShape["token"] = held
      return BoxConfig.of({ token })
    })
}
