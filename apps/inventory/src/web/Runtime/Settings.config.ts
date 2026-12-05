/**
 * The browser's settings: the public `VITE_*` flags, decoded once, here and nowhere else.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import { OptionalUrl } from "../../api/Settings.schema.ts"
import { $I } from "../../internal/identity.ts"

/**
 * The browser's settings: public `VITE_*` flags only, read here and nowhere else. Vite compiles every `VITE_*` value
 * into the bundle, so anything read here is public; secrets live on the server (src/server/Settings.config.ts).
 *
 * - `VITE_EFFECT_DEVTOOLS`: true or false, default false. In development, connect this runtime to the Effect DevTools
 *   panel. Off by default because with nothing listening the first call waits up to a second.
 * - `VITE_EFFECT_DEVTOOLS_URL`: the panel's WebSocket address, a URL. When unset or empty, `../Telemetry/DevTools.layer.ts`
 *   uses the extension's own address, so a production build holds no DevTools address at all.
 */
const publicFlags = ConfigProvider.fromUnknown(import.meta.env)

/** One public flag, read with its default; a value that is not valid is reported in the console and left at it. */
const readFlag = <A>({
  config,
  fallback
}: {
  readonly config: Config.Config<A>
  readonly fallback: A
}): Effect.Effect<A> =>
  config
    .pipe(Config.withDefault(fallback))
    .parse(publicFlags)
    .pipe(Effect.catch(() => Effect.as(Effect.logWarning("A VITE_* flag is not valid; using the default."), fallback)))

/** The decoded public flags, each recovered on its own: an invalid flag leaves the other as read. */
const readPublicSettings = Effect.all(
  {
    effectDevTools: readFlag({ config: Config.Boolean("VITE_EFFECT_DEVTOOLS"), fallback: false }),
    effectDevToolsUrl: readFlag({
      config: Config.schema(OptionalUrl, "VITE_EFFECT_DEVTOOLS_URL"),
      fallback: O.none<URL>()
    })
  },
  { concurrency: 1 }
)

/**
 * The public flags interpreted by the browser runtime.
 *
 * @category services
 */
export interface BrowserSettingsShape {
  /** Whether development builds connect to Effect DevTools. */
  readonly effectDevTools: boolean
  /** The panel's WebSocket address, or none for the extension's own address. */
  readonly effectDevToolsUrl: O.Option<URL>
}

/**
 * Public flags shared by the browser layers in one layer build.
 *
 * @category services
 */
export class BrowserSettings extends Context.Service<BrowserSettings, BrowserSettingsShape>()(
  $I.id("BrowserSettings")
) {}

/**
 * Reads and reports public flags once for the layers built together by the browser runtime.
 *
 * @category layers
 */
export const publicSettings = Layer.effect(
  BrowserSettings,
  Effect.gen(function* () {
    const settings = yield* readPublicSettings
    const effectDevTools: BrowserSettingsShape["effectDevTools"] = settings.effectDevTools
    const effectDevToolsUrl: BrowserSettingsShape["effectDevToolsUrl"] = settings.effectDevToolsUrl
    return BrowserSettings.of({ effectDevTools, effectDevToolsUrl })
  })
)
