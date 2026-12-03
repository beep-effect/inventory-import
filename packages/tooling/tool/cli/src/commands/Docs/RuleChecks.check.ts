/**
 * The part of `docs check` that holds every numbered rule of a standard to its one closing line: each heading `XX-N`
 * of a file of `docs/standards/` ends with `Check: \`<command>\``, the command that holds the rule, or with
 * `Judged: <who>`, who judges it, and a `Check:` names a script of the root's `package.json` (after `bun run beep`, a
 * command of its help). A standard without numbered rules is not read
 * (explorations/ideal-architecture/decisions/2026-12-03-every-numbered-rule-ends-with-its-check-or-who-judges-it.md).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Order from "effect/Order"
import * as Str from "effect/String"

import type { HelpTree } from "@beep/cli-help/HelpTree"

import type { RepoError } from "../../Cli.errors.ts"
import { Manifest } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import { knownCommandsOf, ruleChecksOf } from "./RuleChecks.rules.ts"
import type { RuleChecksFinding } from "./RuleChecks.schema.ts"

/** The folder of the standards, from the repository's root. */
export const standardsFolder = "docs/standards"

/**
 * Every numbered rule of `docs/standards/` against its closing line, and each command a `Check:` names against the
 * root's scripts and `beep`'s help.
 *
 * @param options.tree - `beep`'s help, read from its root command.
 * @returns The findings.
 * @category rules
 */
export const ruleChecks = Effect.fn("RuleChecks.check")(function* (options: {
  readonly tree: HelpTree
}): Effect.fn.Return<ReadonlyArray<RuleChecksFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const manifest = yield* repo.json(Manifest)(repo.join(repo.root, "package.json"))
  const under = yield* repo.files(repo.join(repo.root, standardsFolder))
  const files = A.sort(
    A.filter(
      A.map(under, (file) => repo.relative(file, repo.root)),
      Str.endsWith(".md")
    ),
    Order.String
  )
  const standards = yield* Effect.forEach(
    files,
    (file) => Effect.map(repo.text(repo.join(repo.root, file)), (text) => ({ file, text })),
    { concurrency: 1 }
  )
  return ruleChecksOf({
    standards,
    known: knownCommandsOf({ scripts: manifest.scripts, commands: options.tree.commands })
  })
})
