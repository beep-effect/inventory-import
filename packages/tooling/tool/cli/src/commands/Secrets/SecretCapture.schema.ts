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
