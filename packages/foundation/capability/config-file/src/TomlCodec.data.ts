/**
 * The TOML config codec, built on `@beep/toml`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import { Toml } from "@beep/toml/Toml"

import type { ConfigCodec } from "./ConfigCodec.errors.ts"
import { ConfigCodecError } from "./ConfigCodec.errors.ts"

/**
 * A `ConfigCodec` backed by `@beep/toml`.
 *
 * **Details**
 *
 * `@beep/toml`'s input hardening, a nesting-depth cap on arrays and inline tables enforced independently on both the
 * parse and stringify sides, fails through the typed error channel, so a hostile config file surfaces as a
 * `ConfigCodecError` rather than crashing the process. Both directions preserve the underlying failure structurally in
 * `cause`, never stringified.
 *
 * Stringify is fallible beyond hostile input: TOML has no null, so a document carrying `null` (or another
 * unrepresentable value, an out-of-int64-range `bigint`, a circular reference) fails with a `ConfigCodecError` whose
 * `cause` is the structured `TomlStringifyError`.
 *
 * **Example** (Parse a port setting)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { TomlCodec } from "@beep/config-file/TomlCodec"
 *
 * Effect.runSync(TomlCodec.parse("port = 8080")) // => { port: 8080 }
 * ```
 *
 * @category constants
 */
export const TomlCodec: ConfigCodec = {
  name: "toml",
  parse: (raw) =>
    Toml.parse(raw).pipe(
      Effect.mapError((cause) => ConfigCodecError.make({ codec: "toml", operation: "Parse", cause }))
    ),
  stringify: (value) =>
    Toml.stringify(value).pipe(
      Effect.mapError((cause) => ConfigCodecError.make({ codec: "toml", operation: "Stringify", cause }))
    )
}
