/**
 * The revert guard's reading of git: each file the branch modifies since its merge base with the base, its blobs at
 * the head and the merge base, and the copies before the base's last changes to it, through one `git cat-file` batch
 * a file. `pr open` refuses with `revertedMessage` when `revertedFiles` finds one (goals/merge-conflicts).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { readLine } from "../../Text.schema.ts"
import { revertedFiles } from "./Reverts.rules.ts"
import type { RevertedFile } from "./Reverts.schema.ts"
import { EarlierCopy, FileHistory } from "./Reverts.schema.ts"

/** How many of the base's changes to a file are read back: enough for the day's merges, few enough to stay quick. */
export const RECENT_CHANGES = 20

const git = Effect.fn("Reverts.git")(function* (call: {
  readonly step: string
  readonly args: ReadonlyArray<string>
  readonly stdin?: string
}): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", call.args, { stdin: call.stdin ?? "" })
  if (answer.code !== 0) {
    const said = yield* readLine(answer.stderr)
    return yield* RepoError.make({ path: "git", message: `${call.step}: git said ${said}` })
  }
  return answer.stdout
})

const linesOf = (text: string): ReadonlyArray<string> => A.filter(Str.split("\n")(text), Str.isNonEmpty)

/** One file's history: its recent changes on the base, then every blob it needs in one batch. */
const historyOf = Effect.fn("Reverts.historyOf")(function* (input: {
  readonly mergeBase: string
  readonly file: string
}): Effect.fn.Return<FileHistory, RepoError, Repo> {
  const log = yield* git({
    step: `Reading the base's changes to ${input.file}`,
    args: ["log", "--first-parent", `-n${RECENT_CHANGES}`, "--format=%H%x09%s", input.mergeBase, "--", input.file]
  })
  const changes = A.map(linesOf(log), (line) => {
    const tab = O.getOrElse(Str.indexOf("\t")(line), () => Str.length(line))
    return { commit: Str.slice(0, tab)(line), subject: Str.slice(tab + 1)(line) }
  })
  const specs = A.appendAll(
    [`HEAD:${input.file}`, `${input.mergeBase}:${input.file}`],
    A.map(changes, (change) => `${change.commit}^:${input.file}`)
  )
  const batch = yield* git({
    step: `Reading the copies of ${input.file}`,
    args: ["cat-file", "--batch-check=%(objectname)"],
    stdin: `${A.join(specs, "\n")}\n`
  })
  // One line a spec, in order: a blob, or "<spec> missing" where the file was not there.
  const blobs = Str.split("\n")(batch)
  const blob = (at: number): string => O.getOrElse(A.get(blobs, at), () => "")
  return FileHistory.make({
    file: input.file,
    head: blob(0),
    base: blob(1),
    earlier: A.flatMap(changes, (change, index) => {
      const before = blob(index + 2)
      return Str.endsWith(" missing")(before) || Str.isEmpty(before)
        ? []
        : [EarlierCopy.make({ commit: change.commit, subject: change.subject, before })]
    })
  })
})

/**
 * The files the branch at HEAD puts back to a copy `base` had before a change it already has.
 *
 * @category tasks
 */
export const revertedOnto = Effect.fn("Reverts.revertedOnto")(function* (
  base: string
): Effect.fn.Return<ReadonlyArray<RevertedFile>, RepoError, Repo> {
  const found = yield* git({ step: `Finding where HEAD left ${base}`, args: ["merge-base", "HEAD", base] })
  const mergeBase = yield* readLine(found)
  const changed = yield* git({
    step: `Listing the files HEAD changes since ${base}`,
    args: ["diff", "--name-only", "--diff-filter=M", mergeBase, "HEAD"]
  })
  const histories = yield* Effect.forEach(linesOf(changed), (file) => historyOf({ mergeBase, file }), {
    concurrency: 4
  })
  return revertedFiles(histories)
})
