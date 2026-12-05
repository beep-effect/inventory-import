/**
 * Publishes one checked-out feature branch and verifies its remote commit.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { RepoError } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { Repo, toolDisplay } from "../../Repo.service.ts"
import { readLine } from "../../Text.schema.ts"
import { featurePushArgs, pushBranchRefusal, pushOrigin } from "./Push.rules.ts"

const refused = (message: string) => RepoError.make({ path: "push", message })
const heads = "refs/heads/"

const gitAdvice: {
  (fallback: string): (stderr: string) => string
  (stderr: string, fallback: string): string
} = dual(2, (stderr: string, fallback: string): string =>
  Str.includes("could not read Username for 'https://github.com'")(stderr)
    ? "Check the active account with `gh auth status --hostname github.com`. " +
      "To use that account for HTTPS in this clone, run:\n" +
      "git config --local --replace-all credential.https://github.com.helper ''\n" +
      "git config --local --add credential.https://github.com.helper '!gh auth git-credential'"
    : fallback
)

/**
 * Checks the push destination and ancestry, publishes one feature ref, and reads it back from the push URL.
 *
 * @category programs
 */
export const pushFeatureBranch = Effect.fn("Push.featureBranch")(function* (
  noVerify: boolean
): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const checkedOut = yield* repo.run("git", ["symbolic-ref", "--quiet", "HEAD"])
  const ref = yield* readLine(checkedOut.stdout)
  if (checkedOut.code !== 0 || !Str.startsWith(heads)(ref))
    return yield* refused("HEAD is detached or does not name a branch. Check out the feature branch to push it.")

  const branch = Str.slice(Str.length(heads))(ref)
  const protectedBranch = pushBranchRefusal(branch, false)
  if (O.isSome(protectedBranch)) return yield* refused(protectedBranch.value)

  const tag = yield* repo.run("git", ["show-ref", "--verify", "--quiet", `refs/tags/${branch}`])
  if (tag.code !== 0 && tag.code !== 1)
    return yield* refused(
      "Git could not check the branch name for a matching tag. Check the local Git refs and try again."
    )
  const tagRefusal = pushBranchRefusal(branch, tag.code === 0)
  if (O.isSome(tagRefusal)) return yield* refused(tagRefusal.value)

  const origin = yield* repo.run("git", ["remote", "get-url", "--push", "--all", "origin"])
  const url = pushOrigin(origin.stdout)
  if (origin.code !== 0 || O.isNone(url))
    return yield* refused(
      "Origin must have exactly one push URL for beep-effect/inventory-import on GitHub. Fix origin's push URL and try again."
    )

  const readRemote = ["ls-remote", "--exit-code", "--refs", "--", url.value, ref]
  const before = yield* repo.run("git", readRemote)
  if (before.code !== 0 && before.code !== 2)
    return yield* refused(
      `Git could not read the branch at origin's push URL. ${gitAdvice(before.stderr, "Check GitHub access and try again.")}`
    )
  const tip = yield* repo.run("git", ["rev-parse", "--verify", "HEAD"])
  if (tip.code !== 0)
    return yield* refused("The checked-out branch has no readable HEAD commit. Commit your work before pushing.")
  const head = yield* readLine(tip.stdout)

  if (before.code === 0) {
    const line = yield* readLine(before.stdout)
    const remoteHead = A.head(Str.split("\t")(line)).pipe(O.filter((id) => O.isSome(Str.match(/^[0-9a-f]{40}$/)(id))))
    if (O.isNone(remoteHead) || line !== `${remoteHead.value}\t${ref}`)
      return yield* refused("Git returned an unexpected remote ref. Check origin's branch and try again.")
    const ancestor = yield* repo.run("git", ["merge-base", "--is-ancestor", remoteHead.value, head])
    if (ancestor.code !== 0)
      return yield* refused(
        `Origin's ${branch} is not a known ancestor of HEAD. Fetch and merge the remote branch, then try again.`
      )
  }

  const pushed = yield* repo.run("git", featurePushArgs(ref, noVerify))
  if (pushed.code !== 0)
    return yield* refused(
      `Git could not push ${branch}. ${gitAdvice(pushed.stderr, "Check Git's output and merge any remote changes before retrying.")}\n${toolDisplay(pushed).output}`
    )

  const after = yield* repo.run("git", readRemote)
  const published = yield* readLine(after.stdout)
  if (after.code !== 0 || published !== `${head}\t${ref}`)
    return yield* refused(
      `The push finished, but origin did not verify ${ref} at ${head}. ${gitAdvice(after.stderr, "Inspect the remote branch before retrying.")}`
    )
  return published
})

/**
 * `beep push` publishes the current feature branch to origin.
 *
 * @category programs
 */
export const pushCommand = Command.make(
  "push",
  {
    noVerify: Flag.Boolean("no-verify").pipe(
      Flag.withDescription("Skip Git's pre-push hook when hosted CI is the check"),
      Flag.withDefault(false)
    )
  },
  ({ noVerify }) => pushFeatureBranch(noVerify).pipe(Effect.flatMap(Console.log))
).pipe(
  Command.withDescription(
    "Push the current feature branch to origin under the same name, set upstream, and verify its remote commit."
  ),
  example({ does: "Pushes and verifies the checked-out feature branch" })
)
