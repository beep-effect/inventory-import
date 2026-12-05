/**
 * `scripts rewrite`: each file it is given read, its mentions of removed root scripts rewritten, and with `--write`
 * the file written. The run is a sweep's codemod: its output alone is the sweep's commit, as the standard on sweeps
 * asks.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { removedScripts } from "./RemovedScripts.data.ts"
import { rewriteMentions } from "./RootScripts.rules.ts"
import { RewriteFinding } from "./RootScripts.schema.ts"

/** One file's mentions, rewritten and written with `write`; none when it has no mention. */
const rewriteFile = Effect.fn("RootScripts.rewriteFile")(function* (input: {
  readonly file: string
  readonly write: boolean
}): Effect.fn.Return<ReadonlyArray<RewriteFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const path = repo.join(repo.root, input.file)
  const rewritten = rewriteMentions({ text: yield* repo.text(path), removed: removedScripts })
  if (rewritten.mentions === 0) return []
  if (!input.write) return [RewriteFinding.cases.Would.make({ file: input.file, mentions: rewritten.mentions })]
  yield* repo.write(path, rewritten.text)
  return [RewriteFinding.cases.Wrote.make({ file: input.file, mentions: rewritten.mentions })]
})

/**
 * The files' mentions of removed root scripts, each made the line that runs its command; written with `write`.
 *
 * **Details**
 *
 * `input` — The files, from the repository's root, and whether to write them.
 *
 * Returns a finding for each file with a mention, or that none had one.
 *
 *
 * @category programs
 */
export const rewriteScripts = Effect.fn("RootScripts.rewrite")(function* (input: {
  readonly files: ReadonlyArray<string>
  readonly write: boolean
}): Effect.fn.Return<ReadonlyArray<RewriteFinding>, RepoError, Repo> {
  const each = yield* Effect.forEach(A.dedupe(input.files), (file) => rewriteFile({ file, write: input.write }), {
    concurrency: 1
  })
  const found = A.flatten(each)
  return A.isReadonlyArrayEmpty(found) ? [RewriteFinding.cases.Clean.make({ files: input.files.length })] : found
})
