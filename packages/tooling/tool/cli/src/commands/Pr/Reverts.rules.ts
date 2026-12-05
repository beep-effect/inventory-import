/**
 * The revert guard's rule, pure: a file the branch changes is put back when its copy at the head is one the base had
 * before a recent change, and not the base's own copy (goals/merge-conflicts; pull request 263).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { FileHistory } from "./Reverts.schema.ts"
import { RevertedFile } from "./Reverts.schema.ts"

/**
 * Each file whose head copy is the copy before one of the base's recent changes to it, with the newest such change.
 *
 * **Example** (Identifying the base commit whose previous blob the branch restores)
 *
 * ```ts
 * import * as A from "effect/Array"
import * as O from "effect/Option"
import { EarlierCopy, FileHistory } from "./Reverts.schema.ts"
 * import { revertedFiles } from "./Reverts.rules.ts"
 *
 * const earlier = EarlierCopy.make({ commit: "c", subject: "Change wording", before: "x" })
 * const history = FileHistory.make({ file: "a.md", head: O.some("x"), base: O.some("y"), earlier: [earlier] })
 * A.map(revertedFiles([history]), (entry) => [entry.file, entry.commit, entry.subject]) // => [["a.md", "c", "Change wording"]]
 * ```
 *
 * @category getters
 */
export const revertedFiles = (histories: ReadonlyArray<FileHistory>): ReadonlyArray<RevertedFile> =>
  A.flatMap(histories, (history) =>
    Eq.equals(history.head, history.base)
      ? []
      : O.toArray(
          O.map(
            A.findFirst(history.earlier, (copy) => O.exists(history.head, (head) => head === copy.before)),
            (copy) => RevertedFile.make({ file: history.file, commit: copy.commit, subject: copy.subject })
          )
        )
  )

/**
 * The refusal `pr open` gives for the files a branch puts back, each with the change it undoes and what to do.
 *
 * @category formatting
 */
export const revertedMessage = (input: {
  readonly base: string
  readonly reverted: ReadonlyArray<RevertedFile>
}): string =>
  A.join(
    [
      `pr open: merging this branch would undo changes ${input.base} already has: it holds ${A.length(input.reverted)} file${A.length(input.reverted) === 1 ? "" : "s"} as ${A.length(input.reverted) === 1 ? "it was" : "they were"} before them.`,
      ...A.map(
        input.reverted,
        (file) => `  ${file.file}: as before ${Str.slice(0, 12)(file.commit)} (${file.subject})`
      ),
      `Take ${input.base}'s copy of each (\`git checkout ${input.base} -- <file>\`) and make the branch's own change again; a branch that moves onto a newer ${input.base} merges or rebases, never \`git reset --soft\` and \`git add -A\`. A pull request that undoes them on purpose passes --revert.`
    ],
    "\n"
  )
