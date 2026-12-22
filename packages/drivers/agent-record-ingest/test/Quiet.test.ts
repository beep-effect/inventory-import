/**
 * The silence threshold applies independently to every enrolled harness.
 *
 * @see {@link quietOnes} for the silence rule exercised by these cases
 * @packageDocumentation
 */

import { it } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Order from "effect/Order"
import * as S from "effect/Schema"

import { quietOnes } from "../src/internal/quietRules.ts"
import { QuietInput, QuietNotice } from "../src/internal/quietSchema.ts"

it.effect(
  "reports at 48 hours, including never-reporting enrollments",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const person = "octocat"
    const enrolled = "2030-01-01T00:00:00Z"
    const grant = (machine: string) => ({
      issuedAt: enrolled,
      enrollment: { person, machine, repositories: ["example/project"] }
    })
    const receipt = (machine: string) => (receivedAt: string) => ({
      person,
      machine,
      harness: "ClaudeCode",
      receivedAt
    })
    const input = yield* QuietInput.decodeUnknownEffect({
      now: "2030-01-04T00:00:00Z",
      grants: [
        ...A.map(["idle", "old", "fresh", "never", "boundary"], grant),
        { ...grant("idle"), harnesses: ["claude-code", "codex"] }
      ],
      receipts: [
        receipt("idle")("2030-01-03T23:00:00Z"),
        receipt("idle")(enrolled),
        receipt("old")("2030-01-01T23:00:00Z"),
        receipt("fresh")("2030-01-02T01:00:00Z"),
        receipt("boundary")("2030-01-02T00:00:00Z")
      ]
    })
    const quiet = yield* QuietNotice.Collection.encodeEffect(quietOnes(input))
    const expected: ReadonlyArray<QuietNotice.Encoded> = [
      { person, machine: "boundary", harness: "ClaudeCode", since: "2030-01-02T00:00:00.000Z", hasReceipt: true },
      { person, machine: "idle", harness: "Codex", since: "2030-01-01T00:00:00.000Z", hasReceipt: false },
      { person, machine: "never", harness: "ClaudeCode", since: "2030-01-01T00:00:00.000Z", hasReceipt: false },
      { person, machine: "old", harness: "ClaudeCode", since: "2030-01-01T23:00:00.000Z", hasReceipt: true }
    ]
    deepStrictEqual(
      A.sort(
        quiet,
        Order.mapInput(Order.String, (item: QuietNotice.Encoded) => item.machine)
      ),
      expected
    )
  })
)
