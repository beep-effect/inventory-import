/**
 * A deleted resource, a resource still present and an unreadable provider have different teardown outcomes.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"

import { CommandFailed } from "../src/Cli.errors.ts"
import { confirmTrialRemoval } from "../src/commands/Auth/TrialRemoval.task.ts"

it.effect(
  "accepts only the matching absence or the provider's generic not-found answer",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const input = { resource: "site", absentTag: "WorkerNotFound" }
    for (const tag of ["WorkerNotFound", "NotFound"]) {
      const result = yield* Effect.result(confirmTrialRemoval({ ...input, read: Effect.fail({ _tag: tag }) }))
      expect(result).toEqual(Result.succeed(undefined))
    }
    for (const tag of ["Forbidden", "Unauthorized", "DatabaseNotFound", "ServiceUnavailable"]) {
      const result = yield* Effect.result(confirmTrialRemoval({ ...input, read: Effect.fail({ _tag: tag }) }))
      expect(result).toEqual(Result.fail(CommandFailed.make({ message: "Could not verify removal of site." })))
    }
    const present = yield* Effect.result(confirmTrialRemoval({ ...input, read: Effect.succeed({}) }))
    expect(present).toEqual(Result.fail(CommandFailed.make({ message: "Still present: site." })))
  })
)
