/**
 * Repository rulesets through GitHub's REST API.
 *
 * **Details**
 *
 * Creates or updates, lists and removes repository rulesets, and looks up the team and organization-role ids their
 * bypass actors need. Rulesets inherited from the organization are never written.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import * as O from "@beep/utils/Option"

import type { GitHubClientShape } from "./GitHubClient.service.ts"
import { GitHubClient } from "./GitHubClient.service.ts"
import { GitHubError } from "./GitHubError.rules.ts"
import { Repo } from "./Repo.service.ts"
import { PageOptions } from "./Rest.schema.ts"
import { $I } from "./internal/identity.ts"
import { UnstubbedTarget, unstubbedFor, withOverrides } from "./internal/testDouble.ts"

// literal-case: GitHub's ruleset source_type values
const RulesetSourceType = LiteralKit(["Repository", "Organization", "Enterprise"]).pipe(
  $I.annotate("RulesetSourceType", { description: "Who owns a ruleset a repository sees, as GitHub names it." })
)

/**
 * A plain-object ruleset listing, including its ownership source.
 *
 * **Details**
 *
 * `source_type` is the field that matters and the one easiest to drop from a projection: a repository's ruleset
 * listing includes rulesets inherited from the organization, and they are indistinguishable from the repository's
 * own without it.
 *
 * **Example** (Preserve inherited ruleset ownership)
 *
 * ```ts
 * import { RulesetInfo } from "@beep/github/Ruleset"
 *
 * RulesetInfo.make({ id: 1, name: "main", source_type: "Organization" }).source_type // => "Organization"
 * ```
 *
 * @see {@link RulesetInfo.Encoded} for the `id`, `name` and `source_type` fields
 * @category models
 */
export class RulesetInfo extends S.Opaque<RulesetInfo, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.Finite.pipe(S.annotateKey({ description: "The ruleset's numeric id." })),
    name: S.String.pipe(S.annotateKey({ description: "The ruleset's name." })),
    source_type: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description:
          "Repository for an owned ruleset, Organization for an inherited ruleset; absent when GitHub omits it."
      })
    )
  }).pipe(
    $I.annotate("RulesetInfo", { description: "A plain-object ruleset listing, including its ownership source." })
  )
) {
  static readonly is = S.is(this)
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace RulesetInfo {
  /**
   * {@link RulesetInfo} as it is encoded.
   *
   * @see {@link RulesetInfo} for the schema that checks the `id`, `name` and `source_type` fields
   * @category models
   */
  export interface Encoded {
    readonly id: number
    readonly name: string
    readonly source_type?: string
  }
}

/**
 * An open repository ruleset body accepted by both create and update routes.
 *
 * **Details**
 *
 * GitHub's rule vocabulary is large, versioned and expanding. Target and enforcement remain strings, and conditions,
 * rules and bypass actors are passed through as given, including future vocabulary and partial parameters.
 *
 * **Example** (Protect matching branches)
 *
 * ```ts
 * import { RulesetPayload } from "@beep/github/Ruleset"
 *
 * const payload = RulesetPayload.make({ name: "main", target: "branch", enforcement: "active", rules: [{ type: "deletion" }] })
 * payload.name // => "main"
 * ```
 *
 * @see {@link RulesetPayload.Encoded} for fields such as `name` and `target`
 * @category models
 */
export class RulesetPayload extends S.Opaque<RulesetPayload, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The ruleset's name, which upsert matches on." })),
    target: S.String.pipe(S.annotateKey({ description: "What the ruleset applies to, passed to GitHub as given." })),
    enforcement: S.String.pipe(S.annotateKey({ description: "The enforcement mode, passed to GitHub as given." })),
    conditions: S.optionalKey(S.Unknown).pipe(
      S.annotateKey({ description: "Conditions passed to GitHub as given, including non-ref-name conditions." })
    ),
    rules: S.optionalKey(S.Unknown).pipe(
      S.annotateKey({
        description: "Rules passed to GitHub as given, including future rule vocabulary and partial parameters."
      })
    ),
    bypass_actors: S.optionalKey(S.Unknown).pipe(
      S.annotateKey({ description: "Actors allowed to bypass the ruleset, passed to GitHub as given." })
    )
  }).pipe(
    $I.annotate("RulesetPayload", {
      description: "An open repository ruleset body accepted by both create and update routes."
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace RulesetPayload {
  /**
   * The plain ruleset body accepted by `upsert` on {@link Ruleset}, so a caller can pass an object literal.
   *
   * @see {@link RulesetPayload} for the schema that checks fields such as `name` and `target`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly target: string
    readonly enforcement: string
    readonly conditions?: unknown
    readonly rules?: unknown
    readonly bypass_actors?: unknown
  }
}

/**
 * Create or update, list and remove repository rulesets, and look up the team and role ids their bypass actors need.
 *
 * @category services
 */
export interface RulesetShape {
  /**
   * Every ruleset the repository sees, its own and the organization's.
   *
   * **Example** (List the rulesets a repository sees)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { RulesetShape } from "@beep/github/Ruleset"
   * import { Ruleset } from "@beep/github/Ruleset"
   *
   * const program = Effect.gen(function* () {
   *   const rulesets: RulesetShape = yield* Ruleset
   *   return yield* rulesets.list
   * })
   * Effect.isEffect(program) // => true
   * ```
   */
  readonly list: Effect.Effect<ReadonlyArray<RulesetInfo>, GitHubError, Repo>

  /**
   * Remove one ruleset by id.
   *
   * **Example** (Remove a ruleset)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { RulesetShape } from "@beep/github/Ruleset"
   * import { Ruleset } from "@beep/github/Ruleset"
   *
   * const program = Effect.gen(function* () {
   *   const rulesets: RulesetShape = yield* Ruleset
   *   return yield* rulesets.remove(99)
   * })
   * Effect.isEffect(program) // => true
   * ```
   */
  readonly remove: (rulesetId: number) => Effect.Effect<void, GitHubError, Repo>

  /**
   * An organization role's numeric id, for a bypass actor.
   *
   * **Gotchas**
   *
   * Role ids are per organization, predefined roles included, so they are looked up rather than hardcoded. An
   * unknown name fails `NotFound` with the organization's available role names in the reason.
   *
   * **Example** (Look up a role id)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { RulesetShape } from "@beep/github/Ruleset"
   * import { Ruleset } from "@beep/github/Ruleset"
   *
   * const program = Effect.gen(function* () {
   *   const rulesets: RulesetShape = yield* Ruleset
   *   return yield* rulesets.roleId("security_manager")
   * })
   * Effect.isEffect(program) // => true
   * ```
   */
  readonly roleId: (name: string) => Effect.Effect<number, GitHubError, Repo>

  /**
   * A team's numeric id, for a bypass actor.
   *
   * **Details**
   *
   * Org-scoped, sourced from `Repo.owner`, the organization that owns the repository. A team in a different
   * organization is not reachable here and should not be: `Repo` would be lying about the scope.
   *
   * **Example** (Look up a team id)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { RulesetShape } from "@beep/github/Ruleset"
   * import { Ruleset } from "@beep/github/Ruleset"
   *
   * const program = Effect.gen(function* () {
   *   const rulesets: RulesetShape = yield* Ruleset
   *   return yield* rulesets.teamId("maintainers")
   * })
   * Effect.isEffect(program) // => true
   * ```
   */
  readonly teamId: (slug: string) => Effect.Effect<number, GitHubError, Repo>

  /**
   * Create or update a ruleset, matched by name.
   *
   * **Gotchas**
   *
   * A ruleset has no natural key on GitHub's side, only a numeric id assigned at creation, so this matches on `name`.
   * Renaming a ruleset in a caller's configuration therefore creates a second one rather than renaming the first;
   * removing the orphan is the caller's cleanup pass.
   *
   * The match reads every page of the listing: a truncated first page would hide an existing ruleset and turn the
   * update into a create.
   *
   * **Example** (Protect the default branch against deletion)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { RulesetShape } from "@beep/github/Ruleset"
   * import { Ruleset } from "@beep/github/Ruleset"
   *
   * const program = Effect.gen(function* () {
   *   const rulesets: RulesetShape = yield* Ruleset
   *   return yield* rulesets.upsert({ name: "protect-main", target: "branch", enforcement: "active" })
   * })
   * Effect.isEffect(program) // => true
   * ```
   */
  readonly upsert: (payload: RulesetPayload.Encoded) => Effect.Effect<void, GitHubError, Repo>
}

const unstubbed = unstubbedFor(UnstubbedTarget.make({ service: "Ruleset" }))

const unstubbedMembers: RulesetShape = {
  list: Effect.die(unstubbed("list")),
  remove: () => Effect.die(unstubbed("remove")),
  roleId: () => Effect.die(unstubbed("roleId")),
  teamId: () => Effect.die(unstubbed("teamId")),
  upsert: () => Effect.die(unstubbed("upsert"))
}

/**
 * Create or update, list and remove repository rulesets, and look up the team and role ids their bypass actors need.
 *
 * **Details**
 *
 * Provide it with {@link Ruleset.layer}, which needs a `GitHubClient`; each method also needs a `Repo` in `R`.
 *
 * **Gotchas**
 *
 * An inherited ruleset is never written to. `GET /repos/{owner}/{repo}/rulesets` returns rulesets inherited from the
 * organization alongside the repository's own. Matching by name alone lets a repository-scoped call issue a `PUT`
 * against the organization's ruleset id, rewriting policy for every repository the organization owns, from a caller
 * that never mentioned the organization. `upsert` filters on `source_type` before matching, so an inherited ruleset
 * can never be the target of a write.
 *
 * **Example** (Protect the default branch against deletion)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { Ruleset } from "@beep/github/Ruleset"
 *
 * const protectMain = Effect.gen(function* () {
 *   const rulesets = yield* Ruleset
 *   yield* rulesets.upsert({
 *     name: "protect-main",
 *     target: "branch",
 *     enforcement: "active",
 *     conditions: { ref_name: { include: ["~DEFAULT_BRANCH"], exclude: [] } },
 *     rules: [{ type: "deletion" }]
 *   })
 * })
 * Effect.isEffect(protectMain) // => true
 * ```
 *
 * @category services
 */
export class Ruleset extends Context.Service<Ruleset, RulesetShape>()($I.id("Ruleset")) {
  /**
   * The live service, built over a `GitHubClient`.
   *
   * **Gotchas**
   *
   * `(client) => make(client)` rather than `make`: a static initializer runs while the module body is still
   * evaluating, so naming a `const` declared further down throws at import time with a clean typecheck.
   *
   * **Example** (Construct the live ruleset layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { Ruleset } from "@beep/github/Ruleset"
   *
   * Layer.isLayer(Ruleset.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<Ruleset, never, GitHubClient> = Layer.effect(
    this,
    GitHubClient.pipe(Effect.map((client) => make(client)))
  )

  /**
   * An in-memory double: stub the members a test exercises, and every other member dies naming itself when it runs.
   *
   * **Example** (Stub a team lookup)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { Repo, RepoRef } from "@beep/github/Repo"
   * import { Ruleset } from "@beep/github/Ruleset"
   *
   * const rulesets = Ruleset.makeTest({ teamId: () => Effect.succeed(42) })
   * const repo = RepoRef.make({ owner: "acme", repo: "app" })
   * rulesets.teamId("maintainers").pipe(Effect.provideService(Repo, repo), Effect.runSync) // => 42
   * ```
   *
   * @category constructors
   */
  static readonly makeTest: (overrides?: Partial<RulesetShape>) => RulesetShape = (overrides) =>
    withOverrides(unstubbedMembers, overrides)

  /**
   * {@link Ruleset.makeTest} behind a `Layer`.
   *
   * **Example** (Provide a ruleset double)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   *
   * import { Ruleset } from "@beep/github/Ruleset"
   *
   * const program = Effect.flatMap(Ruleset, (rulesets) => rulesets.roleId("admin"))
   * const task = Effect.gen(function* () {
   *   const services = yield* Layer.build(Ruleset.layerTest({ roleId: () => Effect.succeed(7) }))
   *   return yield* program.pipe(Effect.provideContext(services))
   * }).pipe(Effect.scoped)
   * Effect.isEffect(task) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<RulesetShape>): Layer.Layer<Ruleset> =>
    Layer.sync(Ruleset, () => {
      const shape = Ruleset.makeTest(overrides)
      const list: RulesetShape["list"] = shape.list
      const remove: RulesetShape["remove"] = shape.remove
      const roleId: RulesetShape["roleId"] = shape.roleId
      const teamId: RulesetShape["teamId"] = shape.teamId
      const upsert: RulesetShape["upsert"] = shape.upsert
      return Ruleset.of({ list, remove, roleId, teamId, upsert })
    })
}

const isOwnedByRepository = (ruleset: { readonly source_type?: string | undefined }): boolean =>
  !RulesetSourceType.is.Organization(ruleset.source_type)

const bodyOf = (payload: RulesetPayload.Encoded): R.ReadonlyRecord<string, unknown> => ({
  name: payload.name,
  target: payload.target,
  enforcement: payload.enforcement,
  ...O.getSomesStruct({
    conditions: O.fromUndefinedOr(payload.conditions),
    rules: O.fromUndefinedOr(payload.rules),
    bypass_actors: O.fromUndefinedOr(payload.bypass_actors)
  })
})

const availableNames = (names: ReadonlyArray<string>): string => {
  const joined = A.join(names, ", ")
  return Str.isEmpty(joined) ? "none" : joined
}

const make = (client: GitHubClientShape): RulesetShape => {
  const upsert: RulesetShape["upsert"] = Effect.fn("Ruleset.upsert")(function* (
    payload: RulesetPayload.Encoded
  ): Effect.fn.Return<void, GitHubError, Repo> {
    const { owner, repo } = yield* Repo
    const existing = yield* client.paginate("GET /repos/{owner}/{repo}/rulesets", { owner, repo }, PageOptions.all)
    const match = A.findFirst(existing, (ruleset) => ruleset.name === payload.name && isOwnedByRepository(ruleset))
    const body = bodyOf(payload)
    yield* match.pipe(
      O.match({
        onNone: () => client.requestDecoded("POST /repos/{owner}/{repo}/rulesets", { owner, repo, ...body }, S.Unknown),
        onSome: (found) =>
          client.requestDecoded(
            "PUT /repos/{owner}/{repo}/rulesets/{ruleset_id}",
            { owner, repo, ruleset_id: found.id, ...body },
            S.Unknown
          )
      })
    )
  })

  const list: RulesetShape["list"] = Effect.gen(function* () {
    const { owner, repo } = yield* Repo
    const rulesets = yield* client.paginate("GET /repos/{owner}/{repo}/rulesets", { owner, repo }, PageOptions.all)
    return yield* Effect.forEach(
      rulesets,
      (ruleset) =>
        RulesetInfo.decodeEffect({
          id: ruleset.id,
          name: ruleset.name,
          ...O.getSomesStruct({ source_type: O.fromUndefinedOr(ruleset.source_type) })
        }).pipe(
          Effect.mapError((cause) =>
            GitHubError.decode("Ruleset.list", { reason: "GitHub returned an unexpected ruleset", cause })
          )
        ),
      { concurrency: 1 }
    )
  }).pipe(Effect.withSpan("Ruleset.list"))

  const remove: RulesetShape["remove"] = Effect.fn("Ruleset.remove")(function* (
    rulesetId: number
  ): Effect.fn.Return<void, GitHubError, Repo> {
    const { owner, repo } = yield* Repo
    yield* client.request("DELETE /repos/{owner}/{repo}/rulesets/{ruleset_id}", { owner, repo, ruleset_id: rulesetId })
  })

  const teamId: RulesetShape["teamId"] = Effect.fn("Ruleset.teamId")(function* (
    slug: string
  ): Effect.fn.Return<number, GitHubError, Repo> {
    const { owner } = yield* Repo
    const team = yield* client.request("GET /orgs/{org}/teams/{team_slug}", { org: owner, team_slug: slug })
    return team.id
  })

  const roleId: RulesetShape["roleId"] = Effect.fn("Ruleset.roleId")(function* (
    name: string
  ): Effect.fn.Return<number, GitHubError, Repo> {
    const { owner } = yield* Repo
    const data = yield* client.request("GET /orgs/{org}/organization-roles", { org: owner })
    const roles: NonNullable<typeof data.roles> = P.isUndefined(data.roles) ? [] : data.roles
    const role = A.findFirst(roles, (candidate) => candidate.name === name)
    if (O.isNone(role)) {
      const names = A.map(roles, (candidate) => candidate.name)
      const available = availableNames(names)
      return yield* GitHubError.notFound(
        "Ruleset.roleId",
        `organization role '${name}' in '${owner}' (available: ${available})`
      )
    }
    if (!P.isNumber(role.value.id)) {
      return yield* GitHubError.decode("Ruleset.roleId", { reason: "organization role id was not a number" })
    }
    return role.value.id
  })

  return { list, remove, roleId, teamId, upsert }
}
