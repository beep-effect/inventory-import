/**
 * Repository security toggles through GitHub's REST API.
 *
 * **Details**
 *
 * Reads and toggles Dependabot vulnerability alerts, Dependabot security fixes and private vulnerability reporting,
 * each of which has its own endpoints rather than a field on the repository settings.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"

import type { GitHubClientShape } from "./GitHubClient.service.ts"
import { GitHubClient } from "./GitHubClient.service.ts"
import type { GitHubError } from "./GitHubError.rules.ts"
import { Repo } from "./Repo.service.ts"
import { $I } from "./internal/identity.ts"
import { found } from "./internal/responses.ts"
import { UnstubbedTarget, unstubbedFor } from "./internal/testDouble.ts"

/**
 * Read and toggle the three repository security features that have their own endpoints: Dependabot alerts,
 * Dependabot security fixes and private vulnerability reporting.
 *
 * @category services
 */
export interface RepositorySecurityShape {
  /** Whether Dependabot security pull requests are on. */
  readonly automatedSecurityFixes: Effect.Effect<boolean, GitHubError, Repo>
  /** Whether the private vulnerability reporting inbox is on. */
  readonly privateVulnerabilityReporting: Effect.Effect<boolean, GitHubError, Repo>
  /** Turn Dependabot security pull requests on or off. */
  readonly setAutomatedSecurityFixes: (enabled: boolean) => Effect.Effect<void, GitHubError, Repo>
  /** Turn the private vulnerability reporting inbox on or off. */
  readonly setPrivateVulnerabilityReporting: (enabled: boolean) => Effect.Effect<void, GitHubError, Repo>
  /** Turn Dependabot vulnerability alerts on or off. */
  readonly setVulnerabilityAlerts: (enabled: boolean) => Effect.Effect<void, GitHubError, Repo>
  /** Whether Dependabot vulnerability alerts are on. */
  readonly vulnerabilityAlerts: Effect.Effect<boolean, GitHubError, Repo>
}

const unstubbed = unstubbedFor(UnstubbedTarget.make({ service: "RepositorySecurity" }))

/**
 * Read and toggle Dependabot alerts, Dependabot security fixes and private vulnerability reporting.
 *
 * **Details**
 *
 * These are not `security_and_analysis` fields and cannot ride along on the settings `PATCH`. Each is its own pair of
 * endpoints where the HTTP verb is the value, which is why every setter branches on `enabled` rather than sending a
 * body.
 *
 * Reading them is inconsistent, and the inconsistency is GitHub's. It is kept rather than smoothed over, because
 * smoothing it would mean inventing a behaviour for one of the three:
 *
 * | Feature | Enabled | Disabled |
 * | :--- | :--- | :--- |
 * | `vulnerability-alerts` | `204` | `404` |
 * | `automated-security-fixes` | `200 { enabled: true }` | `200 { enabled: false }` |
 * | `private-vulnerability-reporting` | `200 { enabled: true }` | `200 { enabled: false }` |
 *
 * So `vulnerabilityAlerts` maps `NotFound` to `false`, and only `NotFound`; every other failure still fails. A 404
 * from the other two is a real failure and stays one, which is why the mapping is not applied uniformly.
 *
 * Provide it with {@link RepositorySecurity.layer}, which needs a `GitHubClient`; each member also needs a `Repo`.
 *
 * **Example** (Enable vulnerability alerts and private vulnerability reporting)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { RepositorySecurity } from "@beep/github/RepositorySecurity"
 *
 * const harden = Effect.gen(function* () {
 *   const security = yield* RepositorySecurity
 *   yield* security.setVulnerabilityAlerts(true)
 *   yield* security.setPrivateVulnerabilityReporting(true)
 *   return yield* security.vulnerabilityAlerts
 * })
 * Effect.isEffect(harden) // => true
 * ```
 *
 * @category services
 */
export class RepositorySecurity extends Context.Service<RepositorySecurity, RepositorySecurityShape>()(
  $I.id("RepositorySecurity")
) {
  /**
   * The live service, built over a `GitHubClient`.
   *
   * **Gotchas**
   *
   * `(client) => make(client)` rather than `make`: a static initializer runs while the module body is still
   * evaluating, so naming a `const` declared further down fails at import time with a clean type-check.
   *
   * **Example** (Construct the live service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { RepositorySecurity } from "@beep/github/RepositorySecurity"
   *
   * Layer.isLayer(RepositorySecurity.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<RepositorySecurity, never, GitHubClient> = Layer.effect(
    this,
    Effect.map(GitHubClient, (client) => make(client))
  )

  /**
   * An in-memory double: stub the members a test exercises, and every other member dies naming itself when it runs.
   *
   * **Example** (Stub one service member)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { RepositorySecurity } from "@beep/github/RepositorySecurity"
   *
   * const service = RepositorySecurity.makeTest({ setVulnerabilityAlerts: () => Effect.void })
   * Effect.isEffect(service.setVulnerabilityAlerts(true)) // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<RepositorySecurityShape>): RepositorySecurityShape => {
    const given: Partial<RepositorySecurityShape> = P.isUndefined(overrides) ? {} : overrides
    const automatedSecurityFixes: RepositorySecurityShape["automatedSecurityFixes"] = P.isUndefined(
      given.automatedSecurityFixes
    )
      ? Effect.die(unstubbed("automatedSecurityFixes"))
      : given.automatedSecurityFixes
    const privateVulnerabilityReporting: RepositorySecurityShape["privateVulnerabilityReporting"] = P.isUndefined(
      given.privateVulnerabilityReporting
    )
      ? Effect.die(unstubbed("privateVulnerabilityReporting"))
      : given.privateVulnerabilityReporting
    const setAutomatedSecurityFixes: RepositorySecurityShape["setAutomatedSecurityFixes"] = P.isUndefined(
      given.setAutomatedSecurityFixes
    )
      ? () => Effect.die(unstubbed("setAutomatedSecurityFixes"))
      : given.setAutomatedSecurityFixes
    const setPrivateVulnerabilityReporting: RepositorySecurityShape["setPrivateVulnerabilityReporting"] = P.isUndefined(
      given.setPrivateVulnerabilityReporting
    )
      ? () => Effect.die(unstubbed("setPrivateVulnerabilityReporting"))
      : given.setPrivateVulnerabilityReporting
    const setVulnerabilityAlerts: RepositorySecurityShape["setVulnerabilityAlerts"] = P.isUndefined(
      given.setVulnerabilityAlerts
    )
      ? () => Effect.die(unstubbed("setVulnerabilityAlerts"))
      : given.setVulnerabilityAlerts
    const vulnerabilityAlerts: RepositorySecurityShape["vulnerabilityAlerts"] = P.isUndefined(given.vulnerabilityAlerts)
      ? Effect.die(unstubbed("vulnerabilityAlerts"))
      : given.vulnerabilityAlerts
    return {
      automatedSecurityFixes,
      privateVulnerabilityReporting,
      setAutomatedSecurityFixes,
      setPrivateVulnerabilityReporting,
      setVulnerabilityAlerts,
      vulnerabilityAlerts
    }
  }

  /**
   * {@link RepositorySecurity.makeTest} behind a `Layer`.
   *
   * **Example** (Construct a test service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { RepositorySecurity } from "@beep/github/RepositorySecurity"
   *
   * Layer.isLayer(RepositorySecurity.layerTest()) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<RepositorySecurityShape>): Layer.Layer<RepositorySecurity> =>
    Layer.sync(RepositorySecurity, () => {
      const double = RepositorySecurity.makeTest(overrides)
      const automatedSecurityFixes: RepositorySecurityShape["automatedSecurityFixes"] = double.automatedSecurityFixes
      const privateVulnerabilityReporting: RepositorySecurityShape["privateVulnerabilityReporting"] =
        double.privateVulnerabilityReporting
      const setAutomatedSecurityFixes: RepositorySecurityShape["setAutomatedSecurityFixes"] =
        double.setAutomatedSecurityFixes
      const setPrivateVulnerabilityReporting: RepositorySecurityShape["setPrivateVulnerabilityReporting"] =
        double.setPrivateVulnerabilityReporting
      const setVulnerabilityAlerts: RepositorySecurityShape["setVulnerabilityAlerts"] = double.setVulnerabilityAlerts
      const vulnerabilityAlerts: RepositorySecurityShape["vulnerabilityAlerts"] = double.vulnerabilityAlerts
      return RepositorySecurity.of({
        automatedSecurityFixes,
        privateVulnerabilityReporting,
        setAutomatedSecurityFixes,
        setPrivateVulnerabilityReporting,
        setVulnerabilityAlerts,
        vulnerabilityAlerts
      })
    })
}

const make = (client: GitHubClientShape): RepositorySecurityShape => {
  const vulnerabilityAlerts: RepositorySecurityShape["vulnerabilityAlerts"] = Effect.suspend(
    Effect.fn("RepositorySecurity.vulnerabilityAlerts")(function* (): Effect.fn.Return<boolean, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      return yield* found(client.request("GET /repos/{owner}/{repo}/vulnerability-alerts", { owner, repo }))
    })
  )

  const setVulnerabilityAlerts: RepositorySecurityShape["setVulnerabilityAlerts"] = Effect.fn(
    "RepositorySecurity.setVulnerabilityAlerts"
  )(function* (enabled: boolean): Effect.fn.Return<void, GitHubError, Repo> {
    const { owner, repo } = yield* Repo
    yield* enabled
      ? client.request("PUT /repos/{owner}/{repo}/vulnerability-alerts", { owner, repo })
      : client.request("DELETE /repos/{owner}/{repo}/vulnerability-alerts", { owner, repo })
  })

  const automatedSecurityFixes: RepositorySecurityShape["automatedSecurityFixes"] = Effect.suspend(
    Effect.fn("RepositorySecurity.automatedSecurityFixes")(function* (): Effect.fn.Return<boolean, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      const data = yield* client.request("GET /repos/{owner}/{repo}/automated-security-fixes", { owner, repo })
      return Boolean(data.enabled)
    })
  )

  const setAutomatedSecurityFixes: RepositorySecurityShape["setAutomatedSecurityFixes"] = Effect.fn(
    "RepositorySecurity.setAutomatedSecurityFixes"
  )(function* (enabled: boolean): Effect.fn.Return<void, GitHubError, Repo> {
    const { owner, repo } = yield* Repo
    yield* enabled
      ? client.request("PUT /repos/{owner}/{repo}/automated-security-fixes", { owner, repo })
      : client.request("DELETE /repos/{owner}/{repo}/automated-security-fixes", { owner, repo })
  })

  const privateVulnerabilityReporting: RepositorySecurityShape["privateVulnerabilityReporting"] = Effect.suspend(
    Effect.fn("RepositorySecurity.privateVulnerabilityReporting")(function* (): Effect.fn.Return<
      boolean,
      GitHubError,
      Repo
    > {
      const { owner, repo } = yield* Repo
      const data = yield* client.request("GET /repos/{owner}/{repo}/private-vulnerability-reporting", { owner, repo })
      return Boolean(data.enabled)
    })
  )

  const setPrivateVulnerabilityReporting: RepositorySecurityShape["setPrivateVulnerabilityReporting"] = Effect.fn(
    "RepositorySecurity.setPrivateVulnerabilityReporting"
  )(function* (enabled: boolean): Effect.fn.Return<void, GitHubError, Repo> {
    const { owner, repo } = yield* Repo
    yield* enabled
      ? client.request("PUT /repos/{owner}/{repo}/private-vulnerability-reporting", { owner, repo })
      : client.request("DELETE /repos/{owner}/{repo}/private-vulnerability-reporting", { owner, repo })
  })

  return {
    automatedSecurityFixes,
    privateVulnerabilityReporting,
    setAutomatedSecurityFixes,
    setPrivateVulnerabilityReporting,
    setVulnerabilityAlerts,
    vulnerabilityAlerts
  }
}
