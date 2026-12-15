/**
 * Run the current trial client against retained replies and challenge the old caller with incompatible envelopes.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import { assertMcpListOk, assertMcpRefused } from "../../cli/src/commands/Auth/TrialOauth.task.ts"
import { answering, sentRequests } from "../../cli/test/support/trialSite.ts"
import { McpListResult, call, inventory, refusals, trials, oldReply, diagnostic, checkTool } from "./supported/mcp.ts"

for (const trial of trials) {
  for (const fixture of ["empty", "prairie", "northline", "revoked", "removed"] as const) {
    const label = `MCP list_items newer caller -> older server ${trial.revision} ${fixture}`
    it.effect(
      label,
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const input = { origin: "https://trial.example.test", token: "synthetic", id: fixture, what: label }
        const fetch = answering({ answers: [() => oldReply(fixture)] })
        const run =
          fixture === "revoked" || fixture === "removed"
            ? assertMcpRefused({ ...input, expectedMessage: refusals[fixture].message })
            : assertMcpListOk(input)
        yield* run.pipe(
          Effect.provide(FetchHttpClient.layer),
          Effect.provideService(FetchHttpClient.Fetch, fetch),
          Effect.orDie
        )
        const request = yield* A.head(sentRequests(fetch)).pipe(Effect.fromOption, Effect.orDie)
        expect(request.method, label).toBe(inventory.method)
        expect(request.url, label).toBe(input.origin + inventory.path)
        expect(yield* Effect.promise(() => request.json()), label).toEqual(call(fixture))
      })
    )
  }

  it(diagnostic(trial.revision, "decoder controls"), () => {
    const extended = { result: { content: [{ type: "text", text: "[]" }] }, optional: true }
    expect(O.isSome(McpListResult.decode(extended))).toBe(true)
    expect(O.isNone(McpListResult.decode(extended, { onExcessProperty: "error" }))).toBe(true)
    const raw = diagnostic(trial.revision, "raw array")
    expect(() => expect(O.isSome(McpListResult.decode({ result: [] })), raw).toBe(true)).toThrow(raw)
    const renamed = diagnostic(trial.revision, "renamed tool")
    expect(() => checkTool({ result: { tools: [{ ...inventory.listed, name: "items" }] } }, renamed)).toThrow(renamed)
  })
}
