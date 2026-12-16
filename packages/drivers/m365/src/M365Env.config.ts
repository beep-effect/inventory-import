/**
 * App-only lane settings loaded from prefixed environment variables.
 *
 * **Details**
 *
 * One loader for every host that runs the app-only lane under `op run`: it
 * reads `<PREFIX>_TENANT_ID`, `<PREFIX>_CLIENT_ID`,
 * `<PREFIX>_CERT_THUMBPRINT_SHA256`, `<PREFIX>_CERT_PRIVATE_KEY` and
 * `<PREFIX>_MAILBOX` through `effect/Config`, and refuses a value that is still
 * an `op://` reference. Errors name the setting, never its value.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { M365AppOnlyConfigInput, M365CertificateCredential } from "./M365.config.ts"
import { M365EnvError } from "./M365.errors.ts"
import { GraphPathSegment } from "./M365.service.ts"
import { $I } from "./internal/identity.ts"

const UNRESOLVED_REFERENCE_PREFIX = "op://"

const CertThumbprintSha256 = S.String.check(
  S.isPattern(/^[0-9A-Fa-f]{64}$/, {
    title: "Certificate SHA-256 thumbprint",
    description:
      "The certificate's SHA-256 thumbprint as 64 hex digits in either case: `openssl x509 -noout -fingerprint -sha256` output with the label up to its `=` and every colon removed."
  })
).pipe(withStatics((schema) => ({ is: S.is(schema) })))

/**
 * Prefix of the Microsoft 365 app-only environment variables.
 *
 * **Details**
 *
 * Prefix of the app-only environment variables, such as `M365_OUTBOX`.
 *
 * **Example** (Check a prefix)
 *
 * ```ts
 * import { M365EnvPrefix } from "@beep/m365/M365Env"
 *
 * M365EnvPrefix.is("M365_OUTBOX") // => true
 * M365EnvPrefix.is("m365-outbox") // => false
 * ```
 *
 * @see {@link M365EnvPrefix.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const M365EnvPrefix = S.String.check(
  S.isPattern(/^[A-Z][A-Z0-9_]*$/, {
    title: "Environment prefix",
    description: "Upper-case letters, digits and underscores, starting with a letter."
  })
).pipe(
  $I.annotate("M365EnvPrefix", {
    description: "Prefix of the Microsoft 365 app-only environment variables."
  }),
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema), is: S.is(schema) }))
)

export type M365EnvPrefix = typeof M365EnvPrefix.Type

export declare namespace M365EnvPrefix {
  /**
   * {@link M365EnvPrefix} as it is encoded.
   *
   * @see {@link M365EnvPrefix} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = string
}

/**
 * Names of the environment variables of one Microsoft 365 app-only prefix.
 *
 * **Details**
 *
 * Names of the five environment variables one prefix stands for.
 *
 * **Example** (Name the variables of a prefix)
 *
 * ```ts
 * import { m365AppOnlyEnvNames } from "@beep/m365/M365Env"
 *
 * m365AppOnlyEnvNames("M365_OUTBOX").mailbox // => "M365_OUTBOX_MAILBOX"
 * ```
 *
 * @see {@link M365AppOnlyEnvNames.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365AppOnlyEnvNames extends S.Opaque<M365AppOnlyEnvNames, { readonly brand: unique symbol }>()(
  S.Struct({
    tenantId: S.NonEmptyString.annotateKey({ description: "Variable holding the Entra tenant id." }),
    clientId: S.NonEmptyString.annotateKey({ description: "Variable holding the Entra application id." }),
    certThumbprintSha256: S.NonEmptyString.annotateKey({
      description: "Variable holding the hex SHA-256 thumbprint of the registered certificate."
    }),
    certPrivateKeyVariable: S.NonEmptyString.annotateKey({
      description: "Variable holding the PEM private key of the registered certificate."
    }),
    mailbox: S.NonEmptyString.annotateKey({ description: "Variable holding the mailbox address or user id." })
  }).pipe(
    $I.annotate("M365AppOnlyEnvNames", {
      description: "Names of the environment variables of one Microsoft 365 app-only prefix."
    })
  )
) {}

export declare namespace M365AppOnlyEnvNames {
  /**
   * {@link M365AppOnlyEnvNames} as it is encoded.
   *
   * @see {@link M365AppOnlyEnvNames} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly tenantId: string
    readonly clientId: string
    readonly certThumbprintSha256: string
    readonly certPrivateKeyVariable: string
    readonly mailbox: string
  }
}

/**
 * Name the five app-only environment variables of a prefix.
 *
 * **Example** (Docket lane names)
 *
 * ```ts
 * import { m365AppOnlyEnvNames } from "@beep/m365/M365Env"
 *
 * m365AppOnlyEnvNames("CLOUD_M365_DOCKET").tenantId // => "CLOUD_M365_DOCKET_TENANT_ID"
 * ```
 *
 * @category constructors
 */
export const m365AppOnlyEnvNames = (prefix: M365EnvPrefix): M365AppOnlyEnvNames =>
  M365AppOnlyEnvNames.make({
    tenantId: `${prefix}_TENANT_ID`,
    clientId: `${prefix}_CLIENT_ID`,
    certThumbprintSha256: `${prefix}_CERT_THUMBPRINT_SHA256`,
    certPrivateKeyVariable: `${prefix}_CERT_PRIVATE_KEY`,
    mailbox: `${prefix}_MAILBOX`
  })

/**
 * Microsoft 365 app-only lane settings and mailbox loaded from prefixed environment variables.
 *
 * **Details**
 *
 * App-only lane settings and the one mailbox they address.
 *
 * **Example** (Assemble settings by hand)
 *
 * ```ts
 * import { M365AppOnlyConfigInput, M365CertificateCredential } from "@beep/m365/M365Config"
 * import { M365AppOnlyEnvSettings } from "@beep/m365/M365Env"
 * import * as Redacted from "effect/Redacted"
 *
 * const settings = M365AppOnlyEnvSettings.make({
 *   appOnly: M365AppOnlyConfigInput.make({
 *     clientId: "client-id",
 *     credential: M365CertificateCredential.make({
 *       privateKey: Redacted.make("pem-private-key-from-a-protected-store"),
 *       thumbprintSha256: "AB12"
 *     }),
 *     tenantId: "tenant-id"
 *   }),
 *   mailbox: "mailbox@example.test"
 * })
 * settings.mailbox // => "mailbox@example.test"
 * ```
 *
 * @see {@link M365AppOnlyEnvSettings.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365AppOnlyEnvSettings extends S.Opaque<M365AppOnlyEnvSettings, { readonly brand: unique symbol }>()(
  S.Struct({
    appOnly: M365AppOnlyConfigInput.annotateKey({
      description: "App-only lane settings (certificate credential) for `M365.makeAppOnlyLiveLayer`."
    }),
    mailbox: GraphPathSegment.annotateKey({ description: "Mailbox address or user id the lane addresses." })
  }).pipe(
    $I.annotate("M365AppOnlyEnvSettings", {
      description: "Microsoft 365 app-only lane settings and mailbox loaded from prefixed environment variables."
    })
  )
) {}

export declare namespace M365AppOnlyEnvSettings {
  /**
   * {@link M365AppOnlyEnvSettings} as it is encoded.
   *
   * @see {@link M365AppOnlyEnvSettings} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly appOnly: M365AppOnlyConfigInput.Encoded
    readonly mailbox: GraphPathSegment.Encoded
  }
}

// A setting is present when its value holds something besides spaces; the spaces around it are not part of it.
const PresentText = S.Trim.check(S.isMinLength(1)).pipe(
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

const present = (value: O.Option<string>): O.Option<string> => O.flatMap(value, PresentText.decodeUnknownOption)

const optionalText = (name: string): Effect.Effect<O.Option<string>, M365EnvError> =>
  Config.String(name).pipe(
    Config.option,
    Effect.mapBoth({ onFailure: () => M365EnvError.of(name, "Unreadable"), onSuccess: present })
  )

const requiredText = (name: string): Effect.Effect<string, M365EnvError> =>
  optionalText(name).pipe(
    Effect.flatMap(
      O.match({
        onNone: () => Effect.fail(M365EnvError.of(name, "Missing")),
        onSome: (value) =>
          Str.startsWith(UNRESOLVED_REFERENCE_PREFIX)(value)
            ? Effect.fail(M365EnvError.of(name, "UnresolvedReference"))
            : Effect.succeed(value)
      })
    )
  )

/**
 * Load the app-only lane settings of one prefix from the ambient `Config`.
 *
 * **Details**
 *
 * Every one of the five variables is required. A value that still starts with
 * `op://` is refused as `unresolved-reference`; a mailbox that is not a safe
 * Graph path segment, or a thumbprint that is not 64 hex digits, as `invalid`,
 * before any private key reaches the credential. The result feeds
 * `M365.makeAppOnlyLiveLayer(settings.appOnly)`.
 *
 * **Example** (Load the outbox lane settings)
 *
 * ```ts
 * import { loadM365AppOnlyEnv } from "@beep/m365/M365Env"
 * import * as Effect from "effect/Effect"
 *
 * const program = loadM365AppOnlyEnv("M365_OUTBOX").pipe(Effect.map((settings) => settings.mailbox))
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category constants
 */
export const loadM365AppOnlyEnv = Effect.fn("M365.loadAppOnlyEnv")(function* (
  prefix: string
): Effect.fn.Return<M365AppOnlyEnvSettings, M365EnvError> {
  const envPrefix = yield* M365EnvPrefix.decodeUnknownEffect(prefix).pipe(
    Effect.mapError(() => M365EnvError.of("The environment prefix", "Invalid"))
  )
  const names = m365AppOnlyEnvNames(envPrefix)
  const tenantId = yield* requiredText(names.tenantId)
  const clientId = yield* requiredText(names.clientId)
  const thumbprintSha256 = yield* requiredText(names.certThumbprintSha256)
  if (!CertThumbprintSha256.is(thumbprintSha256)) {
    return yield* M365EnvError.of(names.certThumbprintSha256, "Invalid")
  }
  const privateKey = yield* requiredText(names.certPrivateKeyVariable)
  const mailbox = yield* requiredText(names.mailbox)
  if (!GraphPathSegment.is(mailbox)) {
    return yield* M365EnvError.of(names.mailbox, "Invalid")
  }
  return M365AppOnlyEnvSettings.make({
    appOnly: M365AppOnlyConfigInput.make({
      clientId,
      credential: M365CertificateCredential.make({ privateKey: Redacted.make(privateKey), thumbprintSha256 }),
      tenantId
    }),
    mailbox
  })
})
