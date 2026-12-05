/**
 * Boundaries that exchange redacted values between a provider and a vault.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as Redacted from "effect/Redacted"

import type { RepoError } from "../../Cli.errors.ts"
import { $I } from "../../internal/identity.ts"
import type { GitHubMint } from "./SecretCapture.schema.ts"

/**
 * Mints a GitHub installation token with access to one repository.
 *
 * @category services
 */
export interface GitHubSecretProviderShape {
  /** Exchange the App's signing credentials for an installation token. */
  readonly mint: (request: GitHubMint) => Effect.Effect<Redacted.Redacted<string>, RepoError>
  /** Revoke a token when storage fails. */
  readonly revoke: (token: Redacted.Redacted<string>) => Effect.Effect<void, RepoError>
}

/**
 * The GitHub App API used by the mint command.
 *
 * @category services
 */
export class GitHubSecretProvider extends Context.Service<GitHubSecretProvider, GitHubSecretProviderShape>()(
  $I.id("GitHubSecretProvider")
) {}

/**
 * Stores a redacted value in 1Password and verifies its reference.
 *
 * @category services
 */
export interface SecretVaultShape {
  /** Write a concealed password field and read back the reference without output. */
  readonly store: (input: {
    readonly destination: Pick<GitHubMint, "vault" | "title">
    readonly value: Redacted.Redacted<string>
  }) => Effect.Effect<string, RepoError>
}

/**
 * The 1Password write and verification route for blind capture.
 *
 * @category services
 */
export class SecretVault extends Context.Service<SecretVault, SecretVaultShape>()($I.id("SecretVault")) {}
