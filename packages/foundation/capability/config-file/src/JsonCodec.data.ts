/**
 * The strict JSON config codec, decoded through `effect/Schema` with no parsing engine of its own.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { UnknownValue } from "@beep/schema/Wire"

import type { ConfigCodec } from "./ConfigCodec.errors.ts"
import { ConfigCodecError } from "./ConfigCodec.errors.ts"

const encodeJson = S.encodeEffect(S.fromJsonString(S.Unknown, { space: 2 }))

/**
 * A `ConfigCodec` backed by the Schema JSON codec: plain JSON as configuration file content.
 *
 * **Details**
 *
 * The only codec that reaches no parsing engine at all: it is why this package can be depended on for JSON config
 * alone without pulling a parser into the bundle. Both directions preserve the underlying failure structurally as a
 * `SchemaError` in `cause`, never stringified.
 *
 * **Example** (Parse a plain JSON configuration)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { JsonCodec } from "@beep/config-file/JsonCodec"
 *
 * Effect.runSync(JsonCodec.parse('{ "port": 3000 }')) // => { port: 3000 }
 * ```
 *
 * @category constants
 */
export const JsonCodec: ConfigCodec = {
  name: "json",
  parse: (raw) =>
    UnknownValue.FromJson.decodeEffect(raw).pipe(
      Effect.mapError((cause) => ConfigCodecError.make({ codec: "json", operation: "Parse", cause }))
    ),
  stringify: (value) =>
    encodeJson(value).pipe(
      Effect.mapError((cause) => ConfigCodecError.make({ codec: "json", operation: "Stringify", cause }))
    )
}
