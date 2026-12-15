/**
 * Repository settings through GitHub's REST and GraphQL APIs.
 *
 * **Details**
 *
 * Reads and patches a repository's settings, routes the settings only GraphQL can write through `updateRepository`,
 * and looks up the default branch, node id and owner type. `security_and_analysis` blocks are normalised to the shape
 * the PATCH accepts before anything is sent.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { GitHubClientShape } from "./GitHubClient.service.ts"
import { GitHubClient } from "./GitHubClient.service.ts"
import type { GitHubError } from "./GitHubError.rules.ts"
import type { GitHubGraphQLError } from "./GraphQL.schema.ts"
import { GraphQLDocument } from "./GraphQL.schema.ts"
import { Repo } from "./Repo.service.ts"
import type * as Rest from "./Rest.schema.ts"
import { $I } from "./internal/identity.ts"
import { UnstubbedAccess, UnstubbedTarget, unstubbedFor } from "./internal/testDouble.ts"

/**
 * Everything GitHub reports about a repository.
 *
 * **Details**
 *
 * The **generated** response type for `GET /repos/{owner}/{repo}`, not a hand-written projection, so every field
 * GitHub documents is available with its documented type.
 *
 * @category models
 */
export type RepositorySettings = Rest.Data<"GET /repos/{owner}/{repo}">

/**
 * The fields `PATCH /repos/{owner}/{repo}` accepts, minus the coordinate.
 *
 * @category models
 */
export type RepositoryPatch = Omit<Rest.Params<"PATCH /repos/{owner}/{repo}">, "owner" | "repo">

/**
 * A {@link RepositoryPatch} under construction, where an absent field may be spelled as an explicit `undefined`.
 *
 * **Details**
 *
 * The shape you actually have when you are applying only what a user configured. Octokit's generated params spell an
 * optional field as `has_issues?: boolean`, **not** `has_issues?: boolean | undefined`, so under
 * `exactOptionalPropertyTypes` a `Partial<T>` built from your own settings schema does not assign to
 * `RepositoryPatch` at all. This type does, and {@link repositoryPatch} turns it into one.
 *
 * @category models
 */
export type RepositoryPatchDraft = {
  readonly [K in keyof RepositoryPatch]?: RepositoryPatch[K] | undefined
}

/**
 * A {@link RepositoryPatch} from a draft, dropping every explicitly `undefined` field.
 *
 * **Details**
 *
 * The supported spelling for "apply only what was configured", the natural shape for a sync action, without a cast at
 * the call site.
 *
 * Dropping the key rather than sending `undefined` is what the wire needs: `PATCH` treats an absent field as "leave it
 * alone", while an explicit `null` or `undefined` is a value.
 *
 * A key-by-key loop still defeats TypeScript's correlation between two indexed accesses (`draft[key] = source[key]`
 * over a union `key`), which no helper can fix: build the draft as a literal where you can.
 *
 * **Example** (Build a repository patch from configured fields)
 *
 * ```ts
 * import { repositoryPatch } from "@beep/github/GitHubRepository"
 *
 * const config: { has_issues: boolean | undefined; has_wiki: boolean | undefined; description: string | undefined } = {
 *   has_issues: true,
 *   has_wiki: undefined,
 *   description: "App"
 * }
 *
 * const patch = repositoryPatch({
 *   has_issues: config.has_issues,
 *   has_wiki: config.has_wiki,
 *   description: config.description
 * })
 * patch // => { has_issues: true, description: "App" }
 * ```
 *
 * @category constructors
 */
export const repositoryPatch = (draft: RepositoryPatchDraft): RepositoryPatch => {
  const out: Record<string, unknown> = {}
  for (const [key, value] of R.toEntries<string, unknown>(draft)) {
    if (P.isNotUndefined(value)) out[key] = value
  }
  return out
}

/**
 * Whether an account is a user or an organization.
 *
 * **Example** (Validate an owner type)
 *
 * ```ts
 * import { OwnerType } from "@beep/github/GitHubRepository"
 *
 * OwnerType.is.Organization("Organization") // => true
 * ```
 *
 * @category models
 */
export const OwnerType = LiteralKit(["User", "Organization"]).pipe(
  $I.annotate("OwnerType", { description: "Whether an account is a user or an organization." })
)

export type OwnerType = typeof OwnerType.Type

export declare namespace OwnerType {
  /**
   * {@link OwnerType} as it is encoded.
   *
   * @category models
   */
  export type Encoded = "User" | "Organization"
}

/**
 * Fields in the user-facing `security_and_analysis` block that GitHub accepts as `{ status: "enabled" | "disabled" }`.
 *
 * **Details**
 *
 * A caller supplies the bare string; it is wrapped before sending.
 *
 * **Example** (Recognize a security status field)
 *
 * ```ts
 * import * as HashSet from "effect/HashSet"
 *
 * import { SECURITY_ANALYSIS_STATUS_FIELDS } from "@beep/github/GitHubRepository"
 *
 * HashSet.has(SECURITY_ANALYSIS_STATUS_FIELDS, "secret_scanning") // => true
 * ```
 *
 * @category constants
 */
export const SECURITY_ANALYSIS_STATUS_FIELDS: HashSet.HashSet<string> = HashSet.make(
  "advanced_security",
  "code_security",
  "secret_scanning",
  "secret_scanning_push_protection",
  "secret_scanning_ai_detection",
  "secret_scanning_non_provider_patterns",
  "secret_scanning_delegated_alert_dismissal",
  "secret_scanning_delegated_bypass",
  "dependabot_security_updates"
)

/**
 * Settings reachable **only** through the GraphQL `updateRepository` mutation, mapped from snake_case keys to camelCase
 * GraphQL input fields.
 *
 * **Gotchas**
 *
 * GitHub never exposed these on the REST repository endpoint: the `PATCH /repos/{owner}/{repo}` route accepts none of
 * them, and `has_discussions` is the treacherous one. The REST **read** returns it, so routing its write to the PATCH
 * looks symmetric, but the PATCH silently ignores unknown body fields and answers 200, so the write would look applied
 * while the repository never changed. Setting any of these forces a second round trip to learn the repository's node
 * id.
 *
 * **Example** (Find the GraphQL field for discussions)
 *
 * ```ts
 * import { GRAPHQL_ONLY_SETTINGS } from "@beep/github/GitHubRepository"
 *
 * GRAPHQL_ONLY_SETTINGS.has_discussions // => "hasDiscussionsEnabled"
 * ```
 *
 * @category constants
 */
export const GRAPHQL_ONLY_SETTINGS: Readonly<Record<string, string>> = {
  has_sponsorships: "hasSponsorshipsEnabled",
  has_pull_requests: "hasPullRequestsEnabled",
  has_discussions: "hasDiscussionsEnabled"
}

// literal-case: GitHub REST security_and_analysis status values
const SecurityStatus = LiteralKit(["enabled", "disabled"]).pipe(
  $I.annotate("GitHubRepositorySecurityStatus", {
    description: "Whether a security feature is enabled or disabled."
  })
)

class GitHubRepositoryStatusObject extends S.Opaque<GitHubRepositoryStatusObject, { readonly brand: unique symbol }>()(
  S.Struct({
    status: SecurityStatus.pipe(S.annotateKey({ description: "Whether the security feature is enabled or disabled." }))
  }).pipe(
    $I.annotate("GitHubRepositoryStatusObject", {
      description: "The wrapped security-feature status accepted at the repository settings boundary."
    })
  )
) {
  static readonly is = S.is(this)
}

type SettingEntry = readonly [string, unknown]

const statusEntry: {
  (raw: unknown): (key: string) => O.Option<SettingEntry>
  (key: string, raw: unknown): O.Option<SettingEntry>
} = dual(2, (key: string, raw: unknown): O.Option<SettingEntry> => {
  if (SecurityStatus.is(raw)) return O.some([key, { status: raw }])
  return GitHubRepositoryStatusObject.is(raw) ? O.some([key, raw]) : O.none()
})

const reviewersEntry = (raw: unknown): O.Option<SettingEntry> =>
  A.isArray(raw) && A.isReadonlyArrayNonEmpty(raw)
    ? O.some(["secret_scanning_delegated_bypass_options", { reviewers: raw }])
    : O.none()

const securityEntry: {
  (raw: unknown): (key: string) => O.Option<SettingEntry>
  (key: string, raw: unknown): O.Option<SettingEntry>
} = dual(2, (key: string, raw: unknown): O.Option<SettingEntry> => {
  if (HashSet.has(SECURITY_ANALYSIS_STATUS_FIELDS, key)) return statusEntry(key, raw)
  return key === "delegated_bypass_reviewers" ? reviewersEntry(raw) : O.none()
})

/**
 * Translates a user-facing `security_and_analysis` block into the shape `PATCH /repos/{owner}/{repo}` expects.
 *
 * **Details**
 *
 * **Both shapes are accepted.** A bare `"enabled"` / `"disabled"` is wrapped; an already-wrapped `{ status }`, which
 * is what `RepositoryPatch` actually types since it is GitHub's own parameter type, passes through untouched. Accepting
 * only the bare string would silently drop the block for a caller following the types.
 *
 * Reviewer entries must already carry a numeric `reviewer_id` and `reviewer_type`; resolving those from team slugs is
 * the caller's job.
 *
 * An **empty** `delegated_bypass_reviewers` array is treated as "no change" rather than "no reviewers". GitHub rejects
 * `{ reviewers: [] }` outright when delegated bypass is enabled, so forwarding it would turn an omission into a
 * failure.
 *
 * **Example** (Wrap security status and omit empty reviewer changes)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { transformSecurityAndAnalysis } from "@beep/github/GitHubRepository"
 *
 * transformSecurityAndAnalysis({ secret_scanning: "enabled" }) // => O.some({ secret_scanning: { status: "enabled" } })
 * O.isNone(transformSecurityAndAnalysis({ delegated_bypass_reviewers: [] })) // => true
 * ```
 *
 * @category converting
 */
export const transformSecurityAndAnalysis = (value: unknown): O.Option<Record<string, unknown>> => {
  if (!P.isObjectOrArray(value)) return O.none()
  const input: Record<string, unknown> = { ...value }
  return pipe(
    R.toEntries(input),
    A.map(([key, raw]) => securityEntry(key, raw)),
    A.getSomes,
    O.liftPredicate(A.isReadonlyArrayNonEmpty),
    O.map((entries) => R.fromEntries(entries))
  )
}

class GitHubRepositoryUpdateResponse extends S.Opaque<
  GitHubRepositoryUpdateResponse,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    updateRepository: S.Struct({
      repository: S.Struct({ id: S.String })
    })
  }).pipe(
    $I.annotate("GitHubRepositoryUpdateResponse", {
      description: "The node id GitHub answers an updateRepository mutation with."
    })
  )
) {}

const UpdateRepository = GraphQLDocument.make({
  name: "UpdateRepository",
  document: `mutation UpdateRepository($input: UpdateRepositoryInput!) {
	updateRepository(input: $input) {
		repository { id }
	}
}`,
  response: GitHubRepositoryUpdateResponse
})<{ readonly input: Record<string, unknown> }>()

const DEPENDENT_MERGE_KEYS = {
  allow_merge_commit: ["merge_commit_title", "merge_commit_message"],
  allow_squash_merge: ["squash_merge_commit_title", "squash_merge_commit_message"]
} as const

const preparePatch = (patch: Record<string, unknown>): Record<string, unknown> => {
  const out: Record<string, unknown> = { ...patch }

  const securityAndAnalysis = transformSecurityAndAnalysis(out.security_and_analysis)
  if (O.isSome(securityAndAnalysis)) {
    out.security_and_analysis = securityAndAnalysis.value
  } else {
    delete out.security_and_analysis
  }

  for (const [strategy, dependents] of R.toEntries(DEPENDENT_MERGE_KEYS)) {
    if (out[strategy] === false) {
      for (const dependent of dependents) delete out[dependent]
    }
  }

  return out
}

/**
 * The fields actually sent through REST and GraphQL when applying repository settings.
 *
 * **Details**
 *
 * **These are the fields that went out, not the fields you asked for**, and the difference is the point.
 * `applySettings` drops what GitHub would reject (merge keys whose strategy is being disabled, a
 * `security_and_analysis` block that normalises to nothing), so a caller reporting the keys of its input is
 * describing its own intent while the package decides the content. The two agree right up until a field is dropped,
 * which is exactly the case anyone reading a dry run is trying to check.
 *
 * Both lists use the **caller's** key names, not the wire names, because the audience for them is a person reading a
 * plan against the config they wrote.
 *
 * **Example** (Read the keys actually sent)
 *
 * ```ts
 * import { AppliedSettings } from "@beep/github/GitHubRepository"
 *
 * const applied = AppliedSettings.make({ rest: ["has_wiki"], graphql: ["has_discussions"] })
 * applied.graphql // => ["has_discussions"]
 * ```
 *
 * @category models
 */
export class AppliedSettings extends S.Opaque<AppliedSettings, { readonly brand: unique symbol }>()(
  S.Struct({
    rest: S.Array(S.String).pipe(
      S.annotateKey({
        description: "Keys sent on the REST patch after preparation dropped anything GitHub would refuse."
      })
    ),
    graphql: S.Array(S.String).pipe(
      S.annotateKey({ description: "Keys sent through the GraphQL mutation, named as the caller supplied them." })
    )
  }).pipe(
    $I.annotate("AppliedSettings", {
      description: "The fields actually sent through REST and GraphQL when applying repository settings."
    })
  )
) {
  static readonly is = S.is(this)
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace AppliedSettings {
  /**
   * {@link AppliedSettings} as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly rest: ReadonlyArray<string>
    readonly graphql: ReadonlyArray<string>
  }
}

/**
 * Read and update a repository's settings, and look up its default branch, node id and owner type.
 *
 * @category services
 */
export interface GitHubRepositoryShape {
  /**
   * Apply a settings map that may span REST and GraphQL.
   *
   * **Details**
   *
   * `updateSettings` is the thin, faithfully typed PATCH and returns what GitHub then reports. This is the
   * **applicator**: it takes an open map, routes each key to whichever API can actually set it, and returns an
   * {@link AppliedSettings} naming the keys that were sent through each.
   *
   * Three settings, `has_sponsorships`, `has_pull_requests` and `has_discussions` ({@link GRAPHQL_ONLY_SETTINGS}),
   * are only reachable through GraphQL's `updateRepository`, which addresses a repository by **node id**. So a map
   * touching any of them costs an extra read; a map touching none does not, which is the common case.
   *
   * The map is open by design. GitHub's settings surface is large and moving, and a closed type here would date the
   * package, but it also means a typo is forwarded rather than rejected, so a caller that owns a schema should validate
   * before calling.
   *
   * **Gotchas**
   *
   * Disabling a merge strategy drops that strategy's title and message keys from the same patch: GitHub answers 422 to
   * `merge_commit_title` sent with `allow_merge_commit: false`. `updateSettings` prepares its patch the same way, so
   * both paths send the same `security_and_analysis` shape.
   *
   * No REST `PATCH` is sent when preparation leaves the REST body empty, even if the map held REST keys. A key such as
   * `toString` or `constructor` is an ordinary REST key, never a GraphQL field.
   */
  readonly applySettings: (
    settings: Record<string, unknown>
  ) => Effect.Effect<AppliedSettings, GitHubError | GitHubGraphQLError, Repo>
  /** The default branch's name, read from the repository payload's `default_branch`. */
  readonly defaultBranch: Effect.Effect<string, GitHubError, Repo>
  /**
   * The repository's GraphQL node id.
   *
   * **Details**
   *
   * Needed as `repositoryId` by the `createLinkedBranch` and `createPullRequest` mutations.
   */
  readonly nodeId: Effect.Effect<string, GitHubError, Repo>
  /**
   * Whether the repository's owner is a user or an organization.
   *
   * **Details**
   *
   * Gates the settings that only exist on organization-owned repositories: sending one to a personal repository is
   * rejected, so a caller applying a shared settings template filters by this first.
   *
   * The route is account-scoped (`GET /users/{username}`) but the question is a repository question, *may I send
   * org-only fields to this repository?*, so it sources the login from `Repo.owner` rather than taking an argument.
   */
  readonly ownerType: Effect.Effect<OwnerType, GitHubError, Repo>
  /** The full, faithfully typed repository payload. */
  readonly settings: Effect.Effect<RepositorySettings, GitHubError, Repo>
  /** Apply a settings patch and return what GitHub then reports. */
  readonly updateSettings: (patch: RepositoryPatch) => Effect.Effect<RepositorySettings, GitHubError, Repo>
}

const unstubbed = unstubbedFor(UnstubbedTarget.make({ service: "GitHubRepository", access: UnstubbedAccess.Enum.Read }))

/**
 * Read and update a repository's settings, including settings only GraphQL can write, and look up its default branch,
 * node id and owner type.
 *
 * **Details**
 *
 * Provide it with {@link GitHubRepository.layer}, which needs a `GitHubClient`; every member also needs a `Repo`.
 * `settings`, `defaultBranch`, `nodeId` and `ownerType` are `Effect` values, not functions.
 *
 * **Example** (Read the default branch and apply REST and GraphQL settings)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { GitHubRepository } from "@beep/github/GitHubRepository"
 *
 * const program = Effect.gen(function* () {
 *   const repository = yield* GitHubRepository
 *   const branch = yield* repository.defaultBranch
 *   const applied = yield* repository.applySettings({ has_wiki: false, has_discussions: true })
 *   return { branch, applied }
 * })
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category services
 */
export class GitHubRepository extends Context.Service<GitHubRepository, GitHubRepositoryShape>()(
  $I.id("GitHubRepository")
) {
  /**
   * The live service, built over a `GitHubClient`.
   *
   * **Example** (Inspect the live service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { GitHubRepository } from "@beep/github/GitHubRepository"
   *
   * Layer.isLayer(GitHubRepository.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<GitHubRepository, never, GitHubClient> = Layer.effect(
    this,
    GitHubClient.pipe(Effect.map((client) => make(client)))
  )

  /**
   * An in-memory double: stub the members a test exercises, and every other member dies naming itself when it runs.
   *
   * **Example** (Override a test-double member)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { GitHubRepository } from "@beep/github/GitHubRepository"
   *
   * const repository = GitHubRepository.makeTest({ defaultBranch: Effect.succeed("main") })
   * Effect.runSync(repository.defaultBranch) // => "main"
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<GitHubRepositoryShape>): GitHubRepositoryShape => {
    const given: Partial<GitHubRepositoryShape> = P.isUndefined(overrides) ? {} : overrides
    const applySettings: GitHubRepositoryShape["applySettings"] = P.isUndefined(given.applySettings)
      ? () => Effect.die(unstubbed("applySettings"))
      : given.applySettings
    const defaultBranch: GitHubRepositoryShape["defaultBranch"] = P.isUndefined(given.defaultBranch)
      ? Effect.die(unstubbed("defaultBranch"))
      : given.defaultBranch
    const nodeId: GitHubRepositoryShape["nodeId"] = P.isUndefined(given.nodeId)
      ? Effect.die(unstubbed("nodeId"))
      : given.nodeId
    const ownerType: GitHubRepositoryShape["ownerType"] = P.isUndefined(given.ownerType)
      ? Effect.die(unstubbed("ownerType"))
      : given.ownerType
    const settings: GitHubRepositoryShape["settings"] = P.isUndefined(given.settings)
      ? Effect.die(unstubbed("settings"))
      : given.settings
    const updateSettings: GitHubRepositoryShape["updateSettings"] = P.isUndefined(given.updateSettings)
      ? () => Effect.die(unstubbed("updateSettings"))
      : given.updateSettings
    return { applySettings, defaultBranch, nodeId, ownerType, settings, updateSettings }
  }

  /**
   * {@link GitHubRepository.makeTest} behind a `Layer`.
   *
   * **Example** (Provide an in-memory service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { GitHubRepository } from "@beep/github/GitHubRepository"
   *
   * Layer.isLayer(GitHubRepository.layerTest()) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<GitHubRepositoryShape>): Layer.Layer<GitHubRepository> =>
    Layer.sync(GitHubRepository, () => {
      const shape = GitHubRepository.makeTest(overrides)
      const applySettings: GitHubRepositoryShape["applySettings"] = shape.applySettings
      const defaultBranch: GitHubRepositoryShape["defaultBranch"] = shape.defaultBranch
      const nodeId: GitHubRepositoryShape["nodeId"] = shape.nodeId
      const ownerType: GitHubRepositoryShape["ownerType"] = shape.ownerType
      const settings: GitHubRepositoryShape["settings"] = shape.settings
      const updateSettings: GitHubRepositoryShape["updateSettings"] = shape.updateSettings
      return GitHubRepository.of({ applySettings, defaultBranch, nodeId, ownerType, settings, updateSettings })
    })
}

const graphqlFieldOf = (key: string): O.Option<string> =>
  R.has(GRAPHQL_ONLY_SETTINGS, key) ? O.fromUndefinedOr(GRAPHQL_ONLY_SETTINGS[key]) : O.none()

interface RoutedSettings {
  readonly rest: Record<string, unknown>
  readonly graphql: Record<string, unknown>
  readonly graphqlKeys: ReadonlyArray<string>
}

const routeSettings = (input: Record<string, unknown>): RoutedSettings => {
  const rest: Record<string, unknown> = {}
  const graphql: Record<string, unknown> = {}
  const graphqlKeys: Array<string> = []
  for (const [key, value] of R.toEntries(input)) {
    if (P.isUndefined(value)) continue
    const graphqlField = graphqlFieldOf(key)
    if (O.isSome(graphqlField)) {
      graphql[graphqlField.value] = value
      graphqlKeys.push(key)
    } else {
      rest[key] = value
    }
  }
  return { rest, graphql, graphqlKeys }
}

const make = (client: GitHubClientShape): GitHubRepositoryShape => {
  const settings: GitHubRepositoryShape["settings"] = Effect.gen(function* () {
    const { owner, repo } = yield* Repo
    return yield* client.request("GET /repos/{owner}/{repo}", { owner, repo })
  }).pipe(Effect.withSpan("GitHubRepository.settings"))

  const ownerType: GitHubRepositoryShape["ownerType"] = Effect.gen(function* () {
    const { owner } = yield* Repo
    const user = yield* client.request("GET /users/{username}", { username: owner })
    return OwnerType.is.Organization(user.type) ? OwnerType.Enum.Organization : OwnerType.Enum.User
  }).pipe(Effect.withSpan("GitHubRepository.ownerType"))

  const updateSettings: GitHubRepositoryShape["updateSettings"] = Effect.fn("GitHubRepository.updateSettings")(
    function* (patch: RepositoryPatch): Effect.fn.Return<RepositorySettings, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      return yield* client.request("PATCH /repos/{owner}/{repo}", { ...preparePatch({ ...patch }), owner, repo })
    }
  )

  const defaultBranch: GitHubRepositoryShape["defaultBranch"] = settings.pipe(
    Effect.map((repository) => repository.default_branch)
  )

  const nodeId: GitHubRepositoryShape["nodeId"] = settings.pipe(Effect.map((repository) => repository.node_id))

  const applySettings: GitHubRepositoryShape["applySettings"] = Effect.fn("GitHubRepository.applySettings")(function* (
    input: Record<string, unknown>
  ): Effect.fn.Return<AppliedSettings, GitHubError | GitHubGraphQLError, Repo> {
    const { owner, repo } = yield* Repo
    const { rest, graphql, graphqlKeys } = routeSettings(input)
    const prepared = preparePatch(rest)
    const restKeys = R.keys(prepared)

    if (A.isReadonlyArrayNonEmpty(restKeys)) {
      yield* client.request("PATCH /repos/{owner}/{repo}", { ...prepared, owner, repo })
    }

    if (!R.isEmptyRecord(graphql)) {
      const repository = yield* client.request("GET /repos/{owner}/{repo}", { owner, repo })
      yield* client.graphql(UpdateRepository, { input: { repositoryId: repository.node_id, ...graphql } })
    }

    return AppliedSettings.make({ rest: restKeys, graphql: graphqlKeys })
  })

  return { applySettings, defaultBranch, nodeId, ownerType, settings, updateSettings }
}
