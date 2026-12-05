/**
 * The feature-branch publication rules and the arguments they permit Git to receive.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { PushUrl } from "./Push.schema.ts"
import { keptPushTarget } from "./PushHook.rules.ts"

/**
 * Reads exactly one effective push URL. A remote with multiple push URLs would publish to each one.
 *
 * @category converting
 */
export const pushOrigin = (output: string): O.Option<PushUrl> =>
  A.match(Str.split("\n")(output), {
    onEmpty: O.none,
    onNonEmpty: ([url]) => (output === `${url}\n` ? S.decodeOption(PushUrl)(url) : O.none())
  })

/**
 * Explains why the checked-out branch cannot be published through the feature-branch command.
 *
 * @category formatting
 */
export const pushBranchRefusal: {
  /**
   * Data-last: supply whether the tag exists before reading the branch name.
   *
   * **Example** (Checking a branch with a matching tag)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { pushBranchRefusal } from "./Push.rules.ts"
   *
   * O.isSome(pushBranchRefusal(true)("candidate"))
   * // => true
   * ```
   */
  (tagExists: boolean): (branch: string) => O.Option<string>
  /**
   * Data-first: check the branch name and the tag lookup together.
   *
   * **Example** (Checking a feature branch)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { pushBranchRefusal } from "./Push.rules.ts"
   *
   * O.isNone(pushBranchRefusal("feat/import", false))
   * // => true
   * ```
   */
  (branch: string, tagExists: boolean): O.Option<string>
} = dual(2, (branch: string, tagExists: boolean): O.Option<string> => {
  if (Str.startsWith("refs/")(branch))
    return O.some("The branch name starts with refs/. Rename it or check out a feature branch.")
  return keptPushTarget(branch).pipe(
    O.orElse(() => (tagExists ? keptPushTarget(`refs/tags/${branch}`) : O.none())),
    O.map((target) => `The push guard reserves ${target}. Check out a feature branch whose name is not a tag.`)
  )
})

/**
 * Builds one unforced branch-to-branch push and disables implicit tag and submodule pushes.
 *
 * @category converting
 */
export const featurePushArgs: {
  /**
   * Data-last: choose whether to run the pre-push hook before naming the ref.
   *
   * **Example** (Skipping the pre-push hook)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { featurePushArgs } from "./Push.rules.ts"
   *
   * A.contains(featurePushArgs(true)("refs/heads/feat/import"), "--no-verify")
   * // => true
   * ```
   */
  (noVerify: boolean): (ref: string) => ReadonlyArray<string>
  /**
   * Data-first: supply the full branch ref and the hook setting together.
   *
   * **Example** (Sending the ref under its own name)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { featurePushArgs } from "./Push.rules.ts"
   *
   * A.contains(featurePushArgs("refs/heads/feat/import", false), "refs/heads/feat/import:refs/heads/feat/import")
   * // => true
   * ```
   */
  (ref: string, noVerify: boolean): ReadonlyArray<string>
} = dual(2, (ref: string, noVerify: boolean): ReadonlyArray<string> => [
  "-c",
  "push.followTags=false",
  "-c",
  "push.recurseSubmodules=no",
  "-c",
  "remote.origin.mirror=false",
  "push",
  ...(noVerify ? ["--no-verify"] : []),
  "--set-upstream",
  "origin",
  `${ref}:${ref}`
])
