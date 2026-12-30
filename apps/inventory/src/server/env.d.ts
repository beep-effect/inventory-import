/**
 * Bindings and variables from cloudflare.config.ts, plus secrets from .dev.vars (local) or the stack's `env`
 * (deployed).
 * The Worker supplies its bindings to the app and builds a ConfigProvider for server settings.
 * The sample environment file documents their accepted values.
 *
 * @packageDocumentation
 */

interface Env {
  /** Exact loopback origin set only by the ephemeral personal offline journey. */
  readonly OFFLINE_IMPORT_PREVIEW?: string
  /** The local inventory feed's services and secrets, as JSON. Read only by the ephemeral personal offline journey. */
  readonly INVENTORY_FEED?: string
  /** `on` lets a draft prepared offline be shared. Read only by the ephemeral personal offline journey. */
  readonly INVENTORY_SHARING?: string
  /** Uncached PostgreSQL connection for the dedicated authentication trial. */
  readonly AUTH_DATABASE?: Hyperdrive
  /** Bearer credential for the synthetic organization’s directory. */
  readonly AUTH_SCIM_TOKEN?: string
  /** Verified account addresses permitted to perform recovery on the trial website. */
  readonly AUTH_OPERATOR_EMAILS?: string
  /** Public widget key for the trial website: Cloudflare's always-pass test key on the integration stage. */
  readonly AUTH_TURNSTILE_SITE_KEY?: string
  /** Private Siteverify credential for the trial website. */
  readonly AUTH_TURNSTILE_SECRET?: string
  /** Set only on the password-only access trial. */
  readonly AUTH_TRIAL_ACCESS_ONLY?: string
  /** `on` only on the integration stage: its trial serves the plugin routes and checks passwords against HIBP. */
  readonly AUTH_TRIAL_PLUGIN_ROUTES?: string
  /** Mail restricted to the integration stage's controlled recipient. */
  readonly AUTH_EMAIL?: import("@cloudflare/workers-types/experimental").SendEmail
  /** Approved sender on the integration stage's sending subdomain. */
  readonly AUTH_EMAIL_FROM?: string
  /** Resend sending credential scoped to the approved trial domain. */
  readonly AUTH_RESEND_KEY?: string
  /** The only address the trial site may send to through Resend. */
  readonly AUTH_RESEND_TO?: string
  /** Sending-only Resend credential on an Access-protected D1 preview. */
  readonly AUTH_PREVIEW_RESEND_KEY?: string
  /** Approved sender for preview codes. */
  readonly AUTH_PREVIEW_FROM?: string
  /** Exact addresses allowed through the preview's Access policy, separated by commas. */
  readonly AUTH_PREVIEW_RECIPIENTS?: string
  /** Optional server-only sender, key, issuing origin and exact recipients for individual demo workspaces. */
  readonly DEMO_MAIL?: string
  /** Single-account mailbox for signed-in Profile verification only. */
  readonly PROFILE_VERIFICATION_MAIL?: string
  readonly DB: D1Database
  /** The coarse limit's counter: 30 in 60 seconds for each key (AddressLimit.service.ts). */
  readonly ABUSE_LIMIT: RateLimit
  /**
   * The service binding to the model's Worker (Models.ts), which the stack declares under `bun run dev`,
   * `bun run beep infra dev` and deployed. Under standalone Vite the binding is absent and the models run in memory.
   */
  readonly MODEL?: Fetcher
  /** Isolated one-hour exercises. Only the website can address this Worker. */
  readonly PURCHASING?: Fetcher
  readonly AI_MODEL: string
  readonly AI_FALLBACK_MODELS?: string
  readonly AI_ENABLED?: string
  readonly OPENROUTER_API_KEY?: string
  readonly TYPESAFE_AI_API_KEY?: string
  /** Optional Discord bot token for team import notices. Blank disables delivery. */
  readonly DISCORD_BOT_TOKEN?: string
  readonly LOG_LEVEL?: string
  readonly LOG_FORMAT?: string
  readonly EFFECT_DEVTOOLS_URL?: string
  readonly OTEL_EXPORTER_OTLP_ENDPOINT?: string
  readonly OTEL_EXPORTER_OTLP_HEADERS?: string
  readonly OTEL_SERVICE_NAME?: string
  readonly TELEMETRY_TRACE_SAMPLING_RATE?: string
  /** Signs session cookies. At least 32 characters; required in production. */
  readonly BETTER_AUTH_SECRET?: string
  /** The deployed origin, for example https://app.example.com. Unset locally: each request's origin is used. */
  readonly BETTER_AUTH_URL?: string
  readonly PWNED_PASSWORD_CHECK?: string
  readonly TEST_ACCOUNTS?: string
  readonly TEST_ACCOUNT_PASSWORD?: string
  readonly SIGN_UP?: string
  /** Stripe test secret key. A live key refuses startup. Empty leaves billing off. */
  readonly STRIPE_SECRET_KEY?: string
  /** Stripe webhook signing secret. Set only together with the test secret key. */
  readonly STRIPE_WEBHOOK_SECRET?: string
  /** Zero-dollar Stripe price bound only to the hosted authentication trial. */
  readonly AUTH_INTEGRATION_STRIPE_PRICE?: string
  /** Dub token. Empty sends no lead. */
  readonly DUB_API_KEY?: string
}

declare namespace Cloudflare {
  interface Env extends globalThis.Env {}
}
