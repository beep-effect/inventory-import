import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import type * as S from "effect/Schema"

import type { GitHubError } from "@beep/github/GitHubError"
import { Repo } from "@beep/github/Repo"
import type { RepositorySecurityShape } from "@beep/github/RepositorySecurity"
import { RepositorySecurity } from "@beep/github/RepositorySecurity"

import { REPO } from "./support/harness.ts"
import { unstubbedMessage } from "./support/services.ts"

/** How reading an unstubbed member's defect can fail: the member did not die, or its defect carried no message. */
type Unstubbed = Exit.Exit<void | boolean, GitHubError> | S.SchemaError

const unstubbedMessages = Effect.fnUntraced(function* (
  stub: RepositorySecurityShape
): Effect.fn.Return<ReadonlyArray<string>, Unstubbed> {
  const setVulnerabilityAlerts = yield* unstubbedMessage(stub.setVulnerabilityAlerts(true))
  const setAutomatedSecurityFixes = yield* unstubbedMessage(stub.setAutomatedSecurityFixes(false))
  const setPrivateVulnerabilityReporting = yield* unstubbedMessage(stub.setPrivateVulnerabilityReporting(true))
  const vulnerabilityAlerts = yield* unstubbedMessage(stub.vulnerabilityAlerts)
  const automatedSecurityFixes = yield* unstubbedMessage(stub.automatedSecurityFixes)
  const privateVulnerabilityReporting = yield* unstubbedMessage(stub.privateVulnerabilityReporting)
  return [
    setVulnerabilityAlerts,
    setAutomatedSecurityFixes,
    setPrivateVulnerabilityReporting,
    vulnerabilityAlerts,
    automatedSecurityFixes,
    privateVulnerabilityReporting
  ]
})

const UNSTUBBED = A.map(
  [
    "setVulnerabilityAlerts",
    "setAutomatedSecurityFixes",
    "setPrivateVulnerabilityReporting",
    "vulnerabilityAlerts",
    "automatedSecurityFixes",
    "privateVulnerabilityReporting"
  ],
  (member) => `RepositorySecurity.makeTest: ${member}() was called but not stubbed — pass an override.`
)

describe("RepositorySecurity test doubles", () => {
  it.layer(Layer.mergeAll(RepositorySecurity.layerTest(), Repo.layer(REPO)), { timeout: "30 seconds" })((it) => {
    it.effect(
      "unstubbed setters and reads die naming themselves, only when run",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, RepositorySecurity> {
        const layered = yield* RepositorySecurity
        const fromLayer = yield* unstubbedMessages(layered)
        assert.deepStrictEqual(fromLayer, UNSTUBBED)
        const direct = yield* unstubbedMessages(RepositorySecurity.makeTest())
        assert.deepStrictEqual(direct, UNSTUBBED)
      })
    )
  })

  const calls: Array<readonly [string, boolean]> = []
  it.layer(
    Layer.mergeAll(
      RepositorySecurity.layerTest({
        vulnerabilityAlerts: Effect.succeed(true),
        automatedSecurityFixes: Effect.succeed(false),
        privateVulnerabilityReporting: Effect.succeed(true),
        setVulnerabilityAlerts: (enabled) =>
          Effect.sync(() => {
            calls.push(["alerts", enabled])
          }),
        setAutomatedSecurityFixes: (enabled) =>
          Effect.sync(() => {
            calls.push(["fixes", enabled])
          }),
        setPrivateVulnerabilityReporting: (enabled) =>
          Effect.sync(() => {
            calls.push(["reporting", enabled])
          })
      }),
      Repo.layer(REPO)
    ),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "all six overrides keep their values and setter arguments",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, RepositorySecurity | Repo> {
        const service = yield* RepositorySecurity
        const start = A.length(calls)
        const vulnerabilityAlerts = yield* service.vulnerabilityAlerts
        assert.isTrue(vulnerabilityAlerts)
        const automatedSecurityFixes = yield* service.automatedSecurityFixes
        assert.isFalse(automatedSecurityFixes)
        const privateVulnerabilityReporting = yield* service.privateVulnerabilityReporting
        assert.isTrue(privateVulnerabilityReporting)
        const setVulnerabilityAlerts = yield* service.setVulnerabilityAlerts(false)
        assert.isUndefined(setVulnerabilityAlerts)
        const setAutomatedSecurityFixes = yield* service.setAutomatedSecurityFixes(true)
        assert.isUndefined(setAutomatedSecurityFixes)
        const setPrivateVulnerabilityReporting = yield* service.setPrivateVulnerabilityReporting(false)
        assert.isUndefined(setPrivateVulnerabilityReporting)
        assert.deepStrictEqual(A.drop(calls, start), [
          ["alerts", false],
          ["fixes", true],
          ["reporting", false]
        ])
      })
    )
  })
})
