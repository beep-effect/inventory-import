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
import { guardedPushTarget } from "./PushHook.rules.ts"

/**
 * Reads exactly one effective push URL. A remote with multiple push URLs would publish to each one.
 *
 * @category rules
 */
export const pushOrigin = (output: string): O.Option<PushUrl> =>
  A.match(Str.split("\n")(output), {
    onEmpty: O.none,
    onNonEmpty: ([url]) => (output === `${url}\n` ? S.decodeUnknownOption(PushUrl)(url) : O.none())
  })

/**
 * Explains why the checked-out branch cannot be published through the feature-branch command.
 *
 * @category rules
 */
export const pushBranchRefusal: {
  (tagExists: boolean): (branch: string) => O.Option<string>
  (branch: string, tagExists: boolean): O.Option<string>
} = dual(2, (branch: string, tagExists: boolean): O.Option<string> => {
  if (Str.startsWith("refs/")(branch))
    return O.some("The branch name starts with refs/. Rename it or check out a feature branch.")
  return O.map(
    guardedPushTarget(branch, tagExists),
    (target) => `The push guard reserves ${target}. Check out a feature branch whose name is not a tag.`
  )
})

/**
 * Builds one unforced branch-to-branch push and disables implicit tag and submodule pushes.
 *
 * @category rules
 */
export const featurePushArgs: {
  (noVerify: boolean): (ref: string) => ReadonlyArray<string>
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
