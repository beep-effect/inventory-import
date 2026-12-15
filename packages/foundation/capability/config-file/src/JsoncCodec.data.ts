/**
 * The JSONC config codec (JSON with comments and trailing commas), built on `@beep/jsonc`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import { Jsonc } from "@beep/jsonc/Jsonc"

import type { ConfigCodec } from "./ConfigCodec.errors.ts"
import { ConfigCodecError } from "./ConfigCodec.errors.ts"

/**
 * A `ConfigCodec` backed by `@beep/jsonc`: JSON with comments and trailing commas.
 *
 * **Details**
 *
 * Both directions use the module's own parse and stringify operations; comments never survive a round-trip encode.
 * Stringify uses two-space indentation, matching `JsonCodec`. Both directions preserve the underlying failure
 * structurally in `cause`, never stringified.
 *
 * **Example** (Parse comments and a trailing comma)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { JsoncCodec } from "@beep/config-file/JsoncCodec"
 *
 * Effect.runSync(JsoncCodec.parse('{ // HTTP port\n"port": 3000, }')) // => { port: 3000 }
 * ```
 *
 * @category constants
 */
export const JsoncCodec: ConfigCodec = {
  name: "jsonc",
  parse: (raw) =>
    Jsonc.parse(raw).pipe(
      Effect.mapError((cause) => ConfigCodecError.make({ codec: "jsonc", operation: "Parse", cause }))
    ),
  stringify: (value) =>
    Jsonc.stringify(value).pipe(
      Effect.mapError((cause) => ConfigCodecError.make({ codec: "jsonc", operation: "Stringify", cause }))
    )
}
