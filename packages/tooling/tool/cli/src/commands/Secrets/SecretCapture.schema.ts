/**
 * The public arguments and the four fields a blind capture can return.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

const GitHubId = S.String.check(S.isPattern(/^[1-9][0-9]*$/))

/**
 * Public arguments to generate and store one password
 *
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
    ...PasswordDestination.fields
  }).pipe($I.annotate("GitHubMint", { description: "Public arguments to mint and store one installation token" }))
) {
  static readonly decodeEffect = S.decodeEffect(GitHubMint)
}

export declare namespace GitHubMint {
  /**
   * The command-line spelling of the mint arguments.
   *
   * @category models
   */
  export interface Encoded {
    readonly appId: string
    readonly installationId: string
    readonly repository: string
    readonly keyRef: string
    readonly vault: string
    readonly title: string
  }
}

/**
 * Reference and fingerprint of the stored value
 *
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
   * @category models
   */
  export interface Encoded {
    readonly type: string
    readonly url: string
    readonly webSocketDebuggerUrl?: string
  }
}
