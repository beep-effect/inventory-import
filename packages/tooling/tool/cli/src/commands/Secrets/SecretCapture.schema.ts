/**
 * The public arguments and the four fields a blind capture can return.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

const GitHubId = S.String.check(S.isPattern(/^[1-9][0-9]*$/))

/**
 * The access an installation token may hold for one GitHub permission
 *
 * @see {@link GitHubPermissionLevel.Encoded} for the input alternatives `"read"` and `"write"`
 * @category models
 */
// literal-case: GitHub spells its permission levels read and write.
export const GitHubPermissionLevel = LiteralKit(["read", "write"]).pipe(
  $I.annotate("GitHubPermissionLevel", {
    description: "The access an installation token may hold for one GitHub permission"
  })
)
export type GitHubPermissionLevel = typeof GitHubPermissionLevel.Type
export declare namespace GitHubPermissionLevel {
  /**
   * `GitHubPermissionLevel` encodes as `"read"` or `"write"`.
   *
   * @see {@link GitHubPermissionLevel} for the schema that distinguishes the cases `"read"` and `"write"`
   * @category models
   */
  export type Encoded = "read" | "write"
}

/**
 * The permissions one installation token is narrowed to, each a subset of the App's
 *
 * **Details**
 *
 * Keys are GitHub's permission names, such as `metadata` or `administration`. GitHub refuses a token request that
 * asks for more than the installation holds.
 *
 * **Gotchas**
 *
 * An empty set is refused: GitHub reads a request without permissions as one for every permission the installation
 * holds.
 *
 * @see {@link GitHubPermissions.Encoded} for permission levels indexed by permission name
 * @category models
 */
export const GitHubPermissions = S.Record(S.String.check(S.isPattern(/^[a-z][a-z_]*$/)), GitHubPermissionLevel).pipe(
  S.check(S.isMinProperties(1)),
  $I.annotate("GitHubPermissions", {
    description: "The permissions one installation token is narrowed to, each a subset of the App's"
  })
)
export type GitHubPermissions = typeof GitHubPermissions.Type
export declare namespace GitHubPermissions {
  /**
   * The permission names and their levels, as GitHub's token request spells them.
   *
   * @see {@link GitHubPermissions} for the schema that checks permission levels indexed by permission name
   * @category models
   */
  export type Encoded = { readonly [name: string]: GitHubPermissionLevel.Encoded }
}

/**
 * Public arguments to generate and store one password
 *
 * @see {@link PasswordDestination.Encoded} for the `vault` and `title` fields
 * @category models
 */
export class PasswordDestination extends S.Opaque<PasswordDestination, { readonly brand: unique symbol }>()(
  S.Struct({
    vault: S.NonEmptyString.annotateKey({ description: "Destination agent vault" }),
    title: S.NonEmptyString.annotateKey({ description: "Title of the new item" })
  }).pipe($I.annotate("PasswordDestination", { description: "Public arguments to generate and store one password" }))
) {
  static readonly decodeEffect = S.decodeEffect(PasswordDestination)
}

export declare namespace PasswordDestination {
  /**
   * The command-line spelling of the password destination.
   *
   * @see {@link PasswordDestination} for the schema that checks the `vault` and `title` fields
   * @category models
   */
  export interface Encoded {
    readonly vault: string
    readonly title: string
  }
}

/**
 * Public arguments to mint and store one installation token
 *
 * @see {@link GitHubMint.Encoded} for fields such as `appId` and `installationId`
 * @category models
 */
export class GitHubMint extends S.Opaque<GitHubMint, { readonly brand: unique symbol }>()(
  S.Struct({
    appId: GitHubId.annotateKey({ description: "Numeric GitHub App ID" }),
    installationId: GitHubId.annotateKey({ description: "Numeric GitHub App installation ID" }),
    repository: S.String.check(S.isPattern(/^[a-zA-Z0-9_.-]+$/)).annotateKey({
      description: "One repository name within the installation"
    }),
    keyRef: S.String.check(S.isPattern(/^op:\/\/[^/\r\n]+\/[^/\r\n]+\/.+$/)).annotateKey({
      description: "1Password reference for the App private key"
    }),
    permissions: GitHubPermissions.pipe(
      S.withDecodingDefaultKey(Effect.succeed({ metadata: "read" as const }))
    ).annotateKey({
      description: "Permissions the token is narrowed to; metadata read when none are given"
    }),
    ...PasswordDestination.fields
  }).pipe($I.annotate("GitHubMint", { description: "Public arguments to mint and store one installation token" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(GitHubMint)
}

export declare namespace GitHubMint {
  /**
   * The command-line spelling of the mint arguments.
   *
   * @see {@link GitHubMint} for the schema that checks fields such as `appId` and `installationId`
   * @category models
   */
  export interface Encoded {
    readonly appId: string
    readonly installationId: string
    readonly repository: string
    readonly keyRef: string
    readonly permissions?: GitHubPermissions.Encoded
    readonly vault: string
    readonly title: string
  }
}

const CloudflareId = S.String.check(S.isPattern(/^[0-9a-f]{32}$/))

/**
 * Public arguments to mint and store one expiring Cloudflare token
 *
 * **Details**
 *
 * The minting credential is a user token made from Cloudflare's "Create additional tokens" template. The new token
 * holds only the named permission groups on one account and expires after the given minutes.
 *
 * @see {@link CloudflareMint.Encoded} for fields such as `keyRef` and `accountId`
 * @category models
 */
export class CloudflareMint extends S.Opaque<CloudflareMint, { readonly brand: unique symbol }>()(
  S.Struct({
    keyRef: S.String.check(S.isPattern(/^op:\/\/[^/\r\n]+\/[^/\r\n]+\/.+$/)).annotateKey({
      description: "1Password reference for the token-minting credential"
    }),
    accountId: CloudflareId.annotateKey({ description: "The one account the new token reaches" }),
    permissionGroups: S.NonEmptyArray(CloudflareId).annotateKey({
      description: "IDs of the account permission groups the new token holds"
    }),
    minutes: S.Int.check(S.isBetween({ minimum: 5, maximum: 1440 })).annotateKey({
      description: "Minutes until the new token expires, from 5 to 1440"
    }),
    ...PasswordDestination.fields
  }).pipe(
    $I.annotate("CloudflareMint", { description: "Public arguments to mint and store one expiring Cloudflare token" })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(CloudflareMint)
}

export declare namespace CloudflareMint {
  /**
   * The command-line spelling of the Cloudflare mint arguments.
   *
   * @see {@link CloudflareMint} for the schema that checks fields such as `keyRef` and `accountId`
   * @category models
   */
  export interface Encoded {
    readonly keyRef: string
    readonly accountId: string
    readonly permissionGroups: readonly [string, ...ReadonlyArray<string>]
    readonly minutes: number
    readonly vault: string
    readonly title: string
  }
}

/**
 * Reference and fingerprint of the stored value
 *
 * @see {@link SecretReceipt.Encoded} for fields such as `reference` and `length`
 * @category models
 */
export class SecretReceipt extends S.Opaque<SecretReceipt, { readonly brand: unique symbol }>()(
  S.Struct({
    reference: S.String.check(S.isPattern(/^op:\/\/[a-z0-9]{26}\/[a-z0-9]{26}\/(?:password|otp)$/)).annotateKey({
      description: "1Password reference to the stored field"
    }),
    length: S.Int.check(S.isGreaterThan(0)).annotateKey({ description: "Length of the value" }),
    prefix: S.NonEmptyString.annotateKey({ description: "First four characters of the stored value" }),
    hash: S.String.check(S.isPattern(/^[a-f0-9]{8}$/)).annotateKey({
      description: "First eight hex digits of the value's SHA-256"
    })
  }).pipe($I.annotate("SecretReceipt", { description: "Reference and fingerprint of the stored value" }))
) {}

export declare namespace SecretReceipt {
  /**
   * The fields serialized to standard output.
   *
   * @see {@link SecretReceipt} for the schema that checks fields such as `reference` and `length`
   * @category models
   */
  export interface Encoded {
    readonly reference: string
    readonly length: number
    readonly prefix: string
    readonly hash: string
  }
}

/**
 * Public arguments to capture one value shown once in the agent browser
 *
 * @see {@link PageCapture.Encoded} for fields such as `page` and `selector`
 * @category models
 */
export class PageCapture extends S.Opaque<PageCapture, { readonly brand: unique symbol }>()(
  S.Struct({
    page: S.String.check(
      S.isPattern(
        /^(?:https:\/\/[a-z0-9.-]+(?::[0-9]{1,5})?|http:\/\/(?:localhost|127\.0\.0\.1)(?::[0-9]{1,5})?)\/\S*$/u
      )
    ).annotateKey({
      description: "Start of the open tab's address: an HTTPS origin and path, or a loopback fixture"
    }),
    selector: S.NonEmptyString.check(S.isMaxLength(512)).annotateKey({
      description: "CSS selector that matches only the element showing the value"
    }),
    ...PasswordDestination.fields
  }).pipe(
    $I.annotate("PageCapture", { description: "Public arguments to capture one value shown once in the agent browser" })
  )
) {
  static readonly decodeEffect = S.decodeEffect(PageCapture)
}

export declare namespace PageCapture {
  /**
   * The command-line spelling of the page capture arguments.
   *
   * @see {@link PageCapture} for the schema that checks fields such as `page` and `selector`
   * @category models
   */
  export interface Encoded {
    readonly page: string
    readonly selector: string
    readonly vault: string
    readonly title: string
  }
}

/**
 * One target listed by the browser's DevTools endpoint
 *
 * @see {@link DevToolsPage.Encoded} for fields such as `type` and `url`
 * @category models
 */
export class DevToolsPage extends S.Opaque<DevToolsPage, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.String.annotateKey({ description: "Target kind, such as page or service_worker" }),
    url: S.String.annotateKey({ description: "Address the target shows" }),
    webSocketDebuggerUrl: S.OptionFromOptionalKey(S.String).annotateKey({
      description: "Loopback WebSocket of the target's DevTools session, when the browser offers one"
    })
  }).pipe($I.annotate("DevToolsPage", { description: "One target listed by the browser's DevTools endpoint" }))
) {}

export declare namespace DevToolsPage {
  /**
   * The target as the DevTools endpoint writes it.
   *
   * @see {@link DevToolsPage} for the schema that checks fields such as `type` and `url`
   * @category models
   */
  export interface Encoded {
    readonly type: string
    readonly url: string
    readonly webSocketDebuggerUrl?: string
  }
}
