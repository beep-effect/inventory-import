/**
 * Where the knowledge model reads its evidence, probes and plans: one GitHub repository, the organization whose
 * knowledge it holds, the branch its plans are read at, and a read-only token. The token is `Redacted` from the setting
 * to the request header, and never reaches a log line, a span or an error.
 *
 * **Details**
 *
 * decision: 2026-12-17-the-model-worker-reads-github-for-evidence-and-plans
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { OrganizationId } from "@inventory/kernel/Ids"

import { $I } from "./internal/identity.ts"

/**
 * The settings the knowledge model's GitHub reading is under, by what each holds.
 *
 * **Details**
 *
 * - `token`: secret. A fine-grained token that reads the repository's contents, pull requests and checks.
 * - `owner` and `repo`: the repository, as `beep-effect` and `inventory-import`.
 * - `branch`: the branch plans, probes on main and decisions are read at. Default `main`.
 * - `organization`: the id of the organization whose knowledge the repository holds; every other organization reads
 *   nothing from it.
 *
 * @category constants
 */
export const knowledgeGitHubSettings = {
  token: "KNOWLEDGE_GITHUB_TOKEN",
  owner: "KNOWLEDGE_GITHUB_OWNER",
  repo: "KNOWLEDGE_GITHUB_REPO",
  branch: "KNOWLEDGE_GITHUB_BRANCH",
  organization: "KNOWLEDGE_GITHUB_ORGANIZATION"
} as const

/**
 * A GitHub account or repository name.
 *
 * **Details**
 *
 * It holds letters, digits, `.`, `_` and `-`.
 *
 * @see {@link GitHubName.Encoded} for the form it is read from.
 * @category models
 */
export const GitHubName = S.String.check(S.isPattern(/^[A-Za-z0-9._-]+$/)).pipe(
  $I.annotate("GitHubName", { description: "A GitHub account or repository name." })
)
export type GitHubName = typeof GitHubName.Type
export declare namespace GitHubName {
  /**
   * The name as written in the setting.
   *
   * @see {@link GitHubName} for how the schema reads it.
   * @category models
   */
  export type Encoded = string
}

/**
 * The branch the knowledge model reads plans and decisions at.
 *
 * **Details**
 *
 * Its name holds letters, digits, `.`, `_`, `-` and `/`.
 *
 * @see {@link BranchName.Encoded} for the form it is read from.
 * @category models
 */
export const BranchName = S.String.check(S.isPattern(/^[A-Za-z0-9._/-]+$/)).pipe(
  $I.annotate("BranchName", { description: "The branch the knowledge model reads plans and decisions at." })
)
export type BranchName = typeof BranchName.Type
export declare namespace BranchName {
  /**
   * The branch as written in the setting.
   *
   * @see {@link BranchName} for how the schema reads it.
   * @category models
   */
  export type Encoded = string
}

/**
 * The repository the knowledge model reads, whose knowledge it holds, and the token it reads with.
 *
 * @see {@link KnowledgeGitHubSource.Encoded} for the form it is read from.
 * @category models
 */
export class KnowledgeGitHubSource extends S.Opaque<KnowledgeGitHubSource, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.annotateKey({
      description: "The organization whose knowledge the repository holds."
    }),
    owner: GitHubName.annotateKey({ description: "The repository's owner." }),
    repo: GitHubName.annotateKey({ description: "The repository's name." }),
    branch: BranchName.annotateKey({ description: "The branch plans and decisions are read at." }),
    token: S.Redacted(S.String).annotateKey({ description: "A read-only GitHub token." })
  }).pipe(
    $I.annotate("KnowledgeGitHubSource", {
      description: "The repository the knowledge model reads, whose knowledge it holds, and the token it reads with."
    })
  )
) {}
export declare namespace KnowledgeGitHubSource {
  /**
   * The source as its settings give it.
   *
   * @see {@link KnowledgeGitHubSource} for how the schema reads it.
   * @category models
   */
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
    readonly owner: GitHubName.Encoded
    readonly repo: GitHubName.Encoded
    readonly branch: BranchName.Encoded
    readonly token: Redacted.Redacted<string>
  }
}

/**
 * The knowledge model's GitHub source, read from its settings (`knowledgeGitHubSettings`).
 *
 * **Gotchas**
 *
 * A missing token, owner, repository or organization fails the layer that reads it with a `ConfigError`, so a Worker
 * without them refuses at start rather than answer that nothing was found.
 *
 * @category constants
 */
export const knowledgeGitHubSource: Config.Config<KnowledgeGitHubSource> = Config.all({
  organizationId: Config.schema(OrganizationId, knowledgeGitHubSettings.organization),
  owner: Config.schema(GitHubName, knowledgeGitHubSettings.owner),
  repo: Config.schema(GitHubName, knowledgeGitHubSettings.repo),
  branch: Config.schema(BranchName, knowledgeGitHubSettings.branch).pipe(Config.withDefault("main")),
  token: Config.Redacted(knowledgeGitHubSettings.token)
}).pipe(Config.map((settings) => KnowledgeGitHubSource.make(settings)))
