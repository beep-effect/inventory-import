/**
 * The errors of `@beep/git`: the three kinds a command failure takes, a truncated run's message, and each error's
 * identifier under the package's own name.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertTrue, assertUndefined, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as S from "effect/Schema"

import {
  DirtyWorktreeError,
  GitCommandError,
  GitCommandErrorKind,
  MergeConflictError,
  NonFastForwardError,
  NotARepositoryError,
  NotStubbedError,
  UnknownRefError
} from "@beep/git/GitError"

/** Each error of the package, with the name its identifier carries. */
const errors: ReadonlyArray<{ readonly name: string; readonly schema: S.Constraint }> = A.make(
  { name: "GitCommandError", schema: GitCommandError },
  { name: "NotARepositoryError", schema: NotARepositoryError },
  { name: "UnknownRefError", schema: UnknownRefError },
  { name: "NonFastForwardError", schema: NonFastForwardError },
  { name: "MergeConflictError", schema: MergeConflictError },
  { name: "DirtyWorktreeError", schema: DirtyWorktreeError },
  { name: "NotStubbedError", schema: NotStubbedError }
)

describe("GitCommandError.kind", () => {
  it("admits the three kinds and renders a truncated detail verbatim", () => {
    const admitted = A.map(["Refused", "Failed", "Truncated", "TooLarge"], GitCommandErrorKind.is)
    deepStrictEqual(admitted, [true, true, true, false])
    const truncated = GitCommandError.make({
      kind: GitCommandErrorKind.Enum.Truncated,
      args: ["show", "HEAD:big.txt"],
      cwd: "/repo",
      stderr: "",
      detail: "stdout exceeded the 65536 byte output limit (maxOutputBytes)"
    })
    assertTrue(GitCommandErrorKind.is.Truncated(truncated.kind))
    assertUndefined(truncated.exitCode)
    strictEqual(
      truncated.message,
      "git show HEAD:big.txt in /repo: stdout exceeded the 65536 byte output limit (maxOutputBytes)"
    )
  })
})

describe("errors under the package's name", () => {
  it.each(errors)("$name carries the identifier @beep/git/$name", ({ name, schema }) => {
    strictEqual(S.resolveAnnotations(schema)?.identifier, `@beep/git/${name}`)
  })
})
