/**
 * Which command lines the installed agent and Git hooks start. Only these calls
 * need to look for a shared program. The edit hook selects its own batch handler.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

const agent = [
  ["hook", "bash"],
  ["hook", "ask"],
  ["hook", "schema-idiom"],
  ["hook", "redact"],
  ["hook", "defaults"],
  ["hook", "shapes"],
  ["hook", "idioms"],
  ["laws", "format-hook"],
  ["laws", "scripts-hook"]
]

const git = [
  ["lint", "fix", "--staged"],
  ["deps", "lockfile", "--staged"],
  ["conflicts", "regenerate"],
  ["conflicts", "regenerate", "--automatic"],
  ["leftovers", "folders", "--hook", "--remove"],
  ["lint", "boundaries", "sync"]
]

const same = A.makeEquivalence(Str.Equivalence)

const prepare = (args: ReadonlyArray<string>) => {
  if (!same(A.take(args, 2), ["commits", "prepare"])) return false
  if (!O.exists(A.get(args, 2), (file) => Str.isNonEmpty(file) && !Str.startsWith(file, "-"))) return false
  return (
    args.length === 3 ||
    (args.length === 4 &&
      O.exists(A.last(args), (source) => A.contains(["message", "template", "merge", "squash", "commit"], source)))
  )
}

/**
 * The launcher variable to look for before loading a hook. Git's publication
 * runner has its own marker and supplies the remote and URL after the separator.
 *
 * @category converting
 */
export const hookEnvironment = (args: ReadonlyArray<string>): O.Option<string> => {
  const matches = (words: ReadonlyArray<string>) => same(args, words)
  if (A.some(agent, matches)) return O.some("CLAUDE_PROJECT_DIR")
  if (A.some(git, matches) || prepare(args)) return O.some("GIT_EXEC_PATH")
  if (args.length === 5 && same(A.take(args, 3), ["ci", "pre-push", "--"])) return O.some("BEEP_GIT_PRE_PUSH")
  return O.none()
}
