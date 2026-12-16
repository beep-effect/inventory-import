/**
 * Which command lines the installed agent and Git hooks start. Only these calls
 * need to look for a shared program. The edit hook selects its own batch handler.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

const agent = [
  ["hook", "bash"],
  ["hook", "ask"],
  ["hook", "schema-idiom"],
  ["hook", "redact"],
  ["laws", "scripts-hook"]
]

const git = [
  ["lint", "fix", "--staged"],
  ["deps", "lockfile", "--staged"],
  ["conflicts", "regenerate"],
  ["commits", "prepare"],
  ["leftovers", "folders", "--hook", "--remove"],
  ["lint", "boundaries", "sync"]
]

/**
 * The launcher variable to look for before loading a hook. Git's publication
 * runner has its own marker and supplies the remote and URL after the separator.
 *
 * @category converting
 */
export const hookEnvironment = (args: ReadonlyArray<string>): O.Option<string> => {
  const starts = (prefix: ReadonlyArray<string>) =>
    A.every(prefix, (word, index) => O.contains(A.get(args, index), word))
  if (A.some(agent, starts)) return O.some("CLAUDE_PROJECT_DIR")
  if (A.some(git, starts)) return O.some("GIT_EXEC_PATH")
  if (starts(["ci", "pre-push", "--"])) return O.some("BEEP_GIT_PRE_PUSH")
  return O.none()
}
