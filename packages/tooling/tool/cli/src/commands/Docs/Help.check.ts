/**
 * The help law of `docs check`: `beep`'s own help, read in its own process, and the app's and the ontology's, each
 * printed by the CLI's `help-tree` command, hold a description for every command, flag and argument and an example
 * for every command. `beep` starts the other two and never imports them
 * (explorations/ideal-architecture/decisions/2026-12-03-a-clis-help-is-read-through-a-shared-package.md).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import type * as Command from "effect/cli/Command"

import { HelpTree, gapSentence } from "@beep/cli-help/HelpTree"
import { gapsOf, helpTreeOf } from "@beep/cli-help/Walk"

import { RepoError } from "../../Cli.errors.ts"
import { door } from "../../Door.data.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { forwardTargets } from "../Forward/Forward.data.ts"
import { Forwarded } from "../Forward/Forward.schema.ts"
import { HelpFinding } from "./Help.schema.ts"

/** A tree as the JSON `help-tree` prints. */
const json = S.fromJsonString(HelpTree)

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const helpSentence: (finding: HelpFinding) => Line = HelpFinding.match({
  Lacks: ({ gap }) => err(`docs:check FAIL  ${gapSentence(gap)}`),
  Whole: ({ clis, commands }) =>
    out(`docs:check OK  the help of ${clis} CLIs is whole: ${commands} commands, each described with an example`)
})

/**
 * The findings of some trees: each gap, or, with none, that they are whole.
 *
 * @param trees - The CLIs' help.
 * @returns The findings.
 * @category rules
 */
export const helpFindings = (trees: ReadonlyArray<HelpTree>): ReadonlyArray<HelpFinding> => {
  const gaps = A.flatMap(trees, gapsOf)
  return A.isReadonlyArrayNonEmpty(gaps)
    ? A.map(gaps, (gap) => HelpFinding.cases.Lacks.make({ gap }))
    : [
        HelpFinding.cases.Whole.make({
          clis: trees.length,
          commands: A.reduce(trees, 0, (sum, tree) => sum + tree.commands.length)
        })
      ]
}

/** A forwarded CLI's tree, as its `help-tree` command prints it from its package's folder. */
const forwardedTree = Effect.fn("Help.forwardedTree")(function* (
  cli: Forwarded
): Effect.fn.Return<HelpTree, RepoError, Repo> {
  const repo = yield* Repo
  const target = forwardTargets[cli]
  const folder = repo.join(repo.root, target.folder)
  const answer = yield* repo.run("bun", [target.entry, "help-tree"], { cwd: folder })
  if (answer.code !== 0)
    return yield* RepoError.make({
      path: `${target.folder}/${target.entry}`,
      message: `${target.folder}/${target.entry} help-tree ended with ${answer.code}: ${answer.stderr}`
    })
  return yield* S.decodeEffect(json)(answer.stdout).pipe(
    Effect.mapError((cause) =>
      RepoError.make({
        path: `${target.folder}/${target.entry}`,
        message: `${target.folder}/${target.entry} help-tree printed no help tree: ${cause.message}`
      })
    )
  )
})

/**
 * The help of the three CLIs: `beep`'s from its root, then each forwarded CLI's.
 *
 * @param root - `beep`'s root command.
 * @returns The trees.
 * @category rules
 */
export const helpTrees = Effect.fn("Help.trees")(function* (
  root: Command.Command.Any
): Effect.fn.Return<ReadonlyArray<HelpTree>, RepoError, Repo> {
  const forwarded = yield* Effect.forEach(Forwarded.literals, forwardedTree, { concurrency: "unbounded" })
  return A.prepend(forwarded, helpTreeOf({ root, door }))
})

/**
 * The help law: the three CLIs' help, and what it lacks.
 *
 * @param root - `beep`'s root command.
 * @returns The findings.
 * @category rules
 */
export const help = (root: Command.Command.Any): Effect.Effect<ReadonlyArray<HelpFinding>, RepoError, Repo> =>
  Effect.map(helpTrees(root), helpFindings).pipe(Effect.withSpan("Help.check"))
