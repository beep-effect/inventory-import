/**
 * The check runner says why a child ended without an exit code: a child stopped by a signal is a `RepoError` naming the
 * child, which the CLI prints, never a platform error it does not render.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { RepoError } from "../src/Cli.errors.ts"
import { checkRun } from "../src/commands/Check/CheckRunner.task.ts"
import { inTree } from "./support/tree.ts"

describe("the check runner", () => {
  it.effect("says a child that a signal stopped ended without an exit code, naming the child", () =>
    inTree(
      {},
      Effect.gen(function* () {
        // A child that exits is CheckRunFailed with its code; one a signal stopped has no code to keep.
        const refused = yield* Effect.flip(checkRun(["sh", "-c", "kill -TERM $$"]))
        assertTrue(S.is(RepoError)(refused), "expected a RepoError, which the CLI prints")
        expect(refused).toMatchObject({
          path: "sh",
          message: expect.stringMatching(/^sh ended without an exit code, stopped by a signal: /)
        })
      })
    )
  )
})
