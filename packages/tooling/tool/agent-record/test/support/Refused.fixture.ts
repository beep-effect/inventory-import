/**
 * An invented list of erased sessions, and a stand-in for the `op` command that answers with it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { StoredHarness } from "@beep/agent-record-model/Common"

import type { RefusedSession } from "../../src/RefusedSessions.schema.ts"
import { RefusedSessions } from "../../src/RefusedSessions.schema.ts"
import { effectfulSpawner } from "./Processes.fixture.ts"

/** Where the invented list is said to be. */
export const listReference = "op://Invented/refused/list"

/** One invented session on a list, sent by `example` from `one` unless the test names another machine. */
export const refusedSession = (input: {
  readonly sessionId: string
  readonly harness?: StoredHarness.Encoded
  readonly machine?: string
}): RefusedSession.Encoded => ({
  harness: input.harness ?? "ClaudeCode",
  sender: { person: "example", machine: input.machine ?? "one" },
  sessionId: input.sessionId,
  refusedAt: "2031-01-01T00:00:00.000Z"
})

/** A list with the sessions given, and one hold when the test names its end. */
export const refusedList = (input: {
  readonly entries: ReadonlyArray<RefusedSession.Encoded>
  readonly heldUntil?: string
}) =>
  S.decodeEffect(RefusedSessions)({
    writtenAt: "2031-01-01T00:00:00.000Z",
    holds: input.heldUntil === undefined ? [] : [{ id: "an-erase", until: input.heldUntil }],
    entries: input.entries
  })

/** The same list as the text that its 1Password field holds. */
export const refusedText = (input: Parameters<typeof refusedList>[0]) =>
  refusedList(input).pipe(Effect.flatMap(RefusedSessions.FromJson.encodeEffect), Effect.orDie)

/** The `op` command, which prints what `field` holds and fails when it holds nothing. */
export const listOn = (field: Ref.Ref<O.Option<string>>) =>
  Effect.provideService(
    ChildProcessSpawner.ChildProcessSpawner,
    effectfulSpawner(({ program, args }) =>
      Ref.get(field).pipe(
        Effect.map((held) =>
          program === "op" && Str.startsWith("read")(A.join(args, " ")) && A.contains(args, listReference)
            ? O.map(held, (stdout) => ({ stdout, code: 0 }))
            : O.none()
        )
      )
    )
  )
