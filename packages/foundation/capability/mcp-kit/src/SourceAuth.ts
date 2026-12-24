/**
 * Source authentication gate registry.
 *
 * **Details**
 *
 * A `SourceAuth` registration describes one credential-gated data source: its
 * human-readable name, the environment variable that carries its secret, a
 * `gate` policy (`none | soft | hard`), and an optional signup URL surfaced to
 * callers when the credential is missing.
 *
 * Credential resolution is intentionally narrow: it reads exactly one
 * optional-secret shape, `Config.Redacted(envVar).pipe(Config.option)`, the
 * idiom drivers use for an optional secret. This module consolidates that
 * idiom into one reusable, schema-first record instead of re-deriving it per
 * driver.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * Credential gate policy: none (always mounted), soft (degrades at call time), hard (vanishes at composition).
 *
 * **Details**
 *
 * - `none` — the source needs no credential; it is always mounted.
 * - `soft` — the credential is optional; the source stays registered and
 *   degrades at call time (see `ApiKeyRequired`) when the key is absent.
 * - `hard` — the credential is required; the source vanishes at composition
 *   time when the key is absent (see `ToolkitComposition`).
 *
 * **Example** (Read the soft gate)
 *
 * ```ts
 * import { SourceAuthGate } from "@beep/mcp-kit/SourceAuth"
 *
 * SourceAuthGate.Enum.soft // => "soft"
 * ```
 *
 * @see {@link SourceAuthGate.Encoded} for the input alternatives including `"none"` and `"soft"`
 * @category models
 */
// literal-case: the gate travels inside the api_key_required envelope an MCP client reads.
export const SourceAuthGate = LiteralKit(["none", "soft", "hard"]).pipe(
  $I.annotate("SourceAuthGate", {
    description:
      "Credential gate policy: none (always mounted), soft (degrades at call time), hard (vanishes at composition)."
  })
)

export type SourceAuthGate = typeof SourceAuthGate.Type

export declare namespace SourceAuthGate {
  /**
   * Encoded string literal for {@link SourceAuthGate}.
   *
   * @see {@link SourceAuthGate} for the schema that distinguishes the cases including `"none"` and `"soft"`
   * @category models
   */
  export type Encoded = "none" | "soft" | "hard"
}

/**
 * Schema-first per-source credential-gate registration.
 *
 * **Example** (Make a soft registration)
 *
 * ```ts
 * import { SourceAuthRegistration } from "@beep/mcp-kit/SourceAuth"
 *
 * const registration = SourceAuthRegistration.make({
 *   name: "USPTO Open Data Portal",
 *   envVar: "USPTO_API_KEY",
 *   gate: "soft"
 * })
 * registration.envVar // => "USPTO_API_KEY"
 * ```
 *
 * @see {@link SourceAuthRegistration.Encoded} for fields such as `name` and `envVar`
 * @category models
 */
export class SourceAuthRegistration extends S.Opaque<SourceAuthRegistration, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.NonEmptyString.pipe(
      S.annotateKey({
        description: "Human-readable source name surfaced to callers and audit records."
      })
    ),
    envVar: S.NonEmptyString.pipe(
      S.annotateKey({
        description: "Environment variable carrying the source's optional secret credential."
      })
    ),
    gate: SourceAuthGate.pipe(
      S.annotateKey({
        description: "Credential gate policy for this source."
      })
    ),
    signupUrl: S.OptionFromNullOr(S.String).pipe(
      S.annotateKey({
        description: "Optional signup URL surfaced when the credential is missing."
      }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("SourceAuthRegistration", {
      description: "Schema-first per-source credential-gate registration."
    })
  )
) {}

export declare namespace SourceAuthRegistration {
  /**
   * Encoded representation of {@link SourceAuthRegistration}.
   *
   * @see {@link SourceAuthRegistration} for the schema that checks fields such as `name` and `envVar`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly envVar: string
    readonly gate: SourceAuthGate.Encoded
    readonly signupUrl: string | null
  }
}

/**
 * Resolves a source's credential using the optional-secret idiom
 * `Config.Redacted(envVar).pipe(Config.option)`.
 *
 * **Details**
 *
 * Missing environment variables decode to `Option.none()` rather than
 * failing.
 *
 * **Example** (Resolve a missing credential to none)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 *
 * import { resolveSourceCredential, SourceAuthRegistration } from "@beep/mcp-kit/SourceAuth"
 *
 * const registration = SourceAuthRegistration.make({
 *   name: "Example",
 *   envVar: "MCP_KIT_EXAMPLE_DOES_NOT_EXIST",
 *   gate: "soft"
 * })
 *
 * const credential = Effect.runSync(resolveSourceCredential(registration))
 * O.isNone(credential) // => true
 * ```
 *
 * @category programs
 */
export const resolveSourceCredential = (
  registration: SourceAuthRegistration
): Effect.Effect<O.Option<Redacted.Redacted<string>>, Config.ConfigError> =>
  Config.Redacted(registration.envVar).pipe(Config.option)

export type SourceAuthDecision = Data.TaggedEnum<{
  readonly Mount: { readonly credential: O.Option<Redacted.Redacted<string>> }
  readonly Vanish: {}
}>

/**
 * The composition-time verdict for one registered source, with its constructors and matchers.
 *
 * **Details**
 *
 * `Mount` when the source should be registered (carrying whatever credential
 * was resolved, possibly `None` for `soft`/`none` gates), or `Vanish` when a
 * `hard`-gated source's credential is absent and the source must not be
 * registered at all.
 *
 * **Example** (Make a mount decision)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { SourceAuthDecision } from "@beep/mcp-kit/SourceAuth"
 *
 * const decision: SourceAuthDecision = SourceAuthDecision.Mount({ credential: O.none() })
 * SourceAuthDecision.$is("Mount")(decision) // => true
 * ```
 *
 * **Example** (Make a vanish decision)
 *
 * ```ts
 * import { SourceAuthDecision } from "@beep/mcp-kit/SourceAuth"
 *
 * SourceAuthDecision.$is("Vanish")(SourceAuthDecision.Vanish()) // => true
 * ```
 *
 * @category constructors
 */
export const SourceAuthDecision = Data.taggedEnum<SourceAuthDecision>()

const mountWhenPresent = (credential: O.Option<Redacted.Redacted<string>>): SourceAuthDecision =>
  O.match(credential, {
    onNone: () => SourceAuthDecision.Vanish(),
    onSome: () => SourceAuthDecision.Mount({ credential })
  })

/**
 * Decides whether a registered source should mount or vanish.
 *
 * **Details**
 *
 * Applies the hybrid gate policy: `hard` vanishes when the credential is
 * absent; `none` and `soft` always mount (and carry whatever credential, if
 * any, was resolved, so callers can degrade at call time).
 *
 * **Example** (Vanish a hard-gated source without its credential)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { decideSourceAuthMount, SourceAuthDecision, SourceAuthRegistration } from "@beep/mcp-kit/SourceAuth"
 *
 * const registration = SourceAuthRegistration.make({
 *   name: "Example",
 *   envVar: "MCP_KIT_EXAMPLE_DOES_NOT_EXIST",
 *   gate: "hard"
 * })
 *
 * const decision = Effect.runSync(decideSourceAuthMount(registration))
 * SourceAuthDecision.$is("Vanish")(decision) // => true
 * ```
 *
 * @category programs
 */
export const decideSourceAuthMount = Effect.fn("decideSourceAuthMount")(function* (
  registration: SourceAuthRegistration
): Effect.fn.Return<SourceAuthDecision, Config.ConfigError> {
  return yield* SourceAuthGate.match(registration.gate, {
    none: () => Effect.succeed(SourceAuthDecision.Mount({ credential: O.none() })),
    soft: () =>
      resolveSourceCredential(registration).pipe(Effect.map((credential) => SourceAuthDecision.Mount({ credential }))),
    hard: () => resolveSourceCredential(registration).pipe(Effect.map(mountWhenPresent))
  })
})
