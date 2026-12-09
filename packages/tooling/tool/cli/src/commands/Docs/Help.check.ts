/**
 * The help law of `docs check`: `beep`'s own help, read in its own process, and the app's and the ontology's, each
 * printed by the CLI's `help-tree` command, hold a description for every command, flag and argument and an example
 * for every command. `beep` starts the other two and never imports them: a CLI's help is read through a shared
 * package.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import type * as Command from "effect/cli/Command"

import { HelpGap, HelpTree } from "@beep/cli-help/HelpTree"
import { gapsOf, helpTreeOf } from "@beep/cli-help/Walk"
import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { door } from "../../Door.data.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { lawPackageDir } from "../../Turbo.schema.ts"
import { forwardTargets } from "../Forward/Forward.data.ts"
import { Forwarded } from "../Forward/Forward.schema.ts"
import { LineTarget } from "./CommandsPage.schema.ts"
import { HelpFinding } from "./Help.schema.ts"

/** A tree as the JSON `help-tree` prints. */
const json = S.fromJsonString(HelpTree).pipe(
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

/**
 * The line each finding prints.
 *
 * @category formatting
 */
export const helpSentence: (finding: HelpFinding) => Line = HelpFinding.match({
  Lacks: ({ gap }) => err(`docs:check FAIL  ${HelpGap.gapSentence(gap)}`),
  Whole: ({ clis, commands }) =>
    out(`docs:check OK  the help of ${clis} CLIs is whole: ${commands} commands, each described with an example`)
})

/**
 * The findings of some trees: each gap, or, with none, that they are whole.
 *
 * **Details**
 *
 * `trees` — The CLIs' help.
 *
 * Returns the findings.
 *
 *
 * @category getters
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
  return yield* json.decodeEffect(answer.stdout).pipe(
    Effect.mapError((cause) =>
      RepoError.make({
        path: `${target.folder}/${target.entry}`,
        message: `${target.folder}/${target.entry} help-tree printed no help tree: ${cause.message}`
      })
    )
  )
})

/**
 * The three CLIs, each with its entry and its help: `beep`'s from its root, then each forwarded CLI's.
 *
 * **Details**
 *
 * `root` — `beep`'s root command.
 *
 * Returns the CLIs.
 *
 *
 * @category programs
 */
export const helpTargets = Effect.fn("Help.targets")(function* (
  root: Command.Command.Any
): Effect.fn.Return<ReadonlyArray<LineTarget>, RepoError, Repo> {
  const forwarded = yield* Effect.forEach(
    Forwarded.literals,
    (cli) =>
      Effect.map(forwardedTree(cli), (tree) =>
        LineTarget.make({ entry: `${forwardTargets[cli].folder}/${forwardTargets[cli].entry}`, bins: [], tree })
      ),
    { concurrency: "unbounded" }
  )
  return A.prepend(
    forwarded,
    LineTarget.make({ entry: `${lawPackageDir}/src/bin.main.ts`, bins: ["beep-cli"], tree: helpTreeOf({ root, door }) })
  )
})
