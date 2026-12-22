/**
 * A staged head as the server stores it, beside its rows: `StagedHead` as JSON text. The one thing not to break: it
 * reads every note a stored file has.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { StagedHead } from "./StagedHead.value.ts"

/**
 * A staged head as the server stores it, beside its rows: `StagedHead` as JSON text.
 *
 * **Details**
 *
 * It reads every note a stored file has, so a file staged before `maxNotes` still opens.
 *
 * @see {@link StagedHeadJson.Encoded} for the staged head json supplied as a string
 * @see {@link StagedHead} for the record decoded from JSON
 * @category models
 */
export const StagedHeadJson = S.fromJsonString(StagedHead).pipe(
  $I.annotate("StagedHeadJson", {
    description: "A staged head as the server stores it, beside its rows: `StagedHead` as JSON text."
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)
export type StagedHeadJson = typeof StagedHeadJson.Type
export declare namespace StagedHeadJson {
  /**
   * The staged head stored as JSON text.
   *
   * @see {@link StagedHeadJson} for the schema that checks the staged head json supplied as a string
   * @category models
   */
  export type Encoded = string
}
