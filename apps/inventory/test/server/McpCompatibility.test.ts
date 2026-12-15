/**
 * Run the current trial client against retained replies and challenge the old caller with incompatible envelopes.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import { assertMcpListOk, assertMcpRefused } from "../../cli/src/commands/Auth/TrialOauth.task.ts"
import { answering, sentRequests } from "../../cli/test/support/trialSite.ts"
import { McpListResult, call, checkTool, diagnostic, inventory, oldReply, refusals, trials } from "./supported/mcp.ts"

for (const trial of trials) {
  for (const fixture of ["empty", "prairie", "northline", "revoked", "removed"] as const) {
    const label = `MCP list_items newer caller -> older server ${trial.revision} ${fixture}`
    it.effect(
      label,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
        const input = { origin: "https://trial.example.test", token: "synthetic", id: fixture, what: label }
        const fetch = answering({ answers: [() => oldReply(fixture)] })
        const run =
          fixture === "revoked" || fixture === "removed"
            ? assertMcpRefused({ ...input, expectedMessage: refusals[fixture].message })
            : assertMcpListOk(input)
        const http = yield* Layer.build(
          FetchHttpClient.layer.pipe(Layer.provide(Layer.succeed(FetchHttpClient.Fetch, fetch)))
        )
        yield* run.pipe(Effect.provideContext(http), Effect.orDie)
        const request = yield* A.head(sentRequests(fetch)).pipe(Effect.fromOption, Effect.orDie)
        expect(request.method, label).toBe(inventory.method)
        expect(request.url, label).toBe(input.origin + inventory.path)
        const body = yield* Effect.promise(() => request.json())
        expect(body, label).toEqual(call(fixture))
      })
    )
  }

  it(diagnostic({ revision: trial.revision, fixture: "decoder controls" }), () => {
    const extended = { result: { content: [{ type: "text", text: "[]" }] }, optional: true }
    expect(O.getOrUndefined(McpListResult.decode(extended))).toBeDefined()
    assertNone(McpListResult.decode(extended, { onExcessProperty: "error" }))
    const raw = diagnostic({ revision: trial.revision, fixture: "raw array" })
    expect(() => expect(O.getOrUndefined(McpListResult.decode({ result: [] })), raw).toBeDefined()).toThrow(raw)
    const renamed = diagnostic({ revision: trial.revision, fixture: "renamed tool" })
    expect(() =>
      checkTool({ body: { result: { tools: [{ ...inventory.listed, name: "items" }] } }, label: renamed })
    ).toThrow(renamed)
  })
}
