/**
 * Canned HTTP for driving the real request path, and complete response payloads for typed fixtures.
 *
 * **Details**
 *
 * octokit accepts a replacement `fetch` as a documented option, so a test can exercise the whole live client
 * (classification, header capture, retry, pagination) against canned HTTP responses. That is strictly more than a
 * hand-written double of the service can prove, because a double cannot get the transport wrong.
 *
 * @packageDocumentation
 */

import { vi } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { GitHubRateLimitResource } from "@beep/github/Resilience"
import type * as Rest from "@beep/github/Rest"
import { UnknownValue } from "@beep/schema/Wire"

const asJson = (body: unknown): string =>
  Result.getOrThrowWith(UnknownValue.FromJson.encodeUnknownResult(body), identity)

/**
 * One scripted reply.
 *
 * @category models
 */
export interface Reply {
  readonly body?: unknown
  readonly headers?: Record<string, string>
  readonly status: number
}

/**
 * What the scripted fetch recorded about one call.
 *
 * @category models
 */
export interface Recorded {
  readonly body: string | undefined
  readonly headers: Record<string, string>
  readonly method: string
  /**
   * The path, percent-decoded. octokit encodes every path parameter, so a ref like `heads/main` goes on the wire as
   * `heads%2Fmain`, which GitHub accepts but which makes a raw-URL assertion read as a bug when it is not.
   */
  readonly path: string
  readonly url: string
}

/**
 * A scripted fetch and what it recorded.
 *
 * @category models
 */
export interface ScriptedFetch {
  /** Every call, in order. */
  readonly calls: ReadonlyArray<Recorded>
  /** How many calls were made, for readability at assertion sites. */
  readonly count: () => number
  readonly fetch: typeof globalThis.fetch
  /** The query parameters of call `index`. */
  readonly queryOf: (index: number) => URLSearchParams
}

const SERVER_ERROR: Reply = { status: 500 }

const toResponse = (input: { readonly reply: Reply; readonly url: string }): Response => {
  const response = new Response(P.isUndefined(input.reply.body) ? null : asJson(input.reply.body), {
    status: input.reply.status,
    headers: { "content-type": "application/json", ...input.reply.headers }
  })
  // A scripted response carries the URL it answers, as a fetched one does.
  Object.defineProperty(response, "url", { value: input.url })
  return response
}

const recordOf = (input: { readonly request: Request; readonly body: unknown }): Recorded => ({
  url: input.request.url,
  path: decodeURIComponent(new URL(input.request.url).pathname),
  method: input.request.method,
  headers: R.fromEntries(input.request.headers.entries()),
  body: P.isString(input.body) ? input.body : undefined
})

const replyAt = (input: { readonly replies: ReadonlyArray<Reply>; readonly index: number }): Reply =>
  A.get(input.replies, Math.min(input.index, A.length(input.replies) - 1)).pipe(
    O.match({ onNone: () => SERVER_ERROR, onSome: (reply): Reply => ({ ...reply }) })
  )

const answerOf = (input: {
  readonly aborted: boolean
  readonly reply: Reply
  readonly url: string
}): typeof globalThis.fetch => {
  const answer = vi.fn<typeof globalThis.fetch>()
  return input.aborted
    ? answer.mockRejectedValueOnce(new DOMException("aborted", "AbortError"))
    : answer.mockResolvedValueOnce(toResponse({ reply: input.reply, url: input.url }))
}

/**
 * A `fetch` that answers with `replies` in order, repeating the last one once the script runs out; a call whose
 * signal is already aborted is refused with an `AbortError`.
 *
 * @category constructors
 */
export const scriptedFetch = (replies: ReadonlyArray<Reply>): ScriptedFetch => {
  const calls: Array<Recorded> = []
  const fetch = vi.fn<typeof globalThis.fetch>()
  fetch.mockImplementation((input, init) => {
    const request = new Request(input, init)
    const reply = replyAt({ replies, index: A.length(calls) })
    calls.push(recordOf({ request, body: init?.body }))
    return answerOf({ aborted: init?.signal?.aborted === true, reply, url: request.url })(input, init)
  })
  return {
    fetch,
    calls,
    count: () => A.length(calls),
    queryOf: (at) =>
      A.get(calls, at).pipe(
        O.match({
          onNone: () => new URLSearchParams(),
          onSome: (call) => new URL(call.url).searchParams
        })
      )
  }
}

class DefectMessage extends S.Opaque<DefectMessage, { readonly brand: unique symbol }>()(
  S.Struct({ message: S.String })
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

/**
 * The message of the defect `effect` dies with. It fails, failing the test, when `effect` does not die or its defect
 * carries no message.
 *
 * @category getters
 */
export const defectMessage = Effect.fnUntraced(function* <A, E>(
  effect: Effect.Effect<A, E>
): Effect.fn.Return<string, Exit.Exit<A, E> | S.SchemaError> {
  const exit = yield* Effect.exit(effect)
  const defect = yield* exit.pipe(Exit.findDefect, Effect.fromResult)
  const decoded = yield* DefectMessage.decodeUnknownEffect(defect)
  return decoded.message
})

/**
 * A `Link` header pointing at the next page of the same route.
 *
 * @category constructors
 */
export const linkNext = (url: string): Record<string, string> => ({ link: `<${url}>; rel="next"` })

/**
 * What {@link rateLimitHeaders} writes.
 *
 * @category models
 */
export interface RateLimitHeaderValues {
  readonly remaining: number
  readonly limit?: number
  readonly resetEpochSeconds?: number
  /** Also a snapshot's `Option`, so a `RateLimitSnapshot` can be passed back to reproduce its headers. */
  readonly used?: number | O.Option<number>
  readonly resource?: string
}

/**
 * GitHub's rate-limit header triple, plus `x-ratelimit-used` and `x-ratelimit-resource` when given.
 *
 * @category constructors
 */
export const rateLimitHeaders = (options: RateLimitHeaderValues): Record<string, string> => {
  const used = O.isOption(options.used) ? options.used : O.fromUndefinedOr(options.used)
  const resource = O.fromUndefinedOr(options.resource).pipe(
    O.filter((name) => !GitHubRateLimitResource.is.unknown(name))
  )
  return {
    "x-ratelimit-remaining": `${options.remaining}`,
    "x-ratelimit-limit": `${P.isUndefined(options.limit) ? 5000 : options.limit}`,
    "x-ratelimit-reset": `${P.isUndefined(options.resetEpochSeconds) ? 1_700_000_000 : options.resetEpochSeconds}`,
    ...O.match(used, { onNone: () => ({}), onSome: (count) => ({ "x-ratelimit-used": `${count}` }) }),
    ...O.match(resource, { onNone: () => ({}), onSome: (name) => ({ "x-ratelimit-resource": name }) })
  }
}

const simpleUserFixture = () => ({
  login: "",
  id: 0,
  node_id: "",
  avatar_url: "",
  gravatar_id: null,
  url: "",
  html_url: "",
  followers_url: "",
  following_url: "",
  gists_url: "",
  starred_url: "",
  subscriptions_url: "",
  organizations_url: "",
  repos_url: "",
  events_url: "",
  received_events_url: "",
  type: "",
  site_admin: false
})

const repositoryCoreFixture = () => ({
  owner: simpleUserFixture(),
  private: false,
  html_url: "",
  description: null,
  fork: false,
  url: "",
  archive_url: "",
  assignees_url: "",
  blobs_url: "",
  branches_url: "",
  collaborators_url: "",
  comments_url: "",
  commits_url: "",
  compare_url: "",
  contents_url: "",
  contributors_url: "",
  deployments_url: "",
  downloads_url: "",
  events_url: "",
  forks_url: "",
  git_commits_url: "",
  git_refs_url: "",
  git_tags_url: "",
  git_url: "",
  issue_comment_url: "",
  issue_events_url: "",
  issues_url: "",
  keys_url: "",
  labels_url: "",
  languages_url: "",
  merges_url: "",
  milestones_url: "",
  notifications_url: "",
  pulls_url: "",
  releases_url: "",
  ssh_url: "",
  stargazers_url: "",
  statuses_url: "",
  subscribers_url: "",
  subscription_url: "",
  tags_url: "",
  teams_url: "",
  trees_url: "",
  clone_url: "",
  mirror_url: null,
  hooks_url: "",
  svn_url: "",
  homepage: null,
  language: null,
  forks_count: 0,
  stargazers_count: 0,
  watchers_count: 0,
  size: 0,
  default_branch: "",
  open_issues_count: 0,
  has_issues: false,
  has_projects: false,
  has_wiki: false,
  has_pages: false
})

/**
 * A complete GET /repos/{owner}/{repo} response with caller-selected test fields.
 *
 * @category constructors
 */
export const repositoryFixture = (
  overrides?: Partial<Rest.Data<"GET /repos/{owner}/{repo}">>
): Rest.Data<"GET /repos/{owner}/{repo}"> => ({
  id: 0,
  node_id: "",
  name: "",
  full_name: "",
  ...repositoryCoreFixture(),
  has_discussions: false,
  archived: false,
  disabled: false,
  pushed_at: "",
  created_at: "",
  updated_at: "",
  subscribers_count: 0,
  network_count: 0,
  license: null,
  forks: 0,
  open_issues: 0,
  watchers: 0,
  ...overrides
})

/**
 * A complete GET /users/{username} response with caller-selected test fields.
 *
 * @category constructors
 */
export const userFixture = (
  overrides?: Partial<Rest.Data<"GET /users/{username}">>
): Rest.Data<"GET /users/{username}"> => ({
  ...simpleUserFixture(),
  name: null,
  company: null,
  blog: null,
  location: null,
  email: null,
  hireable: null,
  bio: null,
  public_repos: 0,
  public_gists: 0,
  followers: 0,
  following: 0,
  created_at: "",
  updated_at: "",
  private_gists: 0,
  total_private_repos: 0,
  owned_private_repos: 0,
  disk_usage: 0,
  collaborators: 0,
  two_factor_authentication: false,
  ...overrides
})

/**
 * A complete GET /orgs/{org}/teams/{team_slug} response with caller-selected test fields.
 *
 * @category constructors
 */
export const teamFixture = (
  overrides?: Partial<Rest.Data<"GET /orgs/{org}/teams/{team_slug}">>
): Rest.Data<"GET /orgs/{org}/teams/{team_slug}"> => ({
  id: 0,
  node_id: "",
  url: "",
  html_url: "",
  name: "",
  slug: "",
  description: null,
  permission: "",
  members_url: "",
  repositories_url: "",
  members_count: 0,
  repos_count: 0,
  created_at: "",
  updated_at: "",
  organization: {
    login: "",
    id: 0,
    node_id: "",
    url: "",
    repos_url: "",
    events_url: "",
    hooks_url: "",
    issues_url: "",
    members_url: "",
    public_members_url: "",
    avatar_url: "",
    description: null,
    has_organization_projects: false,
    has_repository_projects: false,
    public_repos: 0,
    public_gists: 0,
    followers: 0,
    following: 0,
    html_url: "",
    created_at: "",
    type: "",
    updated_at: "",
    archived_at: null
  },
  // literal-case: GitHub's team type value
  type: "enterprise",
  ...overrides
})

/**
 * A complete POST /repos/{owner}/{repo}/rulesets response with caller-selected test fields.
 *
 * @category constructors
 */
export const rulesetFixture = (
  overrides?: Partial<Rest.Data<"POST /repos/{owner}/{repo}/rulesets">>
): Rest.Data<"POST /repos/{owner}/{repo}/rulesets"> => ({
  id: 0,
  name: "",
  source: "",
  enforcement: "disabled",
  ...overrides
})

/**
 * A complete GET /repos/{owner}/{repo}/environments item with caller-selected test fields.
 *
 * @category constructors
 */
export const environmentFixture = (
  overrides?: Partial<Rest.Item<"GET /repos/{owner}/{repo}/environments">>
): Rest.Item<"GET /repos/{owner}/{repo}/environments"> => ({
  id: 0,
  node_id: "",
  name: "",
  url: "",
  html_url: "",
  created_at: "",
  updated_at: "",
  ...overrides
})

const deprecatedButRequiredWireFields: { readonly has_downloads: boolean } = { has_downloads: false }

const pullRepositoryFixture = (): Rest.Item<"GET /repos/{owner}/{repo}/pulls">["base"]["repo"] => ({
  ...deprecatedButRequiredWireFields,
  id: 0,
  node_id: "",
  name: "",
  full_name: "",
  license: null,
  forks: 0,
  ...repositoryCoreFixture(),
  archived: false,
  disabled: false,
  pushed_at: null,
  created_at: null,
  updated_at: null,
  open_issues: 0,
  watchers: 0
})

/**
 * A complete GET /repos/{owner}/{repo}/pulls item with caller-selected test fields.
 *
 * @category constructors
 */
export const pullFixture = (
  overrides?: Partial<Rest.Item<"GET /repos/{owner}/{repo}/pulls">>
): Rest.Item<"GET /repos/{owner}/{repo}/pulls"> => ({
  url: "",
  id: 0,
  node_id: "",
  html_url: "",
  diff_url: "",
  patch_url: "",
  issue_url: "",
  commits_url: "",
  review_comments_url: "",
  review_comment_url: "",
  comments_url: "",
  statuses_url: "",
  number: 0,
  state: "",
  locked: false,
  title: "",
  user: null,
  body: null,
  labels: [],
  milestone: null,
  created_at: "",
  updated_at: "",
  closed_at: null,
  merged_at: null,
  merge_commit_sha: null,
  assignee: null,
  head: {
    label: "",
    ref: "",
    repo: pullRepositoryFixture(),
    sha: "",
    user: null
  },
  base: {
    label: "",
    ref: "",
    repo: pullRepositoryFixture(),
    sha: "",
    user: null
  },
  _links: {
    comments: { href: "" },
    commits: { href: "" },
    statuses: { href: "" },
    html: { href: "" },
    issue: { href: "" },
    review_comments: { href: "" },
    review_comment: { href: "" },
    self: { href: "" }
  },
  author_association: "COLLABORATOR",
  auto_merge: null,
  ...overrides
})

/**
 * A complete GET /repos/{owner}/{repo}/actions/variables item with caller-selected test fields.
 *
 * @category constructors
 */
export const variableFixture = (
  overrides?: Partial<Rest.Item<"GET /repos/{owner}/{repo}/actions/variables">>
): Rest.Item<"GET /repos/{owner}/{repo}/actions/variables"> => ({
  name: "",
  value: "",
  created_at: "",
  updated_at: "",
  ...overrides
})

/**
 * A complete GET /repos/{owner}/{repo}/actions/secrets item with caller-selected test fields.
 *
 * @category constructors
 */
export const secretFixture = (
  overrides?: Partial<Rest.Item<"GET /repos/{owner}/{repo}/actions/secrets">>
): Rest.Item<"GET /repos/{owner}/{repo}/actions/secrets"> => ({
  name: "",
  created_at: "",
  updated_at: "",
  ...overrides
})

/**
 * A complete GET /repos/{owner}/{repo}/rulesets item with caller-selected test fields.
 *
 * @category constructors
 */
export const listedRulesetFixture = (
  overrides?: Partial<Rest.Item<"GET /repos/{owner}/{repo}/rulesets">>
): Rest.Item<"GET /repos/{owner}/{repo}/rulesets"> => ({
  id: 0,
  name: "",
  source: "",
  enforcement: "disabled",
  ...overrides
})
