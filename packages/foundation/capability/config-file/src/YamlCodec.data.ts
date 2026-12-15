/**
 * The YAML config codec, built on `@beep/yaml`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import { Yaml } from "@beep/yaml/Yaml"

import type { ConfigCodec } from "./ConfigCodec.errors.ts"
import { ConfigCodecError } from "./ConfigCodec.errors.ts"

/**
 * A `ConfigCodec` backed by `@beep/yaml`.
 *
 * **Details**
 *
 * `@beep/yaml`'s input hardening, an alias-expansion budget guarding against "billion laughs" alias bombs and a
 * collection-nesting depth cap, fails through the typed error channel, so a hostile config file surfaces as a
 * `ConfigCodecError` rather than crashing the process. Both directions preserve the underlying failure structurally in
 * `cause`, never stringified.
 *
 * **Example** (Parse a port setting)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { YamlCodec } from "@beep/config-file/YamlCodec"
 *
 * Effect.runSync(YamlCodec.parse("port: 8080")) // => { port: 8080 }
 * ```
 *
 * @category constants
 */
export const YamlCodec: ConfigCodec = {
  name: "yaml",
  parse: (raw) =>
    Yaml.parse(raw).pipe(
      Effect.mapError((cause) => ConfigCodecError.make({ codec: "yaml", operation: "Parse", cause }))
    ),
  stringify: (value) =>
    Yaml.stringify(value).pipe(
      Effect.mapError((cause) => ConfigCodecError.make({ codec: "yaml", operation: "Stringify", cause }))
    )
}
