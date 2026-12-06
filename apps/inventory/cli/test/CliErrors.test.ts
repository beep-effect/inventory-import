/**
 * CLI error translations preserve their source operation and format diagnostic paths.
 *
 * @packageDocumentation
 */

import { fileURLToPath } from "node:url"

import { expect, it } from "@effect/vitest"
import { assertSuccess } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as PlatformError from "effect/PlatformError"

import { CommandFailed } from "../src/Cli.errors.ts"

it.effect(
  "reports the failed removal with repository-relative paths in either call form",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const path = fileURLToPath(new URL("../../../../.wrangler/state", import.meta.url))
    const cause = PlatformError.badArgument({
      module: "FileSystem",
      method: "remove",
      description: `denied at ${path}`
    })
    const operation = Effect.fail(cause)
    const fromPipe = yield* operation.pipe(CommandFailed.mapRemoveError(path), Effect.flip)
    const dataFirst = yield* CommandFailed.mapRemoveError(operation, path).pipe(Effect.flip)
    expect(fromPipe).toBeInstanceOf(CommandFailed)
    expect(fromPipe.message).toBe(
      "./.wrangler/state could not be removed: FileSystem.remove: denied at ./.wrangler/state"
    )
    expect(dataFirst).toEqual(fromPipe)
    const success = yield* Effect.succeed("removed").pipe(CommandFailed.mapRemoveError(path), Effect.result)
    assertSuccess(success, "removed")
  })
)
