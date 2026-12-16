/**
 * SLSA provenance for the current run, built from the runner's OIDC claims and its server URL.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { SlsaProvenance } from "@beep/sbom/SlsaProvenance"

import { ActionEnvironment } from "./ActionEnvironment.service.ts"
import type { OidcTokenError } from "./OidcTokenIssuer.service.ts"
import { OidcTokenIssuer } from "./OidcTokenIssuer.service.ts"

const DEFAULT_SERVER_URL = "https://github.com"

/**
 * Builds the current run's SLSA provenance from the runner's OIDC claims: the Actions side of `@beep/sbom`'s
 * `SlsaProvenance.forGitHubWorkflow`.
 *
 * **Details**
 *
 * `SlsaProvenance.forGitHubWorkflow` is total and does the real work, but it takes a camelCase input record, and the
 * only input anyone inside a workflow actually holds is the runner's own OIDC claims, spelled in GitHub's snake_case
 * claim names. The rename between the two is eleven all-string fields, so transposing `repository_id` and
 * `repository_owner_id` compiles, passes every type check, and produces a validly signed attestation asserting the
 * wrong provenance. This module owns that rename once, on the same `github-actions` and `sbom` seam as
 * `ActionsIdentityToken`: `sbom` must not depend on the Actions runtime, so the adapter lives here, beside the services
 * it reads.
 *
 * The construct ends at the predicate. Assembling the in-toto statement, signing it and uploading the bundle stay with
 * the consumer (`@beep/github`'s `Attestation.upload` is the upload).
 *
 * **Gotchas**
 *
 * An absent `GITHUB_SERVER_URL` outside a runner or in a partial test environment has the valid github.com default;
 * GHES supplies its own server URL.
 *
 * **Example** (Capture workflow provenance and read its builder ID)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { ActionsProvenance } from "@beep/github-actions/ActionsProvenance"
 *
 * const program = Effect.map(ActionsProvenance.capture(), (provenance) => provenance.runDetails.builder.id)
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category programs
 */
export class ActionsProvenance {
  private constructor() {}

  /**
   * The current run's SLSA provenance, built from the runner's OIDC claims.
   *
   * **Details**
   *
   * Every field `GitHubWorkflowProvenance` declares is populated from the `OidcClaims`, except `serverUrl`, which is
   * read from `GITHUB_SERVER_URL` through {@link ActionEnvironment}'s `getOptional` with `https://github.com` as the
   * default, not through the `GitHubContext` projection. The projection fails typed when a `GITHUB_*` variable is
   * missing, and a missing server URL is not a failure: it has a correct default. GHES consumers set the variable,
   * github.com consumers never should have to, and neither should think about it. (`@actions/attest` reads the same
   * variable with no default and writes the literal string `undefined` into every URL it builds, the hazard
   * `GitHubWorkflowProvenance.serverUrl` being a required field exists to prevent.)
   *
   * The audience is forwarded to the issuer's `claims` verbatim; the claims a provenance reads do not depend on it, so
   * omitting it is fine and spends no extra token mint.
   *
   * An `OidcTokenError` passes through untouched: not caught, not defaulted, not wrapped. Whether attestation is
   * mandatory or best-effort is the consumer's policy: an action that must not publish unattested lets the error
   * propagate, and one that publishes anyway catches it at its own boundary. `reason: "Unavailable"` almost always
   * means the workflow is missing `permissions: id-token: write`.
   *
   * **Example** (Construct a provenance capture for an audience)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { ActionsProvenance } from "@beep/github-actions/ActionsProvenance"
   *
   * Effect.isEffect(ActionsProvenance.capture("sigstore")) // => true
   * ```
   *
   * @category programs
   */
  static readonly capture: (
    audience?: string
  ) => Effect.Effect<SlsaProvenance, OidcTokenError, OidcTokenIssuer | ActionEnvironment> = Effect.fn(
    "ActionsProvenance.capture"
  )(function* (
    audience?: string
  ): Effect.fn.Return<SlsaProvenance, OidcTokenError, OidcTokenIssuer | ActionEnvironment> {
    const issuer = yield* OidcTokenIssuer
    const env = yield* ActionEnvironment
    const claims = yield* issuer.claims(audience)
    const configured = yield* env.getOptional("GITHUB_SERVER_URL")
    return SlsaProvenance.forGitHubWorkflow({
      serverUrl: O.isSome(configured) ? configured.value : DEFAULT_SERVER_URL,
      repository: claims.repository,
      ref: claims.ref,
      sha: claims.sha,
      eventName: claims.event_name,
      workflowRef: claims.workflow_ref,
      jobWorkflowRef: claims.job_workflow_ref,
      repositoryId: claims.repository_id,
      repositoryOwnerId: claims.repository_owner_id,
      runnerEnvironment: claims.runner_environment,
      runId: claims.run_id,
      runAttempt: claims.run_attempt
    })
  })
}
