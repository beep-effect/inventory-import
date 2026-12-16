import { assert, describe, it } from "@effect/vitest"
import { assertFalse, assertNone, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Tracer from "effect/Tracer"

import type { GitHubFixtures, RecordedCall } from "@beep/github/GitHubClient"
import { GitHubClient } from "@beep/github/GitHubClient"
import type { GitHubError } from "@beep/github/GitHubError"
import type { RepositoryPatch } from "@beep/github/GitHubRepository"
import {
  AppliedSettings,
  GitHubRepository,
  repositoryPatch,
  transformSecurityAndAnalysis
} from "@beep/github/GitHubRepository"
import { Repo } from "@beep/github/Repo"
import { providedBy } from "@beep/layer-tests/ProvidedBy"
import { deliberatelyInvalid } from "@beep/schema-tests/DeliberatelyInvalid"

import { repositoryFixture, userFixture } from "./support/fixtures.ts"
import { REPO } from "./support/harness.ts"
import { appendTo, requestedAt, resourceCase } from "./support/services.ts"

/** The recorded responses a run answers from: single requests and GraphQL documents. */
type RunFixtures = Pick<GitHubFixtures.Encoded, "graphql" | "request">

interface Ran<A> {
  readonly value: A
  readonly requested: ReadonlyArray<RecordedCall>
  readonly routes: ReadonlyArray<string>
}

type RepositoryProgram<A, E> = Effect.Effect<A, E, GitHubRepository | GitHubClient | Repo>

const run: {
  (fixtures: RunFixtures): <A, E>(self: RepositoryProgram<A, E>) => Effect.Effect<Ran<A>, E>
  <A, E>(self: RepositoryProgram<A, E>, fixtures: RunFixtures): Effect.Effect<Ran<A>, E>
} = dual(
  2,
  Effect.fnUntraced(function* <A, E>(
    self: RepositoryProgram<A, E>,
    fixtures: RunFixtures
  ): Effect.fn.Return<Ran<A>, E> {
    const requested: Array<RecordedCall> = []
    const layer = GitHubRepository.layer.pipe(
      Layer.provideMerge(
        Layer.mergeAll(GitHubClient.layerFixture({ ...fixtures, record: appendTo(requested) }), Repo.layer(REPO))
      )
    )
    const value = yield* self.pipe(providedBy(layer))
    const rest = A.filter(requested, (call) => call.kind !== "graphql")
    return { value, requested, routes: A.map(rest, (call) => call.route) }
  })
)

const REPOSITORY = { node_id: "R_node123", default_branch: "main" }
const UPDATE_REPOSITORY = { UpdateRepository: { updateRepository: { repository: { id: "R_node123" } } } }
const repositoryRead = { "GET /repos/{owner}/{repo}": Result.succeed(repositoryFixture(REPOSITORY)) }
const repositoryPatched = { "PATCH /repos/{owner}/{repo}": Result.succeed(repositoryFixture(REPOSITORY)) }

const updating = (patch: RepositoryPatch) => GitHubRepository.use((repository) => repository.updateSettings(patch))
const applying = (settings: Record<string, unknown>) =>
  GitHubRepository.use((repository) => repository.applySettings(settings))

describe("GitHubRepository reads", () => {
  it.effect(
    "opens one span per resource read, including derived settings reads",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const baseTracer = yield* Effect.tracer
      const spans: Array<Tracer.Span> = []
      const tracer = Tracer.make({
        span: (options) => {
          const span = baseTracer.span(options)
          spans.push(span)
          return span
        },
        context: baseTracer.context
      })
      const reads = GitHubRepository.use(
        Effect.fnUntraced(function* (repository): Effect.fn.Return<void, GitHubError, Repo> {
          yield* repository.settings
          yield* repository.defaultBranch
          yield* repository.nodeId
          yield* repository.ownerType
        })
      )
      yield* run(reads, {
        request: {
          "GET /repos/{owner}/{repo}": Result.succeed(repositoryFixture(REPOSITORY)),
          "GET /users/{username}": Result.succeed(userFixture({ type: "Organization" }))
        }
      }).pipe(Effect.withSpan("caller"), Effect.withTracer(tracer))
      assert.lengthOf(
        A.filter(spans, (span) => span.name === "GitHubRepository.settings"),
        3
      )
      assert.lengthOf(
        A.filter(spans, (span) => span.name === "GitHubRepository.ownerType"),
        1
      )
      assertTrue(A.some(spans, (span) => span.name === "caller"))
    })
  )

  it.effect(
    "settings, defaultBranch and nodeId all come off one GET",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const branch = yield* run(
        GitHubRepository.use((repository) => repository.defaultBranch),
        { request: repositoryRead }
      )
      assert.strictEqual(branch.value, "main")
      assert.deepStrictEqual(requestedAt(branch.requested, 0).params, { owner: "acme", repo: "widget" })
      const node = yield* run(
        GitHubRepository.use((repository) => repository.nodeId),
        { request: repositoryRead }
      )
      assert.strictEqual(node.value, "R_node123")
    })
  )

  it.effect(
    "ownerType reads the OWNER, not the repository",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const org = yield* run(
        GitHubRepository.use((repository) => repository.ownerType),
        { request: { "GET /users/{username}": Result.succeed(userFixture({ type: "Organization" })) } }
      )
      assert.strictEqual(org.value, "Organization")
      assert.strictEqual(
        requestedAt(org.requested, 0).route,
        "GET /users/{username}",
        "a wrong-but-valid route literal typechecks, so each method asserts its route and params"
      )
      assert.deepStrictEqual(requestedAt(org.requested, 0).params, { username: "acme" })
      const bot = yield* run(
        GitHubRepository.use((repository) => repository.ownerType),
        { request: { "GET /users/{username}": Result.succeed(userFixture({ type: "Bot" })) } }
      )
      assert.strictEqual(bot.value, "User", "anything that is not an organization is a User, including a Bot")
    })
  )
})

describe("GitHubRepository.updateSettings", () => {
  it.effect(
    "PATCHes the patch it was given",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const { requested } = yield* run(updating({ has_issues: true }), { request: repositoryPatched })
      assert.strictEqual(requestedAt(requested, 0).route, "PATCH /repos/{owner}/{repo}")
      assert.deepStrictEqual(requestedAt(requested, 0).params, { owner: "acme", repo: "widget", has_issues: true })
    })
  )

  it.effect(
    "passes an already-wrapped security_and_analysis through instead of dropping it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const { requested } = yield* run(
        updating({ security_and_analysis: { advanced_security: { status: "enabled" } } }),
        { request: repositoryPatched }
      )
      assert.deepStrictEqual(
        requestedAt(requested, 0).params.security_and_analysis,
        { advanced_security: { status: "enabled" } },
        "RepositoryPatch declares the wrapped status form, so a type-following caller sends it"
      )
    })
  )

  it("accepts both shapes and drops neither", () => {
    assert.deepStrictEqual(
      transformSecurityAndAnalysis({ advanced_security: "enabled" }),
      O.some({ advanced_security: { status: "enabled" } })
    )
    assert.deepStrictEqual(
      transformSecurityAndAnalysis({ advanced_security: { status: "enabled" } }),
      O.some({ advanced_security: { status: "enabled" } })
    )
    assertNone(transformSecurityAndAnalysis({ advanced_security: 42 }))
  })

  it.effect(
    "folds security_and_analysis into the body it sends",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const { requested } = yield* run(
        updating(
          deliberatelyInvalid<RepositoryPatch>({
            security_and_analysis: {
              secret_scanning: "enabled",
              delegated_bypass_reviewers: [{ reviewer_id: 7 }]
            }
          })
        ),
        { request: repositoryPatched }
      )
      assert.deepStrictEqual(
        requestedAt(requested, 0).params.security_and_analysis,
        {
          secret_scanning: { status: "enabled" },
          secret_scanning_delegated_bypass_options: { reviewers: [{ reviewer_id: 7 }] }
        },
        "the user-facing shape is not the API shape"
      )
    })
  )

  it.effect(
    "drops merge-commit config when its strategy is being disabled",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const { requested } = yield* run(
        updating({
          allow_merge_commit: false,
          merge_commit_title: "PR_TITLE",
          allow_squash_merge: false,
          squash_merge_commit_message: "BLANK"
        }),
        { request: repositoryPatched }
      )
      assert.deepStrictEqual(
        requestedAt(requested, 0).params,
        { owner: "acme", repo: "widget", allow_merge_commit: false, allow_squash_merge: false },
        "GitHub answers 422 for title or message config on a strategy turned off in the same request"
      )
    })
  )

  it.effect(
    "keeps merge-commit config when the strategy stays ON",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const { requested } = yield* run(updating({ allow_merge_commit: true, merge_commit_title: "PR_TITLE" }), {
        request: repositoryPatched
      })
      assert.strictEqual(
        requestedAt(requested, 0).params.merge_commit_title,
        "PR_TITLE",
        "dropping unconditionally would stop anyone configuring merge titles"
      )
    })
  )
})

describe("GitHubRepository.applySettings", () => {
  it.effect(
    "PATCHes REST-only fields and never touches GraphQL",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const { requested, routes } = yield* run(applying({ has_issues: true, has_wiki: false }), {
        request: repositoryPatched
      })
      assert.deepStrictEqual(requestedAt(requested, 0).params, {
        owner: "acme",
        repo: "widget",
        has_issues: true,
        has_wiki: false
      })
      assert.lengthOf(
        A.filter(requested, (call) => call.kind === "graphql"),
        0
      )
      assert.notInclude(routes, "GET /repos/{owner}/{repo}", "no node-id read when nothing needs GraphQL")
    })
  )

  it.effect(
    "routes the three GraphQL-only settings to the mutation, via a node-id read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const { requested, routes } = yield* run(
        applying({ has_sponsorships: true, has_pull_requests: false, has_discussions: true }),
        { request: repositoryRead, graphql: UPDATE_REPOSITORY }
      )
      assert.deepStrictEqual(
        routes,
        ["GET /repos/{owner}/{repo}"],
        "no PATCH: the REST patch silently ignores has_discussions and answers 200"
      )
      const mutations = A.filter(requested, (call) => call.kind === "graphql")
      assert.deepStrictEqual(
        A.map(mutations, ({ kind, route, params }) => ({ kind, route, params })),
        [
          {
            kind: "graphql",
            route: "UpdateRepository",
            params: {
              input: {
                repositoryId: "R_node123",
                hasSponsorshipsEnabled: true,
                hasPullRequestsEnabled: false,
                hasDiscussionsEnabled: true
              }
            }
          }
        ],
        "hasDiscussionsEnabled is verified against UpdateRepositoryInput by introspection"
      )
    })
  )

  it.effect(
    "splits a map across REST and GraphQL",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const { requested } = yield* run(applying({ has_issues: true, has_sponsorships: true }), {
        request: { ...repositoryRead, ...repositoryPatched },
        graphql: UPDATE_REPOSITORY
      })
      const patch = O.getOrThrow(A.findFirst(requested, (call) => call.route === "PATCH /repos/{owner}/{repo}"))
      assert.deepStrictEqual(patch.params, { owner: "acme", repo: "widget", has_issues: true })
      const mutation = O.getOrThrow(A.findFirst(requested, (call) => call.kind === "graphql"))
      assert.deepStrictEqual(mutation.params, { input: { repositoryId: "R_node123", hasSponsorshipsEnabled: true } })
    })
  )

  it.effect(
    "shares the patch preparation with updateSettings",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const { requested } = yield* run(applying({ security_and_analysis: { secret_scanning: "enabled" } }), {
        request: repositoryPatched
      })
      assert.deepStrictEqual(
        requestedAt(requested, 0).params.security_and_analysis,
        { secret_scanning: { status: "enabled" } },
        "both write paths give a caller the same shape"
      )
    })
  )

  it.effect(
    "sends nothing at all for an empty map",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const { requested } = yield* run(applying({}), {})
      assert.deepStrictEqual(requested, [])
    })
  )
})

describe("transformSecurityAndAnalysis", () => {
  it("accepts wrapped enabled and disabled statuses while retaining excess properties and identity", () => {
    for (const status of ["enabled", "disabled"]) {
      const wrapped = { status, extra: "retained" }
      const transformed = transformSecurityAndAnalysis({ secret_scanning: wrapped })
      assert.strictEqual(O.getOrThrow(transformed).secret_scanning, wrapped)
      assert.deepStrictEqual(transformed, O.some({ secret_scanning: { status, extra: "retained" } }))
    }
  })

  it("rejects missing and invalid wrapped statuses and array-shaped status values", () => {
    for (const wrapped of [{}, { status: "on" }, { status: 42 }, { status: null }, null, undefined]) {
      assertNone(transformSecurityAndAnalysis({ secret_scanning: wrapped }))
    }
    assertNone(transformSecurityAndAnalysis({ secret_scanning: Object.assign([], { status: "enabled" }) }))
  })

  it("wraps status fields and returns none when nothing survives", () => {
    assert.deepStrictEqual(
      transformSecurityAndAnalysis({ secret_scanning: "enabled" }),
      O.some({ secret_scanning: { status: "enabled" } })
    )
    assertNone(transformSecurityAndAnalysis({}))
    assertNone(transformSecurityAndAnalysis(null))
    assertNone(transformSecurityAndAnalysis("nonsense"))
    assertNone(transformSecurityAndAnalysis({ made_up: "enabled" }))
    assertNone(transformSecurityAndAnalysis({ secret_scanning: "on" }))
  })

  it("treats an EMPTY reviewer list as no change rather than no reviewers", () => {
    assertNone(transformSecurityAndAnalysis({ delegated_bypass_reviewers: [] }))
  })
})

describe("GitHubRepository.applySettings reporting", () => {
  for (const key of ["has_issues", "has_discussions"]) {
    resourceCase({
      name: `omits undefined ${key} from writes and reports`,
      layer: GitHubRepository.layer,
      replies: [],
      use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, unknown, GitHubRepository | Repo> {
        const repository = yield* GitHubRepository
        const report = yield* repository.applySettings(R.singleton(key, undefined))
        assert.deepStrictEqual(report, AppliedSettings.make({ rest: [], graphql: [] }))
        assert.strictEqual(script.count(), 0)
      })
    })
  }

  it.effect(
    "returns a plain object compatible with the owning AppliedSettings schema",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const { value } = yield* run(applying({ has_issues: true, has_sponsorships: true }), {
        request: { ...repositoryRead, ...repositoryPatched },
        graphql: UPDATE_REPOSITORY
      })
      const report: AppliedSettings = value
      assertTrue(AppliedSettings.is(report))
      assert.deepStrictEqual(report, AppliedSettings.make({ rest: ["has_issues"], graphql: ["has_sponsorships"] }))
      const decoded = yield* AppliedSettings.decodeEffect(report)
      assert.deepStrictEqual(decoded, report)
      assertFalse(AppliedSettings.is({ rest: [] }))
      assertFalse(AppliedSettings.is({ rest: [42], graphql: [] }))
    })
  )

  it.effect(
    "reports the fields it SENT, not the fields it was given",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const { value, requested } = yield* run(
        applying({ allow_merge_commit: false, merge_commit_title: "PR_TITLE", has_issues: true }),
        { request: repositoryPatched }
      )
      assert.deepStrictEqual(A.sort(value.rest, Order.String), ["allow_merge_commit", "has_issues"])
      assert.notInclude(
        value.rest,
        "merge_commit_title",
        "merge_commit_title is dropped because its strategy is being disabled"
      )
      assert.deepStrictEqual(value.graphql, [])
      assert.notProperty(requestedAt(requested, 0).params, "merge_commit_title", "the report agrees with the wire")
    })
  )

  it.effect(
    "sends nothing when preparation drops every field it was given",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const { value, requested } = yield* run(applying({ security_and_analysis: 42 }), { request: repositoryPatched })
      assert.deepStrictEqual(
        value.rest,
        [],
        "security_and_analysis: 42 normalises to nothing, so the gate sees no field"
      )
      assert.lengthOf(requested, 0, "no request should have been made at all")
    })
  )

  it.effect(
    "names GraphQL-only fields in the caller's vocabulary",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const { value } = yield* run(applying({ has_sponsorships: true }), {
        request: repositoryRead,
        graphql: UPDATE_REPOSITORY
      })
      assert.deepStrictEqual(
        value.graphql,
        ["has_sponsorships"],
        "the report names config keys, not GraphQL input fields"
      )
      assert.deepStrictEqual(value.rest, [])
    })
  )
})

describe("repositoryPatch", () => {
  it("drops explicitly-undefined fields rather than sending them", () => {
    const patch = repositoryPatch({ has_issues: true, has_wiki: undefined, description: "x" })
    assert.deepStrictEqual(
      patch,
      { has_issues: true, description: "x" },
      "an explicit undefined would overwrite a setting"
    )
    assertFalse(R.has<string, unknown>(patch, "has_wiki"), "an unset field must not reach the wire at all")
  })

  it("keeps a field whose value is legitimately false or empty", () => {
    const patch = repositoryPatch({ has_issues: false, description: "" })
    assert.deepStrictEqual(
      patch,
      { has_issues: false, description: "" },
      "the filter is on undefined, not on falsiness"
    )
  })

  it("answers an empty patch when nothing was configured", () => {
    assert.deepStrictEqual(repositoryPatch({ has_issues: undefined, has_wiki: undefined }), {})
  })

  it("accepts a draft built from a settings source, which is the shape that would not assign", () => {
    const configured: { readonly has_issues?: boolean | undefined; readonly has_projects?: boolean | undefined } = {
      has_issues: true
    }
    const patch = repositoryPatch({ has_issues: configured.has_issues, has_projects: configured.has_projects })
    assert.deepStrictEqual(
      patch,
      { has_issues: true },
      "a boolean | undefined value compiles under exactOptionalPropertyTypes"
    )
  })
})
