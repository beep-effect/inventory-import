/**
 * The pull requests of the repository on GitHub, through `gh`: the one open for a branch, one by number, opening one
 * and writing a body. Every call `pr` makes to GitHub goes through this one service, so a test stands in for it.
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
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { PrNumber } from "./Provenance.schema.ts"
import { PullRequest } from "./Sources.schema.ts"

const $I = $RepoCliId.create("commands/Pr/GitHub.service")

/** What `gh pr create` is asked for. */
export interface NewPullRequest {
  readonly title: string
  readonly body: string
  readonly base: string
  readonly head: string
  readonly draft: boolean
}

/** A pull request's new body. */
export interface BodyUpdate {
  readonly number: PrNumber
  readonly body: string
}

/**
 * The repository's pull requests on GitHub.
 *
 * @category services
 */
export interface GitHubShape {
  /** The pull request open for `branch`, if there is one. */
  readonly openFor: (branch: string) => Effect.Effect<O.Option<PullRequest>, RepoError>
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
export class GitHub extends Context.Service<GitHub, GitHubShape>()($I`GitHub`) {}

const FIELDS = "number,url,body,baseRefName,headRefName"

/** The document `gh api --input -` sends to change a body. */
class BodyPatch extends S.Opaque<BodyPatch, { readonly brand: unique symbol }>()(
  S.Struct({ body: S.String.pipe(S.annotateKey({ description: "The pull request's new body" })) }).pipe(
    $I.annoteSchema("BodyPatch", { description: "The JSON document that sets a pull request's body" })
  )
) {}

const decodeList = S.decodeUnknownEffect(S.fromJsonString(S.Array(PullRequest)))
const decodeOne = S.decodeUnknownEffect(S.fromJsonString(PullRequest))
const encodePatch = S.encodeEffect(S.fromJsonString(BodyPatch))
const decodeNumber = S.decodeUnknownEffect(S.FiniteFromString.pipe(S.decodeTo(PrNumber)))

/**
 * The real GitHub: `gh` started from the repository's root, for the repository its `origin` names.
 *
 * @category layers
 */
export const GitHubLive: Layer.Layer<GitHub, never, Repo> = Layer.effect(
  GitHub,
  Effect.gen(function* () {
    const repo = yield* Repo

    /** `gh` with these arguments; a non-zero exit is a `RepoError` naming the step and what gh said. */
    const gh = Effect.fn("GitHub.gh")(function* (call: {
      readonly step: string
      readonly args: ReadonlyArray<string>
      readonly stdin: string
    }): Effect.fn.Return<string, RepoError> {
      const answer = yield* repo.run("gh", call.args, { stdin: call.stdin })
      if (answer.code !== 0) {
        return yield* RepoError.make({
          path: "gh",
          message: `${call.step} failed (gh exited ${answer.code}): ${Str.trim(answer.stderr)}`
        })
      }
      return answer.stdout
    })
    const undecoded = (step: string) => (cause: { readonly message: string }) =>
      RepoError.make({ path: "gh", message: `${step}: gh answered what was not expected: ${cause.message}` })

    const openFor: GitHubShape["openFor"] = Effect.fn("GitHub.openFor")(function* (
      branch: string
    ): Effect.fn.Return<O.Option<PullRequest>, RepoError> {
      const step = `Reading the pull request open for ${branch}`
      const said = yield* gh({
        step,
        args: ["pr", "list", "--head", branch, "--state", "open", "--json", FIELDS],
        stdin: ""
      })
      const found = yield* decodeList(said).pipe(Effect.mapError(undecoded(step)))
      return A.head(found)
    })

    const view: GitHubShape["view"] = Effect.fn("GitHub.view")(function* (
      number: PrNumber
    ): Effect.fn.Return<PullRequest, RepoError> {
      const step = `Reading pull request #${number}`
      const said = yield* gh({ step, args: ["pr", "view", `${number}`, "--json", FIELDS], stdin: "" })
      return yield* decodeOne(said).pipe(Effect.mapError(undecoded(step)))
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
          ...(request.draft ? ["--draft"] : [])
        ],
        stdin: request.body
      })
      const number = O.flatMap(Str.match(/\/pull\/(\d+)/)(said), (found) => A.get(found, 1))
      if (O.isNone(number)) {
        return yield* RepoError.make({ path: "gh", message: `${step}: gh printed no pull request address: ${said}` })
      }
      return yield* decodeNumber(number.value).pipe(Effect.mapError(undecoded(step)))
    })

    const setBody: GitHubShape["setBody"] = Effect.fn("GitHub.setBody")(function* (
      update: BodyUpdate
    ): Effect.fn.Return<void, RepoError> {
      const step = `Writing the body of pull request #${update.number}`
      const document = yield* encodePatch(BodyPatch.make({ body: update.body })).pipe(Effect.mapError(undecoded(step)))
      yield* gh({
        step,
        args: ["api", "-X", "PATCH", `repos/{owner}/{repo}/pulls/${update.number}`, "--input", "-", "--silent"],
        stdin: document
      })
    })

    return GitHub.of({ openFor, view, create, setBody })
  })
)
