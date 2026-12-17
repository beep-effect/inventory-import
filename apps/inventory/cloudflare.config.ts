/**
 * The Worker as the Cloudflare Vite plugin runs it locally: its bindings, its settings and how its assets are routed.
 * Node loads this file with its types stripped, so it holds plain values and imports nothing of the app's. A deployed
 * stage is the Alchemy stack's, not this file's; `wrangler d1` reads the database from Wrangler's own
 * configuration file beside this one.
 *
 * @packageDocumentation
 */

import { bindings, defineConfig } from "@cloudflare/config/public"

export default defineConfig({
  worker: {
    name: "inventory",
    // Kept in step with every other Worker's date by `bun run beep version-sync`.
    compatibilityDate: "2026-11-01",
    compatibilityFlags: ["nodejs_compat", "enable_request_signal"],
    entrypoint: "./src/server/worker.main.ts",
    // Resolve the isolated exercise before the inventory SPA fallback. The signing page is a page of the app, not a
    // knowledge route: its address is served the app's page.
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: [
        "/api/*",
        "/.well-known/*",
        "/mcp",
        "/purchasing",
        "/purchasing/*",
        "/knowledge/*",
        "!/knowledge/sign/*"
      ]
    },
    env: {
      // Local dev and the tests ignore this id. Wrangler's configuration file names the same database for
      // `wrangler d1`.
      DB: bindings.d1({ id: "00000000-0000-0000-0000-000000000000", name: "inventory" }),
      // The coarse limit in front of sign-in and the model (`AddressLimit`): 30 in 60 seconds for each key. A deployed
      // stage's binding is the stack's, with the same numbers.
      ABUSE_LIMIT: bindings.rateLimit({ namespace: "1001", simple: { limit: 30, period: 60 } }),
      // Settings that are not secret, reviewed like code. Every one is read through effect/Config (`aiSettings`);
      // `.dev.vars` can override any of them locally. Valid values for each are in its example file.
      // A small, fast model on OpenRouter.
      AI_MODEL: bindings.text("anthropic/claude-haiku-5.5"),
      // What OpenRouter tries, in order, when AI_MODEL fails (its `models` list): another vendor, so one outage does
      // not take both. Comma-separated vendor/model ids.
      AI_FALLBACK_MODELS: bindings.text("google/gemini-3.8-flash")
    },
    observability: { enabled: true, redactQueryString: true }
  }
})
