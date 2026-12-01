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

/**
 * The browser's settings: public `VITE_*` flags only, read here and nowhere else. Vite compiles every `VITE_*` value
 * into the bundle, so anything read here is public; secrets live on the server (src/server/Settings.config.ts).
 *
 * - `VITE_EFFECT_DEVTOOLS`: true or false, default false. In development, connect this runtime to the Effect DevTools
 *   panel. Off by default because with nothing listening the first call waits up to a second.
 * - `VITE_EFFECT_DEVTOOLS_URL`: the panel's WebSocket address, a URL. Unset or empty by default: ./DevTools.layer.ts then
 *   uses the extension's own address, so a production build holds no DevTools address at all.
 */
const PublicSettings = Config.all({
  effectDevTools: Config.Boolean("VITE_EFFECT_DEVTOOLS").pipe(Config.withDefault(false)),
  effectDevToolsUrl: Config.schema(OptionalUrl, "VITE_EFFECT_DEVTOOLS_URL").pipe(Config.withDefault(O.none<URL>()))
})

/** The decoded public flags. A flag with a value that is not valid is reported in the console and left at its default. */
const readPublicSettings = PublicSettings.parse(ConfigProvider.fromUnknown(import.meta.env)).pipe(
  Effect.catch((error) =>
    Effect.as(Effect.logWarning("A VITE_* flag is not valid; using the default.", error), {
      effectDevTools: false,
      effectDevToolsUrl: O.none<URL>()
    })
  )
)

/** The public flags interpreted by the browser runtime. */
export interface BrowserSettingsShape {
  /** Whether development builds connect to Effect DevTools. */
  readonly effectDevTools: boolean
  /** The panel's WebSocket address, or none for the extension's own address. */
  readonly effectDevToolsUrl: O.Option<URL>
}

/** Public flags shared by the browser layers in one layer build. */
export class BrowserSettings extends Context.Service<BrowserSettings, BrowserSettingsShape>()(
  "@inventory/app/web/lib/Settings.config/BrowserSettings"
) {}

/** Reads and reports public flags once for the layers built together by the browser runtime. */
export const publicSettings = Layer.effect(
  BrowserSettings,
  Effect.gen(function* () {
    const settings = yield* readPublicSettings
    const effectDevTools: BrowserSettingsShape["effectDevTools"] = settings.effectDevTools
    const effectDevToolsUrl: BrowserSettingsShape["effectDevToolsUrl"] = settings.effectDevToolsUrl
    return BrowserSettings.of({ effectDevTools, effectDevToolsUrl })
  })
)
