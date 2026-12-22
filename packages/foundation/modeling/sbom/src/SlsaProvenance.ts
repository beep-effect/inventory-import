/**
 * SLSA Provenance v1 for a GitHub Actions `workflow/v1` build.
 *
 * **Details**
 *
 * Design notes:
 *
 * 1. Typed, not `Record<string, unknown>`: a verifier reading a malformed predicate fails far from the mistake.
 * 2. Total, no error channel: string interpolation over already-present claims cannot throw.
 * 3. No ambient `process.env`: `serverUrl` is a field. Reading `GITHUB_SERVER_URL` with no default would put the
 *    literal string `undefined` into every URL built from an unset variable; a required field cannot do that.
 *
 * The emitted shape is byte-compatible with `@actions/attest`'s `attestProvenance`, because a verifier must see the
 * same structure whichever path produced the attestation.
 *
 * @packageDocumentation
 */

import { pipe } from "effect/Function"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { PredicateType } from "./InTotoStatement.ts"
import { $I } from "./internal/identity.ts"

/**
 * The SLSA Provenance v1 predicate type URI.
 *
 * **Example** (Identify the provenance predicate)
 *
 * ```ts
 * import { SLSA_PROVENANCE_V1 } from "@beep/sbom/SlsaProvenance"
 *
 * SLSA_PROVENANCE_V1 // => "https://slsa.dev/provenance/v1"
 * ```
 *
 * @category constants
 */
export const SLSA_PROVENANCE_V1 = "https://slsa.dev/provenance/v1" as const

/**
 * The SLSA build type identifying a GitHub Actions workflow build.
 *
 * **Details**
 *
 * A published **SLSA build-type identifier**
 * ([workflow/v1](https://github.com/slsa-framework/github-actions-buildtypes/tree/main/workflow/v1)) — it names a
 * provenance shape, not an Actions runtime detail — which is why it lives with the provenance model rather than in an
 * Actions driver module.
 *
 * **Example** (Identify a GitHub Actions workflow build)
 *
 * ```ts
 * import { GITHUB_BUILD_TYPE } from "@beep/sbom/SlsaProvenance"
 *
 * GITHUB_BUILD_TYPE // => "https://actions.github.io/buildtypes/workflow/v1"
 * ```
 *
 * @category constants
 */
export const GITHUB_BUILD_TYPE = "https://actions.github.io/buildtypes/workflow/v1" as const

/**
 * How the build was invoked, and what it was invoked from.
 *
 * **Example** (Record the workflow and consumed commit)
 *
 * ```ts
 * import { GITHUB_BUILD_TYPE, SlsaBuildDefinition } from "@beep/sbom/SlsaProvenance"
 *
 * const definition = SlsaBuildDefinition.make({
 *   buildType: GITHUB_BUILD_TYPE,
 *   externalParameters: {
 *     workflow: {
 *       ref: "refs/heads/main",
 *       repository: "https://github.com/acme/app",
 *       path: ".github/workflows/release.yml"
 *     }
 *   },
 *   internalParameters: {
 *     github: {
 *       event_name: "push",
 *       repository_id: "1",
 *       repository_owner_id: "2",
 *       runner_environment: "github-hosted"
 *     }
 *   },
 *   resolvedDependencies: [
 *     {
 *       uri: "git+https://github.com/acme/app@refs/heads/main",
 *       digest: { gitCommit: "0123456789abcdef0123456789abcdef01234567" }
 *     }
 *   ]
 * })
 * definition.externalParameters.workflow.path // => ".github/workflows/release.yml"
 * ```
 *
 * @see {@link SlsaBuildDefinition.Encoded} for fields such as `buildType` and `externalParameters`
 * @category models
 */
export class SlsaBuildDefinition extends S.Opaque<SlsaBuildDefinition, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The build type URI — {@link GITHUB_BUILD_TYPE} for an Actions workflow. */
    buildType: S.String.pipe(
      S.annotateKey({
        description: "The build type URI — GITHUB_BUILD_TYPE for an Actions workflow."
      })
    ),
    /** Parameters an external party controls: for Actions, the workflow itself. */
    externalParameters: S.Struct({
      /** The workflow the build ran. */
      workflow: S.Struct({
        /** The git ref the workflow ran on. */
        ref: S.String.pipe(S.annotateKey({ description: "The git ref the workflow ran on." })),
        /** The repository's browsable URL. */
        repository: S.String.pipe(S.annotateKey({ description: "The repository's browsable URL." })),
        /** The workflow file's path within the repository. */
        path: S.String.pipe(S.annotateKey({ description: "The workflow file's path within the repository." }))
      }).pipe(S.annotateKey({ description: "The workflow the build ran." }))
    }).pipe(
      S.annotateKey({
        description: "Parameters an external party controls: for Actions, the workflow itself."
      })
    ),
    /** Parameters the build platform controls. */
    internalParameters: S.Struct({
      /** The Actions-specific half, spelled in the claim names the platform uses. */
      github: S.Struct({
        /** The event that triggered the workflow. */
        event_name: S.String.pipe(S.annotateKey({ description: "The event that triggered the workflow." })),
        /** The repository's numeric id. */
        repository_id: S.String.pipe(S.annotateKey({ description: "The repository's numeric id." })),
        /** The repository owner's numeric id. */
        repository_owner_id: S.String.pipe(S.annotateKey({ description: "The repository owner's numeric id." })),
        /** `github-hosted` or `self-hosted`. */
        runner_environment: S.String.pipe(S.annotateKey({ description: "github-hosted or self-hosted." }))
      }).pipe(
        S.annotateKey({
          description: "The Actions-specific half, spelled in the claim names the platform uses."
        })
      )
    }).pipe(S.annotateKey({ description: "Parameters the build platform controls." })),
    /** The artifacts the build consumed — for Actions, the commit it built. */
    resolvedDependencies: S.Array(
      S.Struct({
        /** A URI naming the dependency. */
        uri: S.String.pipe(S.annotateKey({ description: "A URI naming the dependency." })),
        /** Algorithm to digest; `gitCommit` for a repository. */
        digest: S.Record(S.String, S.String).pipe(
          S.annotateKey({ description: "Algorithm to digest; gitCommit for a repository." })
        )
      })
    ).pipe(
      S.annotateKey({
        description: "The artifacts the build consumed — for Actions, the commit it built."
      })
    )
  }).pipe(
    $I.annotate("SlsaBuildDefinition", { description: "How the build was invoked, and what it was invoked from." })
  )
) {
  static readonly is = S.is(SlsaBuildDefinition)
  static readonly decodeEffect = S.decodeEffect(SlsaBuildDefinition)
  static readonly encodeEffect = S.encodeEffect(SlsaBuildDefinition)
  static readonly equivalence = S.toEquivalence(SlsaBuildDefinition)
}

export declare namespace SlsaBuildDefinition {
  /**
   * `SlsaBuildDefinition` as it is encoded.
   *
   * @see {@link SlsaBuildDefinition} for the schema that checks fields such as `buildType` and `externalParameters`
   * @category models
   */
  export interface Encoded {
    readonly buildType: string
    readonly externalParameters: {
      readonly workflow: {
        readonly ref: string
        readonly repository: string
        readonly path: string
      }
    }
    readonly internalParameters: {
      readonly github: {
        readonly event_name: string
        readonly repository_id: string
        readonly repository_owner_id: string
        readonly runner_environment: string
      }
    }
    readonly resolvedDependencies: ReadonlyArray<{
      readonly uri: string
      readonly digest: { readonly [x: string]: string }
    }>
  }
}

/**
 * Who ran the build, and the record of that run.
 *
 * **Example** (Locate the workflow run attempt)
 *
 * ```ts
 * import { SlsaRunDetails } from "@beep/sbom/SlsaProvenance"
 *
 * const details = SlsaRunDetails.make({
 *   builder: { id: "https://github.com/acme/app/.github/workflows/release.yml@refs/heads/main" },
 *   metadata: { invocationId: "https://github.com/acme/app/actions/runs/3/attempts/1" }
 * })
 * details.metadata.invocationId // => "https://github.com/acme/app/actions/runs/3/attempts/1"
 * ```
 *
 * @see {@link SlsaRunDetails.Encoded} for the `builder` and `metadata` fields
 * @category models
 */
export class SlsaRunDetails extends S.Opaque<SlsaRunDetails, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The build platform's identity. */
    builder: S.Struct({
      /** A URI identifying the builder — the reusable workflow, for Actions. */
      id: S.String.pipe(
        S.annotateKey({
          description: "A URI identifying the builder — the reusable workflow, for Actions."
        })
      )
    }).pipe(S.annotateKey({ description: "The build platform's identity." })),
    /** Metadata about this particular run. */
    metadata: S.Struct({
      /** A URI locating the run that produced the artifact. */
      invocationId: S.String.pipe(
        S.annotateKey({
          description: "A URI locating the run that produced the artifact."
        })
      )
    }).pipe(S.annotateKey({ description: "Metadata about this particular run." }))
  }).pipe($I.annotate("SlsaRunDetails", { description: "Who ran the build, and the record of that run." }))
) {
  static readonly is = S.is(SlsaRunDetails)
  static readonly decodeEffect = S.decodeEffect(SlsaRunDetails)
  static readonly encodeEffect = S.encodeEffect(SlsaRunDetails)
  static readonly equivalence = S.toEquivalence(SlsaRunDetails)
}

export declare namespace SlsaRunDetails {
  /**
   * `SlsaRunDetails` as it is encoded.
   *
   * @see {@link SlsaRunDetails} for the schema that checks the `builder` and `metadata` fields
   * @category models
   */
  export interface Encoded {
    readonly builder: {
      readonly id: string
    }
    readonly metadata: {
      readonly invocationId: string
    }
  }
}

/**
 * The claims and runner facts a GitHub Actions provenance predicate is built from.
 *
 * **Details**
 *
 * A plain input record, **not** a service. There is nothing to swap and no IO to invert — it is the argument to a data
 * constructor.
 *
 * Fields are camelCase here and re-spelled to the platform's claim names where the predicate demands it, so a caller
 * reads its own vocabulary and the emitted document keeps the specification's.
 *
 * **Example** (Decode GitHub workflow claims)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { GitHubWorkflowProvenance } from "@beep/sbom/SlsaProvenance"
 *
 * const claims = await Effect.runPromise(
 *   GitHubWorkflowProvenance.decodeEffect({
 *     serverUrl: "https://github.com",
 *     repository: "acme/app",
 *     ref: "refs/heads/main",
 *     sha: "0123456789abcdef0123456789abcdef01234567",
 *     eventName: "push",
 *     workflowRef: "acme/app/.github/workflows/release.yml@refs/heads/main",
 *     jobWorkflowRef: "acme/app/.github/workflows/release.yml@refs/heads/main",
 *     repositoryId: "1",
 *     repositoryOwnerId: "2",
 *     runnerEnvironment: "github-hosted",
 *     runId: "3",
 *     runAttempt: "1"
 *   })
 * )
 * claims.repository // => "acme/app"
 * ```
 *
 * @see {@link GitHubWorkflowProvenance.Encoded} for fields such as `serverUrl` and `repository`
 * @see {@link SlsaProvenance.forGitHubWorkflow} for how to construct provenance from workflow details
 * @category models
 */
export class GitHubWorkflowProvenance extends S.Opaque<GitHubWorkflowProvenance, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The GitHub server's base URL — `https://github.com`, or a GHES host. */
    serverUrl: S.String.pipe(
      S.annotateKey({
        description: "The GitHub server's base URL — https://github.com, or a GHES host."
      })
    ),
    /** `owner/repo`. */
    repository: S.String.pipe(S.annotateKey({ description: "owner/repo." })),
    /** The git ref built. */
    ref: S.String.pipe(S.annotateKey({ description: "The git ref built." })),
    /** The commit built. */
    sha: S.String.pipe(S.annotateKey({ description: "The commit built." })),
    /** The event that triggered the workflow. */
    eventName: S.String.pipe(S.annotateKey({ description: "The event that triggered the workflow." })),
    /** The GitHub Actions workflow reference (repository, workflow file, and git ref). */
    workflowRef: S.String.pipe(
      S.annotateKey({
        description: "The GitHub Actions workflow reference (repository, workflow file, and git ref)."
      })
    ),
    /** The job's workflow reference, which identifies the builder. */
    jobWorkflowRef: S.String.pipe(
      S.annotateKey({
        description: "The job's workflow reference, which identifies the builder."
      })
    ),
    /** The repository's numeric id. */
    repositoryId: S.String.pipe(S.annotateKey({ description: "The repository's numeric id." })),
    /** The repository owner's numeric id. */
    repositoryOwnerId: S.String.pipe(S.annotateKey({ description: "The repository owner's numeric id." })),
    /** `github-hosted` or `self-hosted`. */
    runnerEnvironment: S.String.pipe(S.annotateKey({ description: "github-hosted or self-hosted." })),
    /** The workflow run's id. */
    runId: S.String.pipe(S.annotateKey({ description: "The workflow run's id." })),
    /** Which attempt of that run this is. */
    runAttempt: S.String.pipe(S.annotateKey({ description: "Which attempt of that run this is." }))
  }).pipe(
    $I.annotate("GitHubWorkflowProvenance", {
      description: "The claims and runner facts a GitHub Actions provenance predicate is built from."
    })
  )
) {
  static readonly is = S.is(GitHubWorkflowProvenance)
  static readonly decodeEffect = S.decodeEffect(GitHubWorkflowProvenance)
  static readonly encodeEffect = S.encodeEffect(GitHubWorkflowProvenance)
  static readonly equivalence = S.toEquivalence(GitHubWorkflowProvenance)
}

export declare namespace GitHubWorkflowProvenance {
  /**
   * `GitHubWorkflowProvenance` as it is encoded.
   *
   * @see {@link GitHubWorkflowProvenance} for the schema that checks fields such as `serverUrl` and `repository`
   * @category models
   */
  export interface Encoded {
    readonly serverUrl: string
    readonly repository: string
    readonly ref: string
    readonly sha: string
    readonly eventName: string
    readonly workflowRef: string
    readonly jobWorkflowRef: string
    readonly repositoryId: string
    readonly repositoryOwnerId: string
    readonly runnerEnvironment: string
    readonly runId: string
    readonly runAttempt: string
  }
}

const workflowPathOf = (input: GitHubWorkflowProvenance.Encoded): string =>
  pipe(input.workflowRef, Str.replace(`${input.repository}/`, ""), Str.replace(/@[\s\S]*$/, ""))

/**
 * A SLSA Provenance v1 predicate.
 *
 * **Example** (Create provenance for a GitHub Actions workflow)
 *
 * ```ts
 * import { SlsaProvenance } from "@beep/sbom/SlsaProvenance"
 *
 * const provenance = SlsaProvenance.forGitHubWorkflow({
 *   serverUrl: "https://github.com",
 *   repository: "acme/app",
 *   ref: "refs/heads/main",
 *   sha: "0123456789abcdef0123456789abcdef01234567",
 *   eventName: "push",
 *   workflowRef: "acme/app/.github/workflows/release.yml@refs/heads/main",
 *   jobWorkflowRef: "acme/app/.github/workflows/release.yml@refs/heads/main",
 *   repositoryId: "1",
 *   repositoryOwnerId: "2",
 *   runnerEnvironment: "github-hosted",
 *   runId: "3",
 *   runAttempt: "1"
 * })
 * provenance.buildDefinition.externalParameters.workflow.path // => ".github/workflows/release.yml"
 * ```
 *
 * @see {@link SlsaProvenance.Encoded} for the `buildDefinition` and `runDetails` fields
 * @category models
 */
export class SlsaProvenance extends S.Opaque<SlsaProvenance, { readonly brand: unique symbol }>()(
  S.Struct({
    /** What was built, and from what. */
    buildDefinition: SlsaBuildDefinition.pipe(S.annotateKey({ description: "What was built, and from what." })),
    /** Who built it, and when. */
    runDetails: SlsaRunDetails.pipe(S.annotateKey({ description: "Who built it, and when." }))
  }).pipe($I.annotate("SlsaProvenance", { description: "A SLSA Provenance v1 predicate." }))
) {
  static readonly is = S.is(SlsaProvenance)
  static readonly decodeEffect = S.decodeEffect(SlsaProvenance)
  static readonly encodeEffect = S.encodeEffect(SlsaProvenance)
  static readonly equivalence = S.toEquivalence(SlsaProvenance)

  /**
   * The predicate type URI a statement carrying this must declare.
   *
   * **Example** (Select the statement predicate type)
   *
   * ```ts
   * import { SlsaProvenance } from "@beep/sbom/SlsaProvenance"
   *
   * SlsaProvenance.predicateType // => "https://slsa.dev/provenance/v1"
   * ```
   *
   * @category constants
   */
  static readonly predicateType: PredicateType = SLSA_PROVENANCE_V1

  /**
   * The build type this package's GitHub-workflow constructor stamps.
   *
   * **Example** (Read the constructor build type)
   *
   * ```ts
   * import { SlsaProvenance } from "@beep/sbom/SlsaProvenance"
   *
   * SlsaProvenance.buildType // => "https://actions.github.io/buildtypes/workflow/v1"
   * ```
   *
   * @category constants
   */
  static readonly buildType: string = GITHUB_BUILD_TYPE

  /**
   * Provenance for a GitHub Actions `workflow/v1` build.
   *
   * **Details**
   *
   * **Total** — a pure projection of its argument. Every value it needs is already in the input; nothing is read from
   * the environment and nothing can fail.
   *
   * **Gotchas**
   *
   * The workflow `path` is `workflowRef` with the repository prefix and the `@ref` suffix removed
   * (stripping the leading `repository/` segment and trailing `@ref` suffix), reproducing `@actions/attest`'s
   * extraction exactly, first occurrence and first `@` included: a divergence here is a divergence in the emitted
   * predicate.
   *
   * **Example** (Project claims into the workflow predicate)
   *
   * ```ts
   * import { SlsaProvenance } from "@beep/sbom/SlsaProvenance"
   *
   * const provenance = SlsaProvenance.forGitHubWorkflow({
   *   serverUrl: "https://github.com",
   *   repository: "acme/app",
   *   ref: "refs/heads/main",
   *   sha: "0123456789abcdef0123456789abcdef01234567",
   *   eventName: "push",
   *   workflowRef: "acme/app/.github/workflows/release.yml@refs/heads/main",
   *   jobWorkflowRef: "acme/app/.github/workflows/release.yml@refs/heads/main",
   *   repositoryId: "1",
   *   repositoryOwnerId: "2",
   *   runnerEnvironment: "github-hosted",
   *   runId: "3",
   *   runAttempt: "1"
   * })
   * provenance.runDetails.metadata.invocationId // => "https://github.com/acme/app/actions/runs/3/attempts/1"
   * ```
   *
   * @category constructors
   */
  static forGitHubWorkflow(input: GitHubWorkflowProvenance.Encoded): SlsaProvenance {
    return SlsaProvenance.make({
      buildDefinition: {
        buildType: GITHUB_BUILD_TYPE,
        externalParameters: {
          workflow: {
            ref: input.ref,
            repository: `${input.serverUrl}/${input.repository}`,
            path: workflowPathOf(input)
          }
        },
        internalParameters: {
          github: {
            event_name: input.eventName,
            repository_id: input.repositoryId,
            repository_owner_id: input.repositoryOwnerId,
            runner_environment: input.runnerEnvironment
          }
        },
        resolvedDependencies: [
          {
            uri: `git+${input.serverUrl}/${input.repository}@${input.ref}`,
            digest: { gitCommit: input.sha }
          }
        ]
      },
      runDetails: {
        builder: { id: `${input.serverUrl}/${input.jobWorkflowRef}` },
        metadata: {
          invocationId: `${input.serverUrl}/${input.repository}/actions/runs/${input.runId}/attempts/${input.runAttempt}`
        }
      }
    })
  }
}

export declare namespace SlsaProvenance {
  /**
   * `SlsaProvenance` as it is encoded.
   *
   * @see {@link SlsaProvenance} for the schema that checks the `buildDefinition` and `runDetails` fields
   * @category models
   */
  export interface Encoded {
    readonly buildDefinition: SlsaBuildDefinition.Encoded
    readonly runDetails: SlsaRunDetails.Encoded
  }
}
