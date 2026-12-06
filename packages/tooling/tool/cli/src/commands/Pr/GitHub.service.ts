/**
 * The pull requests of the repository on GitHub, through `gh`: the one open for a branch, one by number, the sweeps
 * open, opening one and writing a body. Every call `pr` makes to GitHub goes through this one service, so a test stands in for it.
 *
 * **Details**
 *
 * A body goes to `gh` on standard input, never in an argument: a body of any size fits, and nothing in it is read as
 * a flag. A body is written with `gh api -X PATCH …/pulls/<n> --input -` from a JSON document, so no field of the
 * body is converted the way `gh api -F` converts `true` or a number.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { ghOf } from "../../Gh.task.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { PrNumber } from "./Provenance.schema.ts"
import { OpenPullRequest, PullRequest } from "./Sources.schema.ts"

/** What `gh pr create` is asked for. */
class NewPullRequest extends S.Opaque<NewPullRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    title: S.String.pipe(S.annotateKey({ description: "Title of the pull request" })),
    body: S.String.pipe(S.annotateKey({ description: "Body sent to GitHub" })),
    base: S.String.pipe(S.annotateKey({ description: "Branch to merge into" })),
    head: S.String.pipe(S.annotateKey({ description: "Branch to merge from" })),
    draft: S.Boolean.pipe(S.annotateKey({ description: "Whether the pull request starts as a draft" })),
    labels: S.Array(S.String).pipe(S.annotateKey({ description: "Labels the pull request opens with" }))
  }).pipe($I.annotate("NewPullRequest", { description: "A pull request creation request" }))
) {}

// The number of the pull request in the address `gh pr create` prints (`…/pull/612`).
const PrNumberFromAddress = S.String.pipe(
  S.decodeTo(S.String, {
    decode: SchemaGetter.transformEffect((said: string) =>
      Str.match(/\/pull\/(\d+)/)(said).pipe(
        O.flatMap((found) => A.get(found, 1)),
        Effect.fromOption,
        Effect.mapError(() => new SchemaIssue.InvalidValue({ message: "no pull request address" }, O.some(said)))
      )
    ),
    encode: SchemaGetter.transform((digits: string) => `https://github.com/pull/${digits}`)
  }),
  S.decodeTo(S.FiniteFromString.pipe(S.decodeTo(PrNumber))),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)
/**
 * A pull request creation request
 *
 * @category models
 */
export type { NewPullRequest }

/**
 * Builds a pull request creation request.
 *
 * @category constructors
 */
export const newPullRequest = (input: (typeof NewPullRequest)["~type.make.in"]) => NewPullRequest.make(input)

/** A pull request's new body. */
class BodyUpdate extends S.Opaque<BodyUpdate, { readonly brand: unique symbol }>()(
  S.Struct({
    number: PrNumber.pipe(S.annotateKey({ description: "Number of the pull request" })),
    body: S.String.pipe(S.annotateKey({ description: "Replacement body" }))
  }).pipe($I.annotate("BodyUpdate", { description: "A request to replace a pull request body" }))
) {}

/**
 * A request to replace a pull request body
 *
 * @category models
 */
export type { BodyUpdate }

/**
 * Builds a request to replace a pull request body.
 *
 * @category constructors
 */
export const bodyUpdate = (input: (typeof BodyUpdate)["~type.make.in"]) => BodyUpdate.make(input)

/**
 * The repository's pull requests on GitHub.
 *
 * @category services
 */
export interface GitHubShape {
  /** The pull request open for `branch`, if there is one. */
  readonly openFor: (branch: string) => Effect.Effect<O.Option<PullRequest>, RepoError>
  /** The most recent pull request for this branch into main, including closed and merged requests. */
  readonly latestForBranch: (branch: string) => Effect.Effect<O.Option<PullRequest>, RepoError>
  /** The open pull requests labelled `sweep` (docs/standards/sweeps.md). */
  readonly openSweeps: Effect.Effect<ReadonlyArray<PullRequest>, RepoError>
  /** Every open pull request of the repository, with its title. */
  readonly openPullRequests: Effect.Effect<ReadonlyArray<OpenPullRequest>, RepoError>
  /** One pull request by its number. */
  readonly view: (number: PrNumber) => Effect.Effect<PullRequest, RepoError>
  /** Opens a pull request; its number. */
  readonly create: (request: NewPullRequest) => Effect.Effect<PrNumber, RepoError>
  /** Writes a pull request's body. */
  readonly setBody: (update: BodyUpdate) => Effect.Effect<void, RepoError>
}

/**
 * The repository's pull requests on GitHub.
 *
 * @category services
 */
export class GitHub extends Context.Service<GitHub, GitHubShape>()($I.id("GitHub")) {}

const FIELDS = "number,url,body,baseRefName,headRefName"

/**
 * The label that marks a sweep's pull request, of which one at a time is open.
 *
 * @category constants
 */
export const SWEEP_LABEL = "sweep"

/** The document `gh api --input -` sends to change a body. */
class BodyPatch extends S.Opaque<BodyPatch, { readonly brand: unique symbol }>()(
  S.Struct({ body: S.String.pipe(S.annotateKey({ description: "The pull request's new body" })) }).pipe(
    $I.annotate("BodyPatch", { description: "The JSON document that sets a pull request's body" })
  )
) {
  static readonly FromJson = S.fromJsonString(BodyPatch).pipe(
    withStatics((codec) => ({
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

/**
 * The real GitHub: `gh` started from the repository's root, for the repository its `origin` names.
 *
 * @category layers
 */
export const GitHubLive: Layer.Layer<GitHub, never, Repo> = Layer.effect(
  GitHub,
  Effect.gen(function* () {
    const repo = yield* Repo

    const gh = ghOf(repo)

    const firstPullRequest = Effect.fn("GitHub.firstPullRequest")(function* (request: {
      readonly step: string
      readonly args: ReadonlyArray<string>
    }): Effect.fn.Return<O.Option<PullRequest>, RepoError> {
      const said = yield* gh({ step: request.step, args: ["pr", "list", ...request.args, "--json", FIELDS], stdin: "" })
      const found = yield* PullRequest.Collection.FromJson.decodeEffect(said).pipe(
        Effect.mapError(RepoError.fromGhCodecError(request.step))
      )
      return A.head(found)
    })

    const openFor: GitHubShape["openFor"] = (branch) =>
      firstPullRequest({
        step: `Reading the pull request open for ${branch}`,
        args: ["--head", branch, "--state", "open"]
      })

    const latestForBranch: GitHubShape["latestForBranch"] = (branch) =>
      firstPullRequest({
        step: `Reading the last pull request for ${branch} into main`,
        args: ["--head", branch, "--base", "main", "--state", "all", "--limit", "1"]
      })

    const openSweeps: GitHubShape["openSweeps"] = Effect.gen(function* () {
      const step = "Reading the sweeps open"
      const said = yield* gh({
        step,
        args: ["pr", "list", "--label", SWEEP_LABEL, "--state", "open", "--json", FIELDS],
        stdin: ""
      })
      return yield* PullRequest.Collection.FromJson.decodeEffect(said).pipe(
        Effect.mapError(RepoError.fromGhCodecError(step))
      )
    })

    const openPullRequests: GitHubShape["openPullRequests"] = Effect.gen(function* () {
      const step = "Reading the open pull requests"
      const said = yield* gh({
        step,
        args: ["pr", "list", "--state", "open", "--limit", "1000", "--json", "number,title,url,body,headRefName"],
        stdin: ""
      })
      return yield* OpenPullRequest.Collection.FromJson.decodeEffect(said).pipe(
        Effect.mapError(RepoError.fromGhCodecError(step))
      )
    })

    const view: GitHubShape["view"] = Effect.fn("GitHub.view")(function* (
      number: PrNumber
    ): Effect.fn.Return<PullRequest, RepoError> {
      const step = `Reading pull request #${number}`
      const said = yield* gh({ step, args: ["pr", "view", `${number}`, "--json", FIELDS], stdin: "" })
      return yield* PullRequest.FromJson.decodeEffect(said).pipe(Effect.mapError(RepoError.fromGhCodecError(step)))
    })

    const create: GitHubShape["create"] = Effect.fn("GitHub.create")(function* (
      request: NewPullRequest
    ): Effect.fn.Return<PrNumber, RepoError> {
      const step = "Opening the pull request"
      const said = yield* gh({
        step,
        args: [
          "pr",
          "create",
          "--title",
          request.title,
          "--body-file",
          "-",
          "--base",
          request.base,
          "--head",
          request.head,
          ...(request.draft ? ["--draft"] : []),
          ...A.flatMap(request.labels, (label) => ["--label", label])
        ],
        stdin: request.body
      })
      return yield* PrNumberFromAddress.decodeEffect(said).pipe(
        Effect.mapError(() =>
          RepoError.make({ path: "gh", message: `${step}: gh printed no pull request address: ${said}` })
        )
      )
    })

    const setBody: GitHubShape["setBody"] = Effect.fn("GitHub.setBody")(function* (
      update: BodyUpdate
    ): Effect.fn.Return<void, RepoError> {
      const step = `Writing the body of pull request #${update.number}`
      const document = yield* BodyPatch.FromJson.encodeEffect(BodyPatch.make({ body: update.body })).pipe(
        Effect.mapError(RepoError.fromGhCodecError(step))
      )
      yield* gh({
        step,
        args: ["api", "-X", "PATCH", `repos/{owner}/{repo}/pulls/${update.number}`, "--input", "-", "--silent"],
        stdin: document
      })
    })

    return GitHub.of({ openFor, latestForBranch, openSweeps, openPullRequests, view, create, setBody })
  })
)
