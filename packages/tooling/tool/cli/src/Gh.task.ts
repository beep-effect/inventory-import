/**
 * `gh` as the commands that reach GitHub start it (`pr` and `ci`): from the repository's root, with a non-zero exit
 * made a `RepoError` that names the step and carries what gh said, and an answer that does not decode named the same
 * way.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import { RepoError } from "./Cli.errors.ts"
import type { RepoShape } from "./Repo.service.ts"
import { readLine } from "./Text.schema.ts"

/**
 * `gh` through a repository: each call names its step in words, its arguments and what it is given on standard
 * input, and answers with what gh printed on standard output.
 *
 * **Details**
 *
 * For `gh pr view 7`, pass the three arguments separately and an empty string for standard input.
 *
 * @category programs
 */
export const ghOf = (repo: RepoShape) =>
  Effect.fn("gh")(function* (call: {
    readonly step: string
    readonly args: ReadonlyArray<string>
    readonly stdin: string
  }): Effect.fn.Return<string, RepoError> {
    const answer = yield* repo.run("gh", call.args, { stdin: call.stdin })
    if (answer.code !== 0) {
      const said = yield* readLine(answer.stderr)
      return yield* RepoError.make({
        path: "gh",
        message: `${call.step} failed (gh exited ${answer.code}): ${said}`
      })
    }
    return answer.stdout
  })

/**
 * The failure for an answer of gh's that does not decode, naming the step it was for.
 *
 * **Example** (Naming the failed GitHub operation)
 *
 * ```ts
 * import { ghUndecoded } from "./Gh.task.ts"
 *
 * ghUndecoded("Listing the comments")({ message: "Expected an array" }).message
 * // => "Listing the comments: gh answered what was not expected: Expected an array"
 * ```
 *
 * @category programs
 */
export const ghUndecoded = (step: string) => (cause: { readonly message: string }) =>
  RepoError.make({ path: "gh", message: `${step}: gh answered what was not expected: ${cause.message}` })
