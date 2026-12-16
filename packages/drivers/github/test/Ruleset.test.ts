import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { GitHubFixtures, RecordedCall } from "@beep/github/GitHubClient"
import { GitHubError } from "@beep/github/GitHubError"
import type { Repo } from "@beep/github/Repo"
import type * as Rest from "@beep/github/Rest"
import { Ruleset, RulesetInfo, RulesetPayload } from "@beep/github/Ruleset"

import { listedRulesetFixture, rulesetFixture, teamFixture } from "./support/fixtures.ts"
import type { Fixtures } from "./support/services.ts"
import { fixtureCase, requestedAt, resourceCase } from "./support/services.ts"

const PAYLOAD = { name: "main", target: "branch", enforcement: "active" }
const LIST_ROUTE = "GET /repos/{owner}/{repo}/rulesets"

/** One Ruleset test over recorded fixtures. */
interface RulesetFixtureCase<E> {
  readonly name: string
  readonly fixtures: Fixtures
  readonly use: (requested: ReadonlyArray<RecordedCall>) => Effect.Effect<void, E, Ruleset | Repo>
}

const rulesetCase = <E>(test: RulesetFixtureCase<E>): void =>
  fixtureCase({ name: test.name, layer: Ruleset.layer, fixtures: test.fixtures, use: test.use })

/** The fields a listed ruleset of a fixture sets. */
type ListedRuleset = Partial<Rest.Item<typeof LIST_ROUTE>>

const listing = (rulesets: ReadonlyArray<ListedRuleset>): NonNullable<GitHubFixtures.Encoded["paginate"]> =>
  R.singleton(LIST_ROUTE, Result.succeed(A.map(rulesets, listedRulesetFixture)))

const routesOf = (requested: ReadonlyArray<RecordedCall>): ReadonlyArray<string> =>
  A.map(requested, (call) => call.route)

const upsertMain = Effect.flatMap(Ruleset, (rulesets) => rulesets.upsert(PAYLOAD))

describe("Ruleset.upsert", () => {
  rulesetCase({
    name: "PUTs against a ruleset the repository owns",
    fixtures: {
      requestDecoded: { "PUT /repos/{owner}/{repo}/rulesets/{ruleset_id}": rulesetFixture() },
      paginate: listing([{ id: 99, name: "main", source_type: "Repository" }])
    },
    use: Effect.fnUntraced(function* (
      requested: ReadonlyArray<RecordedCall>
    ): Effect.fn.Return<void, GitHubError, Ruleset | Repo> {
      yield* upsertMain
      assert.deepStrictEqual(routesOf(requested), [LIST_ROUTE, "PUT /repos/{owner}/{repo}/rulesets/{ruleset_id}"])
      assert.strictEqual(requestedAt(requested, 1).params["ruleset_id"], 99)
    })
  })

  rulesetCase({
    name: "POSTs a new ruleset rather than writing to the ORGANIZATION'S ruleset of the same name",
    fixtures: {
      requestDecoded: { "POST /repos/{owner}/{repo}/rulesets": rulesetFixture() },
      paginate: listing([{ id: 7, name: "main", source_type: "Organization" }])
    },
    use: Effect.fnUntraced(function* (
      requested: ReadonlyArray<RecordedCall>
    ): Effect.fn.Return<void, GitHubError, Ruleset | Repo> {
      yield* upsertMain
      assert.deepStrictEqual(routesOf(requested), [LIST_ROUTE, "POST /repos/{owner}/{repo}/rulesets"])
      assert.isFalse(
        A.some(requested, (call) => Str.includes("{ruleset_id}")(call.route)),
        "a name-only match would PUT the organization ruleset that governs every repository"
      )
      assert.isFalse(A.some(requested, (call) => call.params["ruleset_id"] === 7))
    })
  })

  rulesetCase({
    name: "prefers the repository's own ruleset when both exist under one name",
    fixtures: {
      requestDecoded: { "PUT /repos/{owner}/{repo}/rulesets/{ruleset_id}": rulesetFixture() },
      paginate: listing([
        { id: 7, name: "main", source_type: "Organization" },
        { id: 99, name: "main", source_type: "Repository" }
      ])
    },
    use: Effect.fnUntraced(function* (
      requested: ReadonlyArray<RecordedCall>
    ): Effect.fn.Return<void, GitHubError, Ruleset | Repo> {
      yield* upsertMain
      assert.strictEqual(
        requestedAt(requested, 1).params["ruleset_id"],
        99,
        "the organization ruleset is listed first and is skipped"
      )
    })
  })

  rulesetCase({
    name: "omits conditions, rules and bypass_actors when the payload has none",
    fixtures: {
      requestDecoded: { "POST /repos/{owner}/{repo}/rulesets": rulesetFixture() },
      paginate: listing([])
    },
    use: Effect.fnUntraced(function* (
      requested: ReadonlyArray<RecordedCall>
    ): Effect.fn.Return<void, GitHubError, Ruleset | Repo> {
      yield* upsertMain
      assert.deepStrictEqual(requestedAt(requested, 1).params, {
        owner: "acme",
        repo: "widget",
        name: "main",
        target: "branch",
        enforcement: "active"
      })
    })
  })
})

describe("Ruleset.list and remove", () => {
  rulesetCase({
    name: "list carries source_type, so a caller can tell inherited from own",
    fixtures: {
      paginate: listing([
        { id: 1, name: "own", source_type: "Repository" },
        { id: 2, name: "inherited", source_type: "Organization" }
      ])
    },
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, Ruleset | Repo> {
      const rulesets = yield* Ruleset
      const listed = yield* rulesets.list
      assert.isTrue(A.every(listed, RulesetInfo.is))
      assert.deepStrictEqual(listed, [
        RulesetInfo.make({ id: 1, name: "own", source_type: "Repository" }),
        RulesetInfo.make({ id: 2, name: "inherited", source_type: "Organization" })
      ])
    })
  })

  rulesetCase({
    name: "remove deletes by id",
    fixtures: { request: { "DELETE /repos/{owner}/{repo}/rulesets/{ruleset_id}": Result.succeed("") } },
    use: Effect.fnUntraced(function* (
      requested: ReadonlyArray<RecordedCall>
    ): Effect.fn.Return<void, GitHubError, Ruleset | Repo> {
      const rulesets = yield* Ruleset
      const removed = yield* rulesets.remove(99)
      assert.strictEqual(removed, undefined)
      assert.deepStrictEqual(requestedAt(requested, 0).params, { owner: "acme", repo: "widget", ruleset_id: 99 })
    })
  })
})

const roles = (names: ReadonlyArray<string>) =>
  Result.succeed({
    roles: A.map(names, (name, index) => ({
      id: index + 5,
      name,
      permissions: [],
      organization: null,
      created_at: "",
      updated_at: ""
    }))
  })

describe("Ruleset bypass-actor lookups", () => {
  rulesetCase({
    name: "teamId sources the org from Repo.owner",
    fixtures: { request: { "GET /orgs/{org}/teams/{team_slug}": Result.succeed(teamFixture({ id: 4242 })) } },
    use: Effect.fnUntraced(function* (
      requested: ReadonlyArray<RecordedCall>
    ): Effect.fn.Return<void, GitHubError, Ruleset | Repo> {
      const rulesets = yield* Ruleset
      const team = yield* rulesets.teamId("platform")
      assert.strictEqual(team, 4242)
      assert.deepStrictEqual(requestedAt(requested, 0).params, { org: "acme", team_slug: "platform" })
    })
  })

  rulesetCase({
    name: "roleId finds a role by name",
    fixtures: { request: { "GET /orgs/{org}/organization-roles": roles(["security_manager"]) } },
    use: Effect.fnUntraced(function* (
      requested: ReadonlyArray<RecordedCall>
    ): Effect.fn.Return<void, GitHubError, Ruleset | Repo> {
      const rulesets = yield* Ruleset
      const role = yield* rulesets.roleId("security_manager")
      assert.strictEqual(role, 5)
      assert.deepStrictEqual(requestedAt(requested, 0).params, { org: "acme" })
    })
  })

  rulesetCase({
    name: "roleId fails listing what WAS available, since role ids are per-org",
    fixtures: { request: { "GET /orgs/{org}/organization-roles": roles(["other"]) } },
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, number, Ruleset | Repo> {
      const rulesets = yield* Ruleset
      const error = yield* Effect.flip(rulesets.roleId("missing"))
      assert.strictEqual(error.kind, "NotFound")
      assert.include(error.reason, "available: other")
      assert.include(error.reason, "missing")
    })
  })

  rulesetCase({
    name: "roleId says 'none' rather than an empty parenthesis when there are no roles",
    fixtures: { request: { "GET /orgs/{org}/organization-roles": Result.succeed({}) } },
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, number, Ruleset | Repo> {
      const rulesets = yield* Ruleset
      const error = yield* Effect.flip(rulesets.roleId("missing"))
      assert.include(error.reason, "available: none")
    })
  })
})

const openPayload = {
  name: "main",
  target: "future-target",
  enforcement: "future-enforcement",
  conditions: { repository_name: { include: ["widget"] } },
  rules: [
    { type: "future-rule", parameters: { partial: true } },
    { type: "pull_request", parameters: { required_approving_review_count: 1 } }
  ],
  bypass_actors: [{ actor_type: "FutureActor", actor_id: "future-id" }]
}

/** Whether the open payload meets a ruleset the repository already owns, and what that changes. */
interface OpenWrite {
  readonly label: string
  readonly route: string
  readonly existing: ReadonlyArray<ListedRuleset>
  readonly extra: R.ReadonlyRecord<string, unknown>
}

const openWrites: ReadonlyArray<OpenWrite> = [
  { label: "POST", route: "POST /repos/{owner}/{repo}/rulesets", existing: [], extra: {} },
  {
    label: "PUT",
    route: "PUT /repos/{owner}/{repo}/rulesets/{ruleset_id}",
    existing: [{ id: 99, name: "main", source_type: "Repository" }],
    extra: { ruleset_id: 99 }
  }
]

describe("RulesetPayload open boundary", () => {
  for (const write of openWrites) {
    rulesetCase({
      name: `passes future vocabulary, partial rules and non-ref-name conditions through ${write.label}`,
      fixtures: {
        requestDecoded: R.singleton(write.route, { response: "discarded" }),
        paginate: listing(write.existing)
      },
      use: Effect.fnUntraced(function* (
        requested: ReadonlyArray<RecordedCall>
      ): Effect.fn.Return<void, GitHubError | S.SchemaError, Ruleset | Repo> {
        const decoded = yield* RulesetPayload.decodeEffect(openPayload)
        assert.deepStrictEqual<RulesetPayload.Encoded>(decoded, openPayload)
        const encoded = yield* RulesetPayload.encodeEffect(decoded)
        assert.deepStrictEqual(encoded, openPayload)
        const rulesets = yield* Ruleset
        const written = yield* rulesets.upsert(decoded)
        assert.strictEqual(written, undefined)
        const call = requestedAt(requested, 1)
        assert.strictEqual(call.route, write.route)
        assert.deepStrictEqual(call.params, { owner: "acme", repo: "widget", ...openPayload, ...write.extra })
      })
    })
  }

  it.effect(
    "preserves omitted, undefined and null open fields",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      for (const payload of [
        PAYLOAD,
        { ...PAYLOAD, conditions: undefined, rules: undefined, bypass_actors: undefined },
        { ...PAYLOAD, conditions: null, rules: null, bypass_actors: null }
      ]) {
        const decoded = yield* RulesetPayload.decodeEffect(payload)
        assert.deepStrictEqual<RulesetPayload.Encoded>(decoded, payload)
        const encoded = yield* RulesetPayload.encodeEffect(RulesetPayload.make(payload))
        assert.deepStrictEqual(encoded, payload)
      }
    })
  )
})

describe("RulesetInfo boundary", () => {
  it.effect(
    "preserves plain listing fields with absent or present ownership",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      for (const wire of [
        { id: 1, name: "unspecified" },
        { id: 3, name: "owned", source_type: "Repository" },
        { id: 4, name: "inherited", source_type: "Organization" }
      ]) {
        const info = RulesetInfo.make(wire)
        const decoded = yield* RulesetInfo.decodeEffect(wire)
        assert.deepStrictEqual(decoded, info)
        const encoded = yield* RulesetInfo.encodeEffect(info)
        assert.deepStrictEqual(encoded, wire)
      }
    })
  )
})

const validWire = { id: 1, name: "main", source_type: "Repository" }

describe("Ruleset.list response decoding", () => {
  for (const [field, malformed] of [
    ["id", { ...validWire, id: null }],
    ["name", { ...validWire, name: 42 }],
    ["source_type", { ...validWire, source_type: 42 }]
  ] as const) {
    resourceCase({
      name: `rejects malformed ${field} in the typed channel`,
      layer: Ruleset.layer,
      replies: [{ status: 200, body: [validWire, malformed] }],
      use: Effect.fnUntraced(function* (): Effect.fn.Return<void, ReadonlyArray<RulesetInfo>, Ruleset | Repo> {
        const rulesets = yield* Ruleset
        const error = yield* Effect.flip(rulesets.list)
        assert.instanceOf(error, GitHubError)
        assert.strictEqual(error.kind, "Decode")
        assert.strictEqual(error.operation, "Ruleset.list")
      })
    })
  }

  resourceCase({
    name: "preserves order, plain fields and an absent source_type when GitHub omits it",
    layer: Ruleset.layer,
    replies: [
      {
        status: 200,
        body: [
          { id: 2, name: "unspecified", ignored: "metadata" },
          { ...validWire, ignored: "metadata" }
        ]
      }
    ],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, Ruleset | Repo> {
      const rulesets = yield* Ruleset
      const listed = yield* rulesets.list
      assert.isTrue(A.every(listed, RulesetInfo.is))
      assert.deepStrictEqual(listed, [RulesetInfo.make({ id: 2, name: "unspecified" }), RulesetInfo.make(validWire)])
    })
  })
})
