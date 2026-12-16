/**
 * The required check for pull requests and merge queue entries with a hold label.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"

import { RepoError } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { CiGitHub, IssueRef } from "./CiGitHub.service.ts"
import { HoldCheckRef } from "./Hold.schema.ts"

const notHeld = Effect.gen(function* () {
  const repository = yield* Config.schema(S.NonEmptyString, "GITHUB_REPOSITORY")
  const [, number] = yield* Config.schema(HoldCheckRef, "GITHUB_REF")
  const github = yield* CiGitHub
  const { labels } = yield* github.pullRequestLabels(IssueRef.make({ repository, number }))

  if (A.some(labels, ({ name }) => Str.toLowerCase(name) === "hold")) {
    return yield* RepoError.make({
      path: repository,
      message: `Pull request #${number} is held. Remove its hold label to allow it to merge.`
    })
  }
  yield* Console.log(`Pull request #${number} is not held.`)
}).pipe(Effect.withSpan("Ci.notHeld"))

/**
 * Check the current labels of the pull request named by the Actions ref.
 *
 * @category programs
 */
export const ciNotHeldCommand = Command.make("not-held", {}, () => notHeld).pipe(
  Command.withShortDescription("Fail if the pull request is held or its labels cannot be verified"),
  Command.withDescription(
    "Reads the pull request number from GITHUB_REF, including main's merge queue refs, and checks its current GitHub labels in GITHUB_REPOSITORY. Fails if the pull request has the hold label or its labels cannot be verified."
  ),
  example({ does: "Checks the pull request or merge queue entry named by the Actions runner" })
)
