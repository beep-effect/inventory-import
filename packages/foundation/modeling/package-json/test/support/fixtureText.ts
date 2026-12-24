import * as Effect from "effect/Effect"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"
import * as BeepFileSystem from "@beep/utils/FileSystem"
import { fileURLToPath } from "@beep/utils/NodeUrl"

const decoder = new TextDecoder()

/**
 * The raw text of one frozen fixture under the package fixtures folder, addressed by its name without the `.txt`
 * suffix (for example `"root.input.json"`).
 *
 * @category getters
 */
export const fixtureText = (name: string): string =>
  decoder.decode(
    Effect.runSync(BeepFileSystem.readFileSync(fileURLToPath(new URL(`../fixtures/${name}.txt`, import.meta.url))))
  )

/**
 * Plain string-keyed JSON object schema with its `FromJson` text codec attached.
 *
 * @see {@link JsonRecord.Encoded} for the object with string keys and unknown values
 * @category models
 */
export const JsonRecord = S.Record(S.String, S.Unknown).pipe(
  withStatics((schema) => ({
    FromJson: S.fromJsonString(schema).pipe(
      withStatics((codec) => ({
        decodeEffect: S.decodeEffect(codec),
        decodeUnknownEffect: S.decodeUnknownEffect(codec),
        encodeEffect: S.encodeEffect(codec),
        encodeUnknownEffect: S.encodeUnknownEffect(codec),
        encodeResult: S.encodeResult(codec)
      }))
    )
  }))
)

export type JsonRecord = typeof JsonRecord.Type

export declare namespace JsonRecord {
  /**
   * `JsonRecord` as it is encoded.
   *
   * @see {@link JsonRecord} for the schema that checks the object with string keys and unknown values
   * @category models
   */
  export type Encoded = R.ReadonlyRecord<string, unknown>
}
