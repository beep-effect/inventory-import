/**
 * Connects the browser runtime to Effect DevTools when asked.
 * The one thing a reader must not break: keep the connection opt-in and keep its code out of production builds.
 *
 * **Details**
 *
 * `VITE_EFFECT_DEVTOOLS=true` sends each span the browser runtime makes to the editor's listener on
 * ws://localhost:34437. Set `VITE_EFFECT_DEVTOOLS_URL` for another address. Settings.config.ts reads both flags.
 *
 * - A production build has none of it: `import.meta.env.DEV` is the constant false there, so the bundler drops the
 *   layer and the `effect/devtools` module with it (checked by searching the built assets, `docs/kit.md`).
 * - Silent unless asked for. The browser prints an error to the console for every refused WebSocket, and the client
 *   tries again every second, so connecting by default would print one a second whenever the listener is closed.
 *   Measured in headless Chrome: one refused connection is one console error.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as DevTools from "effect/devtools/DevTools"

import { BrowserSettings, publicSettings } from "@/Runtime/Settings.config"

/**
 * The DevTools tracer when running `bun run dev` with `VITE_EFFECT_DEVTOOLS=true`, nothing otherwise and nothing in
 * production. The browser's one runtime (`appRuntime`) merges it; never build a second runtime with it,
 * or DevTools gets a second connection. Switched on with nothing listening, the runtime waits at most one second when it starts, then
 * keeps trying once a second in the background; it never fails a request.
 *
 * @category layers
 */
export const devToolsLayer: Layer.Layer<never> = BrowserSettings.pipe(
  Effect.map((settings) =>
    import.meta.env.DEV && settings.effectDevTools
      ? settings.effectDevToolsUrl.pipe(
          O.match({ onNone: () => "ws://localhost:34437", onSome: (url) => url.href }),
          DevTools.layer
        )
      : Layer.empty
  ),
  Layer.unwrap,
  Layer.provide(publicSettings)
)
