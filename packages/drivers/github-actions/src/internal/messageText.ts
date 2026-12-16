/**
 * Message fragments for the package's tagged errors: an optional field reads as nothing when it is absent and as
 * `<prefix><value><closing>` when it is present, spelled once so every `message` getter composes the same way.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { $I } from "./identity.ts"

/**
 * How a present value is framed: the text before it and the text after it.
 *
 * **Example** (Frame a status)
 *
 * ```ts
 * import { Frame } from "./messageText.ts"
 *
 * Frame.make({ prefix: " (" }).closing // => ""
 * ```
 *
 * @see {@link Frame.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class Frame extends S.Opaque<Frame, { readonly brand: unique symbol }>()(
  S.Struct({
    prefix: S.String.pipe(S.annotateKey({ description: "The text before a present value." })),
    closing: S.String.pipe(
      S.annotateKey({ description: "The text after a present value; omitted means none." }),
      S.withConstructorDefault(Effect.succeed("")),
      S.withDecodingDefaultTypeKey(Effect.succeed(""))
    )
  }).pipe($I.annotate("Frame", { description: "How a present message fragment is framed." }))
) {}

export declare namespace Frame {
  /**
   * {@link Frame} as it is encoded: `closing` may be left out.
   *
   * @see {@link Frame} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly prefix: string
    readonly closing?: string
  }
}

/**
 * The renderer for one optional field: a present value framed by `prefix` and `closing`, an absent one as `""`.
 *
 * **Example** (Render an optional status)
 *
 * ```ts
 * import { framed } from "./messageText.ts"
 *
 * const status = framed({ prefix: " with status " })
 * `refused${status(403)}` // => "refused with status 403"
 * `refused${status(undefined)}` // => "refused"
 * ```
 *
 * @category formatting
 */
export const framed = (frame: Frame.Encoded): ((value: string | number | undefined) => string) => {
  const { closing, prefix } = Frame.make(frame)
  return (value) => (P.isUndefined(value) ? "" : `${prefix}${value}${closing}`)
}

/**
 * A `: <detail>` suffix, the shape every error message gives its detail, stderr or subject.
 *
 * **Example** (Render an optional detail)
 *
 * ```ts
 * import { detailText } from "./messageText.ts"
 *
 * `failed${detailText("disk full")}` // => "failed: disk full"
 * ```
 *
 * @category formatting
 */
export const detailText = framed({ prefix: ": " })

/**
 * A ` with status <status>` suffix for an HTTP refusal.
 *
 * **Example** (Render an optional status)
 *
 * ```ts
 * import { statusText } from "./messageText.ts"
 *
 * `refused${statusText(403)}` // => "refused with status 403"
 * ```
 *
 * @category formatting
 */
export const statusText = framed({ prefix: " with status " })
