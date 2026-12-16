/**
 * Configuration of the Microsoft 365 outbox server.
 *
 * **Details**
 *
 * The server reads its settings from the environment. The five credential settings come from 1Password through
 * `op run`; the rest are per-machine paths and limits with defaults. The mailbox is part of this configuration and of
 * nothing else: no tool takes a mailbox parameter.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import { flow, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { GraphPathSegment } from "@beep/m365/M365"
import { M365AppOnlyConfigInput, M365CertificateCredential } from "@beep/m365/M365Config"
import { getSomesStruct } from "@beep/utils/Option"
import type { XdgBaseKind } from "@beep/xdg/XdgBase"
import { XdgBase } from "@beep/xdg/XdgBase"

import { OutboxAttachmentPolicy } from "./OutboxAttachmentSource.service.ts"
import { trimmedText } from "./internal/OutboxFields.ts"
import { $I } from "./internal/identity.ts"

const ROOT_SEPARATOR = ":"
const UNRESOLVED_REFERENCE_PREFIX = "op://"
const STAGING_SUFFIX = "beep/m365-outbox/attachments"
const AUDIT_SUFFIX = "beep/m365-outbox/audit"

/**
 * The environment variable names the outbox server reads.
 *
 * **Example** (Naming the mailbox variable)
 *
 * ```ts
 * import { OUTBOX_ENV } from "@beep/m365-mcp/OutboxConfig"
 *
 * OUTBOX_ENV.mailbox
 * // => "M365_OUTBOX_MAILBOX"
 * ```
 *
 * @category constants
 */
export const OUTBOX_ENV = {
  attachmentRoots: "M365_OUTBOX_ATTACHMENT_ROOTS",
  auditDirectory: "M365_OUTBOX_AUDIT_DIR",
  certPrivateKey: "M365_OUTBOX_CERT_PRIVATE_KEY",
  certThumbprintSha256: "M365_OUTBOX_CERT_THUMBPRINT_SHA256",
  clientId: "M365_OUTBOX_CLIENT_ID",
  mailbox: "M365_OUTBOX_MAILBOX",
  maxAttachmentBytes: "M365_OUTBOX_MAX_ATTACHMENT_BYTES",
  maxAttachments: "M365_OUTBOX_MAX_ATTACHMENTS",
  maxMessageAttachmentBytes: "M365_OUTBOX_MAX_MESSAGE_ATTACHMENT_BYTES",
  tenantId: "M365_OUTBOX_TENANT_ID"
} as const

/**
 * Failure to assemble the Microsoft 365 outbox server configuration.
 *
 * **Details**
 *
 * The message names the setting at fault and never a value.
 *
 * **Example** (Naming a missing setting)
 *
 * ```ts
 * import { OutboxConfigError } from "@beep/m365-mcp/OutboxConfig"
 *
 * OutboxConfigError.make({ message: "M365_OUTBOX_MAILBOX is not set." })._tag
 * // => "OutboxConfigError"
 * ```
 *
 * @see {@link OutboxConfigError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class OutboxConfigError extends S.TaggedError<OutboxConfigError, { readonly brand: unique symbol }>(
  $I.id("OutboxConfigError")
)(
  "OutboxConfigError",
  {
    message: S.String.pipe(S.annotateKey({ description: "Which setting is missing or invalid; never its value." }))
  },
  { description: "Failure to assemble the Microsoft 365 outbox server configuration." }
) {}

export declare namespace OutboxConfigError {
  /**
   * Encoded representation of {@link OutboxConfigError}.
   *
   * @see {@link OutboxConfigError} for the schema that decodes and checks this encoded input.
   * @category errors
   */
  export interface Encoded {
    readonly _tag: "OutboxConfigError"
    readonly message: string
  }
}

/**
 * Resolved configuration of the Microsoft 365 outbox server.
 *
 * @see {@link OutboxConfig.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxConfig extends S.Opaque<OutboxConfig, { readonly brand: unique symbol }>()(
  S.Struct({
    appOnly: M365AppOnlyConfigInput.pipe(
      S.annotateKey({
        description: "App-only lane settings of the outbox's own Entra registration (certificate credential)."
      })
    ),
    attachments: OutboxAttachmentPolicy.pipe(S.annotateKey({ description: "Attachment roots and limits." })),
    auditDirectory: S.NonEmptyString.pipe(S.annotateKey({ description: "Directory of the local audit log." })),
    mailbox: GraphPathSegment.pipe(
      S.annotateKey({ description: "The one mailbox every tool addresses; fixed here, never a tool parameter." })
    )
  }).pipe($I.annotate("OutboxConfig", { description: "Resolved configuration of the Microsoft 365 outbox server." }))
) {}

export declare namespace OutboxConfig {
  /**
   * Encoded representation of {@link OutboxConfig}.
   *
   * @see {@link OutboxConfig} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly appOnly: M365AppOnlyConfigInput.Encoded
    readonly attachments: OutboxAttachmentPolicy.Encoded
    readonly auditDirectory: string
    readonly mailbox: GraphPathSegment.Encoded
  }
}

const fail = (message: string): Effect.Effect<never, OutboxConfigError> =>
  Effect.fail(OutboxConfigError.make({ message }))

const present = flow(O.map(trimmedText), O.filter(Str.isNonEmpty))

const optionalText = (name: string): Effect.Effect<O.Option<string>, OutboxConfigError> =>
  Config.String(name).pipe(
    Config.option,
    Effect.mapBoth({
      onFailure: () => OutboxConfigError.make({ message: `${name} could not be read.` }),
      onSuccess: present
    })
  )

const requiredText = (name: string): Effect.Effect<string, OutboxConfigError> =>
  optionalText(name).pipe(
    Effect.flatMap(
      O.match({
        onNone: () => fail(`${name} is not set. Start the server through its op run launcher.`),
        onSome: (value) =>
          Str.startsWith(UNRESOLVED_REFERENCE_PREFIX)(value)
            ? fail(`${name} is an unresolved 1Password reference. Start the server through op run.`)
            : Effect.succeed(value)
      })
    )
  )

const optionalInt = (name: string): Effect.Effect<O.Option<number>, OutboxConfigError> =>
  Config.Int(name).pipe(
    Config.option,
    Effect.mapError(() => OutboxConfigError.make({ message: `${name} must be a whole number.` }))
  )

const stateRoot = (kind: XdgBaseKind): Effect.Effect<string, OutboxConfigError> =>
  XdgBase.dir(kind).pipe(
    Effect.mapError(() => OutboxConfigError.make({ message: `${XdgBase.variable(kind)} could not be read.` })),
    Effect.flatMap(
      O.match({
        onNone: () => fail(`Neither ${XdgBase.variable(kind)} nor HOME is set to an absolute path.`),
        onSome: Effect.succeed
      })
    )
  )

const splitRoots = flow(Str.split(ROOT_SEPARATOR), A.map(trimmedText), A.filter(Str.isNonEmpty))

const attachmentPolicy = Effect.fnUntraced(function* (): Effect.fn.Return<OutboxAttachmentPolicy, OutboxConfigError> {
  const configuredRoots = yield* optionalText(OUTBOX_ENV.attachmentRoots)
  const roots = yield* pipe(
    configuredRoots,
    O.match({
      onNone: () => stateRoot("Data").pipe(Effect.map((dataHome) => [`${dataHome}/${STAGING_SUFFIX}`])),
      onSome: flow(splitRoots, Effect.succeed)
    })
  )
  if (!A.every(roots, Str.startsWith("/"))) {
    return yield* fail(`${OUTBOX_ENV.attachmentRoots} must list absolute directories separated by ':'.`)
  }
  const maxAttachmentBytes = yield* optionalInt(OUTBOX_ENV.maxAttachmentBytes)
  const maxAttachments = yield* optionalInt(OUTBOX_ENV.maxAttachments)
  const maxMessageAttachmentBytes = yield* optionalInt(OUTBOX_ENV.maxMessageAttachmentBytes)
  return yield* OutboxAttachmentPolicy.decodeUnknownEffect({
    createMissingRoots: O.isNone(configuredRoots),
    roots,
    ...getSomesStruct({ maxAttachmentBytes, maxAttachments, maxMessageAttachmentBytes })
  }).pipe(
    Effect.mapError(() =>
      OutboxConfigError.make({
        message: `${OUTBOX_ENV.attachmentRoots} must name at least one directory, and the attachment limits must be positive whole numbers.`
      })
    )
  )
})

/**
 * Load the outbox configuration from the ambient Effect `Config`.
 *
 * **Details**
 *
 * Required: `M365_OUTBOX_TENANT_ID`, `M365_OUTBOX_CLIENT_ID`, `M365_OUTBOX_CERT_THUMBPRINT_SHA256`,
 * `M365_OUTBOX_CERT_PRIVATE_KEY` and `M365_OUTBOX_MAILBOX`. A value that is still an `op://` reference counts as
 * missing.
 *
 * Optional: `M365_OUTBOX_ATTACHMENT_ROOTS` (absolute directories separated by `:`; when unset, the single staging
 * directory `${XDG_DATA_HOME:-$HOME/.local/share}/beep/m365-outbox/attachments`, which the server creates),
 * `M365_OUTBOX_MAX_ATTACHMENT_BYTES`, `M365_OUTBOX_MAX_MESSAGE_ATTACHMENT_BYTES`, `M365_OUTBOX_MAX_ATTACHMENTS` and
 * `M365_OUTBOX_AUDIT_DIR` (default `${XDG_STATE_HOME:-$HOME/.local/state}/beep/m365-outbox/audit`). Both defaults
 * resolve through `@beep/xdg` `XdgBase`: an XDG variable or `HOME` counts only when it holds an absolute path.
 *
 * @category programs
 */
export const loadOutboxConfig = Effect.fn("OutboxConfig.load")(function* (): Effect.fn.Return<
  OutboxConfig,
  OutboxConfigError
> {
  const tenantId = yield* requiredText(OUTBOX_ENV.tenantId)
  const clientId = yield* requiredText(OUTBOX_ENV.clientId)
  const thumbprintSha256 = yield* requiredText(OUTBOX_ENV.certThumbprintSha256)
  const privateKey = yield* requiredText(OUTBOX_ENV.certPrivateKey)
  const mailbox = yield* requiredText(OUTBOX_ENV.mailbox)
  const attachments = yield* attachmentPolicy()
  const configuredAuditDirectory = yield* optionalText(OUTBOX_ENV.auditDirectory)
  const auditDirectory = yield* pipe(
    configuredAuditDirectory,
    O.match({
      onNone: () => stateRoot("State").pipe(Effect.map((stateHome) => `${stateHome}/${AUDIT_SUFFIX}`)),
      onSome: Effect.succeed
    })
  )

  if (!GraphPathSegment.is(mailbox)) {
    return yield* fail(`${OUTBOX_ENV.mailbox} must be a mailbox address or user id.`)
  }

  return OutboxConfig.make({
    appOnly: M365AppOnlyConfigInput.make({
      clientId,
      credential: M365CertificateCredential.make({ privateKey: Redacted.make(privateKey), thumbprintSha256 }),
      tenantId
    }),
    attachments,
    auditDirectory,
    mailbox
  })
})
