/**
 * The assertions the infra tests share for a stopped stack: its exit failed with one refusal, typed where the stage's
 * plan is read, and handed to Alchemy as a `ConfigError` where a stack is declared.
 *
 * @packageDocumentation
 */

import { assertSuccess } from "@effect/vitest/utils"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"

/**
 * The exit failed with this refusal. The plan's span annotates the failure with its trace, so the failure is read and
 * not the whole cause.
 */
export const assertFailsWith: {
  (refusal: unknown): (exit: Exit.Exit<unknown, unknown>) => void
  (exit: Exit.Exit<unknown, unknown>, refusal: unknown): void
} = dual(2, (exit: Exit.Exit<unknown, unknown>, refusal: unknown): void => {
  assertSuccess(Exit.findError(exit), refusal)
})

/**
 * The exit failed with the `ConfigError` Alchemy prints for this refusal: its message whole, the refusal its cause.
 */
export const assertRefusedAsConfig: {
  (refusal: { readonly message: string }): (exit: Exit.Exit<unknown, unknown>) => void
  (exit: Exit.Exit<unknown, unknown>, refusal: { readonly message: string }): void
} = dual(2, (exit: Exit.Exit<unknown, unknown>, refusal: { readonly message: string }): void => {
  assertFailsWith(
    exit,
    new Config.ConfigError(new ConfigProvider.SourceError({ message: refusal.message, cause: refusal }))
  )
})
