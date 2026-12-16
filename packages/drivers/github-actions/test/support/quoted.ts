/**
 * The JSON quoting the suites compare written lines and messages against.
 *
 * @packageDocumentation
 */

import * as Result from "effect/Result"

import { UnknownValue } from "@beep/schema/Wire"

/**
 * A value as JSON text, the way the runner-file writers and the logger quote one; a value JSON cannot hold reads as
 * the encode error's message, so a test that expected text still shows what went wrong.
 *
 * @category getters
 */
export const quoted = (value: unknown): string =>
  UnknownValue.FromJson.encodeResult(value).pipe(
    Result.mapError((error) => error.message),
    Result.merge
  )
