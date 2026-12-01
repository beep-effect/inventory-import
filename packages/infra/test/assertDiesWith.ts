/**
 * The assertion the infra tests share for a stopped stack: its exit died with one defect, the refusal itself.
 *
 * @packageDocumentation
 */

import { expect } from "@effect/vitest"
import { assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"

/**
 * The exit stopped with this one defect. The plan's span annotates the defect with its trace, so the defect is read
 * and not the whole cause.
 */
export const assertDiesWith: {
  (defect: unknown): (exit: Exit.Exit<unknown, unknown>) => void
  (exit: Exit.Exit<unknown, unknown>, defect: unknown): void
} = dual(2, (exit: Exit.Exit<unknown, unknown>, defect: unknown): void => {
  assertTrue(Exit.isFailure(exit))
  expect(exit.cause.reasons).toHaveLength(1)
  assertSuccess(Exit.findDefect(exit), defect)
})
