/**
 * Reads the raw carrier an engine function throws, for the tests of the scanner and the parser.
 *
 * @packageDocumentation
 */

import { assert } from "@effect/vitest"
import * as Result from "effect/Result"

import type { TomlErrorCodeRaw } from "../../src/internal/diagnostics.ts"
import { RawTomlError } from "../../src/internal/diagnostics.ts"
import { GuardExceeded } from "../../src/internal/limits.ts"

/**
 * Runs an engine function and returns the RawTomlError it throws, failing the test on anything else.
 *
 * @category getters
 */
export const rawFailure = (run: () => unknown): RawTomlError =>
  Result.match(Result.try(run), {
    onFailure: (error) => (RawTomlError.is(error) ? error : assert.fail(`expected RawTomlError, got ${String(error)}`)),
    onSuccess: () => assert.fail("expected RawTomlError, but nothing was thrown")
  })

/**
 * Runs an engine function and returns the GuardExceeded it throws, failing the test on anything else.
 *
 * @category getters
 */
export const guardFailure = (run: () => unknown): GuardExceeded =>
  Result.match(Result.try(run), {
    onFailure: (error) =>
      GuardExceeded.is(error) ? error : assert.fail(`expected GuardExceeded, got ${String(error)}`),
    onSuccess: () => assert.fail("expected GuardExceeded, but nothing was thrown")
  })

/**
 * Expects an engine function to throw a RawTomlError with the given code.
 *
 * @category predicates
 */
export const assertRawError = (expected: { readonly run: () => unknown; readonly code: TomlErrorCodeRaw }): void => {
  assert.strictEqual(rawFailure(expected.run).diagnostic.code, expected.code)
}

/**
 * Expects an engine function to throw a RawTomlError with the given code at the given offset.
 *
 * @category predicates
 */
export const assertRawErrorAt = (expected: {
  readonly run: () => unknown
  readonly code: TomlErrorCodeRaw
  readonly offset: number
}): void => {
  const error = rawFailure(expected.run)
  assert.strictEqual(error.diagnostic.code, expected.code)
  assert.strictEqual(error.diagnostic.offset, expected.offset)
}
