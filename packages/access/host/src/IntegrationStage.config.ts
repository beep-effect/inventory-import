/**
 * The dedicated authentication integration stage: its pinned site Worker, and the two switches only it may turn on.
 * Cloudflare's always-pass Turnstile test keys let a scripted run pass the challenge, and the plugin routes let it
 * reach OpenAPI, teams, admin, OAuth and MCP, and API keys. {@link integrationSwitches} refuses either switch on
 * any other Worker.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * The integration stage's site Worker. {@link IntegrationHost} checks its pinned name, so its workers.dev origin
 * stays the same between runs and its OAuth callbacks can be registered once. Teardown still removes it.
 *
 * @category constants
 */
export const integrationSiteWorker = "inventory-website-auth-integration"

/**
 * Cloudflare's published always-pass Turnstile test keys. {@link integrationSwitches} requires the pair. Siteverify
 * accepts any response under this secret and answers with the hostname `example.com` and no action, so a check of
 * either is left out while they are in use.
 *
 * @category constants
 */
export const turnstileTestKeys = {
  siteKey: "1x00000000000000000000AA",
  secret: "1x0000000000000000000000000000000AA"
} as const

/**
 * The binding that {@link integrationSwitches} checks for the value `on` to serve the plugin routes and Have I Been
 * Pwned on the integration stage.
 *
 * @category constants
 */
export const pluginRoutesBinding = "AUTH_TRIAL_PLUGIN_ROUTES"

/**
 * The integration stage's pinned workers.dev hostname
 *
 * **Details**
 *
 * The name of {@link integrationSiteWorker} matches under any account subdomain.
 *
 * @see {@link IntegrationHost.Encoded} for the hostname as written
 * @category models
 */
export const IntegrationHost = S.String.check(
  S.isPattern(/^inventory-website-auth-integration\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.workers\.dev$/)
).pipe($I.annotate("IntegrationHost", { description: "The integration stage's pinned workers.dev hostname" }))

export type IntegrationHost = typeof IntegrationHost.Type

export declare namespace IntegrationHost {
  /**
   * The hostname as written.
   *
   * @see {@link IntegrationHost} for the schema that checks the pinned workers.dev hostname
   * @category models
   */
  export type Encoded = string
}

/**
 * The switches only the integration stage may turn on
 *
 * **Details**
 *
 * {@link integrationSwitches} reads them from the stage configuration.
 *
 * @see {@link IntegrationSwitches.Encoded} for the two switches as plain flags
 * @category models
 */
export class IntegrationSwitches extends S.Opaque<IntegrationSwitches, { readonly brand: unique symbol }>()(
  S.Struct({
    testKeys: S.Boolean.pipe(S.annotateKey({ description: "Cloudflare's always-pass Turnstile test keys are bound" })),
    pluginRoutes: S.Boolean.pipe(S.annotateKey({ description: "The trial serves the plugin routes and HIBP" }))
  }).pipe($I.annotate("IntegrationSwitches", { description: "The switches only the integration stage may turn on" }))
) {
  /** Both off: every stage but the integration stage, and the integration stage until its config says otherwise. */
  static readonly off = IntegrationSwitches.make({ testKeys: false, pluginRoutes: false })
}

export declare namespace IntegrationSwitches {
  /**
   * The two switches as plain flags.
   *
   * @see {@link IntegrationSwitches} for the schema that describes each switch
   * @category models
   */
  export interface Encoded {
    readonly testKeys: boolean
    readonly pluginRoutes: boolean
  }
}

const isIntegrationHost = S.is(IntegrationHost)
// literal-case: the binding's one accepted value.
const pluginRoutesValue = S.decodeUnknownResult(S.OptionFromUndefinedOr(S.Literal("on")))
const origin = S.decodeUnknownOption(S.URLFromString)

/**
 * Read {@link IntegrationSwitches} from a Worker's bindings. Either switch is refused unless the Worker's own
 * origin is the pinned integration site ({@link IntegrationHost}). A partial pair of {@link turnstileTestKeys} or a
 * value other than `on` for {@link pluginRoutesBinding} is also refused.
 *
 * **Example** (A staging Worker carrying the test site key)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { integrationSwitches, turnstileTestKeys } from "./IntegrationStage.config.ts"
 *
 * Result.isFailure(
 *   integrationSwitches({
 *     baseURL: "https://staging.example.com",
 *     sitekey: turnstileTestKeys.siteKey,
 *     secret: turnstileTestKeys.secret,
 *     pluginRoutes: undefined
 *   })
 * )
 * // => true
 * ```
 *
 * @category constructors
 */
export const integrationSwitches = (input: {
  readonly baseURL: string | undefined
  readonly sitekey: string | undefined
  readonly secret: string | undefined
  readonly pluginRoutes: string | undefined
}): Result.Result<IntegrationSwitches, string> => {
  const siteTest = input.sitekey === turnstileTestKeys.siteKey
  const secretTest = input.secret === turnstileTestKeys.secret
  if (siteTest !== secretTest) return Result.fail("The Turnstile test keys are bound only as a pair.")
  const routes = pluginRoutesValue(input.pluginRoutes)
  if (Result.isFailure(routes)) return Result.fail(`${pluginRoutesBinding} is either on or unset.`)
  const switches = IntegrationSwitches.make({ testKeys: siteTest, pluginRoutes: O.isSome(routes.success) })
  if (!switches.testKeys && !switches.pluginRoutes) return Result.succeed(switches)
  const host = O.map(origin(input.baseURL), (url) => (url.protocol === "https:" ? url.hostname : ""))
  return O.exists(host, isIntegrationHost)
    ? Result.succeed(switches)
    : Result.fail("Only the integration stage's own site may carry the Turnstile test keys or the plugin routes.")
}
