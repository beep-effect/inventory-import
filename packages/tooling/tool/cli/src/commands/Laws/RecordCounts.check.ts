/**
 * Maintained dictionaries use the key count provided by Effect Record.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as Result from "effect/Result"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { hashedKitFiles } from "./internal/kit.ts"
import { committedFiles } from "./internal/listed.ts"
import { readsRecordCounts, scanRecordCounts } from "./internal/recordCountsCode.ts"

/**
 * Report proven key counts in the selected TypeScript sources.
 *
 * @category programs
 */
export const recordCounts = Effect.fn("RecordCounts.check")(function* (
  only: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
  const repo = yield* Repo
  const asked = HashSet.fromIterable(A.map(only, (file) => repo.relative(repo.resolve(repo.cwd, file), repo.root)))
  const listed = yield* committedFiles(
    (file) => readsRecordCounts(file) && (HashSet.size(asked) === 0 || HashSet.has(asked, file))
  )
  if (Result.isFailure(listed)) {
    return [err(`record-counts:check FAIL  Git could not list the files: ${listed.failure}`)]
  }
  const vendored = yield* hashedKitFiles()
  const issues = scanRecordCounts({ root: repo.root, files: listed.success, excluded: HashSet.fromIterable(vendored) })
  return A.match(issues, {
    onEmpty: () => [out("record-counts:check OK  use Effect Record to count dictionary keys")],
    onNonEmpty: (found) => [
      err("record-counts:check FAIL  use Effect Record to count dictionary keys"),
      ...A.map(found, ({ file, line, message }) => err(`${file}:${line}  ${message}`))
    ]
  })
})
