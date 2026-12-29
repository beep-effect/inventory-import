/**
 * What the prebuilt hook file carries and records: which sources it was built from, and one line for each payload it
 * judged. The one thing not to break: a record line holds a hook's name, a digest and a time, never a word of the
 * payload.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { Sha256Hex } from "../Ci/PrePushWorkflows.schema.ts"

/**
 * A hook the prebuilt file can answer
 *
 * @see {@link QuickHook.Encoded} for the input alternatives `"bash"` and `"redact"`
 * @category models
 */
// literal-case: the names typed on the command line (`beep hook bash`), which the launcher passes on
export const QuickHook = LiteralKit(["bash", "redact"]).pipe(
  $I.annotate("QuickHook", { description: "A hook the prebuilt file can answer" }),
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

export type QuickHook = typeof QuickHook.Type

export declare namespace QuickHook {
  /**
   * `QuickHook` encodes as the hook's own name.
   *
   * @see {@link QuickHook} for the schema that distinguishes `"bash"` and `"redact"`
   * @category models
   */
  export type Encoded = "bash" | "redact"
}

/**
 * The sources a prebuilt hook file was made from
 *
 * **Details**
 *
 * The file carries its stamp as its last line. It reads the same sources again at each start, and hands the payload
 * over when their digest is no longer this one.
 *
 * @see {@link QuickStamp.Encoded} for the fields `digest` and `inputs`
 * @category models
 */
export class QuickStamp extends S.Opaque<QuickStamp, { readonly brand: unique symbol }>()(
  S.Struct({
    digest: Sha256Hex.pipe(S.annotateKey({ description: "The digest of every source's path and bytes" })),
    inputs: S.NonEmptyArray(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The absolute path of every source in the file, in the order they are digested" })
    )
  }).pipe($I.annotate("QuickStamp", { description: "The sources a prebuilt hook file was made from" }))
) {
  static readonly FromJson = S.fromJsonString(QuickStamp).pipe(
    withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec), encodeEffect: S.encodeEffect(codec) }))
  )
}

export declare namespace QuickStamp {
  /**
   * The stamp as the file holds it.
   *
   * @see {@link QuickStamp} for the schema that checks the fields `digest` and `inputs`
   * @category models
   */
  export interface Encoded {
    readonly digest: Sha256Hex.Encoded
    readonly inputs: readonly [string, ...ReadonlyArray<string>]
  }
}

/**
 * One payload the prebuilt hook file judged
 *
 * @see {@link QuickRecord.Encoded} for fields such as `hook` and `outcome`
 * @category models
 */
export class QuickRecord extends S.Opaque<QuickRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    v: S.Literal(1).pipe(S.annotateKey({ description: "The line's version" })),
    at: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the file answered" })),
    hook: QuickHook.pipe(S.annotateKey({ description: "The hook that was asked" })),
    build: Sha256Hex.pipe(S.annotateKey({ description: "The digest of the sources the file was built from" })),
    outcome: LiteralKit(["NothingToDo", "HandedOver"]).pipe(
      S.annotateKey({ description: "Whether the file answered, or left the payload to the full command" })
    ),
    ms: S.Finite.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "Milliseconds from the start of the process to the answer" })
    )
  }).pipe($I.annotate("QuickRecord", { description: "One payload the prebuilt hook file judged" }))
) {
  static readonly FromJson = S.fromJsonString(QuickRecord).pipe(
    withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec), encodeEffect: S.encodeEffect(codec) }))
  )
}

export declare namespace QuickRecord {
  /**
   * The line as it is written.
   *
   * @see {@link QuickRecord} for the schema that checks fields such as `hook` and `outcome`
   * @category models
   */
  export interface Encoded {
    readonly v: 1
    readonly at: string
    readonly hook: QuickHook.Encoded
    readonly build: Sha256Hex.Encoded
    readonly outcome: "NothingToDo" | "HandedOver"
    readonly ms: number
  }
}
