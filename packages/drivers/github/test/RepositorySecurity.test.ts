import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"

import { GitHubError } from "@beep/github/GitHubError"
import type { RepositorySecurityShape } from "@beep/github/RepositorySecurity"
import { RepositorySecurity } from "@beep/github/RepositorySecurity"

import type { FixtureRan, FixtureRun } from "./support/services.ts"
import { runOverFixture } from "./support/services.ts"

const run = <A, E>(
  given: Omit<FixtureRun<RepositorySecurity, A, E>, "service" | "paginate">
): Effect.Effect<FixtureRan<A>, E, Scope.Scope> =>
  runOverFixture({ service: RepositorySecurity.layer, paginate: {}, ...given })

/** One toggle of the setter tests: its setter, and the route segment its verb is sent to. */
interface Toggle {
  readonly setter: (security: RepositorySecurityShape) => RepositorySecurityShape["setVulnerabilityAlerts"]
  readonly name: string
  readonly segment: string
}

const TOGGLES: ReadonlyArray<Toggle> = [
  {
    setter: (security) => security.setVulnerabilityAlerts,
    name: "setVulnerabilityAlerts",
    segment: "vulnerability-alerts"
  },
  {
    setter: (security) => security.setAutomatedSecurityFixes,
    name: "setAutomatedSecurityFixes",
    segment: "automated-security-fixes"
  },
  {
    setter: (security) => security.setPrivateVulnerabilityReporting,
    name: "setPrivateVulnerabilityReporting",
    segment: "private-vulnerability-reporting"
  }
]

describe("RepositorySecurity setters", () => {
  for (const toggle of TOGGLES) {
    it.effect(
      `${toggle.name}(true) sends PUT and (false) sends DELETE to /${toggle.segment}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
        const on = yield* run({
          effect: Effect.flatMap(RepositorySecurity, (s) => toggle.setter(s)(true)),
          request: R.singleton(`PUT /repos/{owner}/{repo}/${toggle.segment}`, Result.succeed(""))
        })
        assert.isUndefined(on.value)
        assert.strictEqual(on.requested[0]?.route, `PUT /repos/{owner}/{repo}/${toggle.segment}`)
        assert.deepStrictEqual(
          on.requested[0]?.params,
          { owner: "acme", repo: "widget" },
          "the HTTP verb is the value; there is no body either way"
        )

        const off = yield* run({
          effect: Effect.flatMap(RepositorySecurity, (s) => toggle.setter(s)(false)),
          request: R.singleton(`DELETE /repos/{owner}/{repo}/${toggle.segment}`, Result.succeed(""))
        })
        assert.isUndefined(off.value)
        assert.strictEqual(off.requested[0]?.route, `DELETE /repos/{owner}/{repo}/${toggle.segment}`)
        assert.deepStrictEqual(off.requested[0]?.params, { owner: "acme", repo: "widget" })
      })
    )
  }
})

describe("RepositorySecurity.vulnerabilityAlerts", () => {
  it.effect(
    "reports true when the read succeeds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { value, requested } = yield* run({
        effect: Effect.flatMap(RepositorySecurity, (s) => s.vulnerabilityAlerts),
        request: { "GET /repos/{owner}/{repo}/vulnerability-alerts": Result.succeed("") }
      })

      assert.isTrue(value, "a 204 with no payload: enabled is the absence of a 404")
      assert.deepStrictEqual(requested[0]?.params, { owner: "acme", repo: "widget" })
    })
  )

  it.effect(
    "reports false on 404, because that is how GitHub says disabled",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { value } = yield* run({
        effect: Effect.flatMap(RepositorySecurity, (s) => s.vulnerabilityAlerts),
        request: {
          "GET /repos/{owner}/{repo}/vulnerability-alerts": Result.fail(
            GitHubError.notFound("test", "vulnerability alerts")
          )
        }
      })

      assert.isFalse(value)
    })
  )

  it.effect(
    "does NOT absorb any other failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* run({
        effect: Effect.flatMap(RepositorySecurity, (s) => s.vulnerabilityAlerts),
        request: {
          "GET /repos/{owner}/{repo}/vulnerability-alerts": Result.fail(
            GitHubError.make({
              kind: "Unauthorized",
              operation: "test",
              reason: "the token lacks the required scope",
              status: 403
            })
          )
        }
      }).pipe(Effect.flip)

      assertTrue(GitHubError.is(error), "the failure value, since the fixture text also holds Unauthorized")
      assert.strictEqual(error.kind, "Unauthorized", "a mis-scoped token is never reported as the feature being off")
    })
  )
})

/** One flag read: how it is read, and the route segment it reads. */
interface FlagRead {
  readonly read: (security: RepositorySecurityShape) => RepositorySecurityShape["automatedSecurityFixes"]
  readonly name: string
  readonly segment: string
}

const FLAG_READS: ReadonlyArray<FlagRead> = [
  {
    read: (security) => security.automatedSecurityFixes,
    name: "automatedSecurityFixes",
    segment: "automated-security-fixes"
  },
  {
    read: (security) => security.privateVulnerabilityReporting,
    name: "privateVulnerabilityReporting",
    segment: "private-vulnerability-reporting"
  }
]

describe("RepositorySecurity flag reads", () => {
  for (const flag of FLAG_READS) {
    it.effect(
      `${flag.name} reads the enabled flag both ways`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
        const on = yield* run({
          effect: Effect.flatMap(RepositorySecurity, flag.read),
          request: R.singleton(`GET /repos/{owner}/{repo}/${flag.segment}`, Result.succeed({ enabled: true }))
        })
        assert.isTrue(on.value)

        const off = yield* run({
          effect: Effect.flatMap(RepositorySecurity, flag.read),
          request: R.singleton(`GET /repos/{owner}/{repo}/${flag.segment}`, Result.succeed({ enabled: false }))
        })
        assert.isFalse(off.value, "these answer 200 with a payload either way, unlike vulnerability-alerts")

        const missing = yield* run({
          effect: Effect.flatMap(RepositorySecurity, flag.read),
          request: R.singleton(`GET /repos/{owner}/{repo}/${flag.segment}`, Result.succeed({}))
        })
        assert.isFalse(missing.value, "a response with no flag at all is not enabled")
      })
    )
  }
})
