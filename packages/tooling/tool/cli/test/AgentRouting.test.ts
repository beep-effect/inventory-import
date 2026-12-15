/**
 * Synthetic capability snapshots exercise selection without launching a model.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import type { LaunchCapability } from "@beep/agent-record-model/AgentRouting"
import {
  astra,
  domainDispatch,
  fable,
  isolatedLaunch,
  neon,
  opus,
  selectLaunch
} from "@beep/agent-record-model/AgentRouting"

const account = (provider: string) => ({
  provider,
  plan: provider,
  remaining: 40,
  reset: O.none<number>(),
  stale: false,
  credit: false
})
const first = { ...account("codex_gmail"), ...astra }
const other = { ...account("codex_gmail_2"), ...astra, remaining: 80 }
const efficient = { ...account("antigravity"), ...neon }
const native = { ...account("claude_gmail"), ...fable }
const last = { ...account("claude_gmail"), ...opus }
const credit = { ...account("credits_pm"), ...fable, driver: "grokc", credit: true }
const capabilities = [last, native, efficient, first, other, credit]
const general = { efficiency: false, capabilities }
const limited = (route: LaunchCapability) => ({ ...route, remaining: 0, reset: O.some(400) })

describe("new launches", () => {
  it("starts a broken CI assertion on Astra and mixed correctness plus back-pressure on Neon", () => {
    expect(selectLaunch(general)).toEqual(
      Result.succeed({ ...other, model: "gpt-6.3-astra", option: "reasoningEffort=medium" })
    )
    expect(selectLaunch({ ...general, efficiency: true })).toEqual(
      Result.succeed({ ...efficient, model: "gemini-pro-orchestrator-neon", option: "" })
    )
  })
  it("skips absent or limited Neon, bad efforts and exhausted plans", () => {
    expect(selectLaunch({ efficiency: true, capabilities: [first] })).toEqual(Result.succeed(first))
    expect(selectLaunch({ efficiency: true, capabilities: [limited(efficient), first] })).toEqual(Result.succeed(first))
    expect(
      selectLaunch({ efficiency: false, capabilities: [{ ...first, option: "effort=medium" }, limited(native), last] })
    ).toEqual(Result.succeed({ ...last, option: "effort=high" }))
  })
  it("uses compatible credits last and never maps 6.2 onto Astra", () => {
    expect(selectLaunch({ efficiency: false, capabilities: [credit, last] })).toEqual(Result.succeed(last))
    expect(selectLaunch({ efficiency: false, capabilities: [limited(last), credit] })).toEqual(Result.succeed(credit))
    expect(
      selectLaunch({
        efficiency: false,
        capabilities: [
          { ...credit, driver: "claudeAgent" },
          { ...first, credit: true, driver: "grokx", model: "gpt-6.2-sol" }
        ]
      })
    ).toEqual(Result.fail("No compatible launch route."))
    expect(isolatedLaunch([credit, first, efficient])).toEqual(Result.fail("No compatible launch route."))
  })
  it("keeps pins on their plan, skips duplicate aliases, and repeats only mapped tiers on credits", () => {
    const alias = { ...first, provider: "codex", remaining: 10 }
    const paid = { ...other, provider: "openai_credits_gmail_2", driver: "grokx", credit: true }
    const unsupported = { ...efficient, credit: true, driver: "grokx" }
    expect(selectLaunch({ ...general, capabilities: [alias, first, paid] })).toEqual(Result.succeed(first))
    expect(selectLaunch({ ...general, capabilities: [alias, first], provider: alias.provider })).toEqual(
      Result.succeed(alias)
    )
    expect(selectLaunch({ efficiency: true, capabilities: [unsupported, credit, paid] })).toEqual(Result.succeed(paid))
    expect(selectLaunch({ ...general, capabilities: [paid, credit], subscriptionOnly: true })).toEqual(
      Result.fail("No compatible launch route.")
    )
    expect(selectLaunch({ ...general, binding: astra.model, capabilities: [limited(first), native] })).toEqual(
      Result.fail("Wait until 400.")
    )
  })
  it("requests verification of stale exhaustion and waits only for the earliest confirmed reset", () => {
    expect(selectLaunch({ efficiency: false, capabilities: [{ ...limited(first), stale: true }, native] })).toEqual(
      Result.fail("Verify stale limit on codex_gmail before continuing.")
    )
    expect(
      selectLaunch({ efficiency: false, capabilities: [limited(first), { ...limited(native), reset: O.some(200) }] })
    ).toEqual(Result.fail("Wait until 200."))
  })
  it("honors pins, exposes conflicts and never retries ordinary errors", () => {
    expect(selectLaunch({ ...general, provider: first.provider })).toEqual(Result.succeed(first))
    expect(selectLaunch({ ...general, model: last.model })).toEqual(Result.succeed(last))
    expect(selectLaunch({ ...general, provider: first.provider, model: last.model })).toEqual(
      Result.fail("No compatible launch route.")
    )
    expect(selectLaunch({ ...general, binding: "gpt-6.2-sol" })).toEqual(
      Result.fail("Binding model gpt-6.2-sol conflicts with the requested launch.")
    )
    expect(selectLaunch({ ...general, ordinaryFailure: "bad assertion" })).toEqual(Result.fail("bad assertion"))
  })
  it("selects before domain dispatch and enters the native agent only on Fable medium", () => {
    expect(domainDispatch(general)).toEqual(Result.succeed({ route: other, native: false }))
    expect(domainDispatch({ ...general, provider: native.provider })).toEqual(
      Result.succeed({ route: { ...native, model: "claude-fable-5-2", option: "effort=medium" }, native: true })
    )
  })
})
