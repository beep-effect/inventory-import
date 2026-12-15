// Bindings and variables from wrangler.jsonc, plus secrets from .dev.vars (local) or `wrangler secret put` (deployed).
// Only worker.ts reads `env`, and only to pass the D1 binding and to build the ConfigProvider that src/server/Settings.ts
// reads every setting through. Valid values for each are in .dev.vars.example.
interface Env {
  readonly DB: D1Database
  readonly AI_MODEL: string
  readonly AI_FALLBACK_MODELS?: string
  readonly AI_ENABLED?: string
  readonly OPENROUTER_API_KEY?: string
  readonly AI_GATEWAY_API_KEY?: string
  readonly LOG_LEVEL?: string
  readonly LOG_FORMAT?: string
  readonly EFFECT_DEVTOOLS_URL?: string
  /** Signs session cookies. At least 32 characters; required in production. */
  readonly BETTER_AUTH_SECRET?: string
  /** The deployed origin, for example https://app.example.com. Unset locally: each request's origin is used. */
  readonly BETTER_AUTH_URL?: string
  readonly PWNED_PASSWORD_CHECK?: string
  readonly TEST_ACCOUNTS?: string
}

declare namespace Cloudflare {
  interface Env extends globalThis.Env {}
}
