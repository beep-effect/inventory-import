/**
 * The field builder and the text clean-ups the outbox's schemas and guards share: an array field that is empty when
 * its key is missing, an address compared without its edge whitespace and case, and a text without its edge
 * whitespace.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import type * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "./identity.ts"

/**
 * An array field that starts empty and decodes a missing key as empty.
 *
 * @category models
 */
export type EmptyByDefault<Element extends S.Top> = S.withDecodingDefaultTypeKey<
  S.withConstructorDefault<S.$Array<Element>>
>

/**
 * An array field described as a key, empty when its key is missing and when the constructor is given none.
 *
 * @category constructors
 */
export const emptyByDefault: {
  /**
   * Data-last: the description first, for a pipe.
   *
   * **Example** (Describing a list of addresses in a pipe)
   *
   * ```ts
   * import * as S from "effect/Schema"
   *
   * import { emptyByDefault } from "./outboxFields.ts"
   *
   * S.Struct({ to: S.String.pipe(emptyByDefault("The addresses.")) }).make({}).to
   * // => []
   * ```
   */
  (description: string): <Element extends S.Top>(schema: Element) => EmptyByDefault<Element>
  /**
   * Data-first: the element schema and the description.
   *
   * **Example** (Decoding a missing list)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   *
   * import { emptyByDefault } from "./outboxFields.ts"
   *
   * const decoded = S.decodeEffect(S.Struct({ to: emptyByDefault(S.String, "The addresses.") }))({}).pipe(Effect.runSync)
   * decoded.to
   * // => []
   * ```
   */
  <Element extends S.Top>(schema: Element, description: string): EmptyByDefault<Element>
} = dual(2, <Element extends S.Top>(schema: Element, description: string): EmptyByDefault<Element> =>
  S.Array(schema).pipe(
    S.annotateKey({ description }),
    S.withConstructorDefault(Effect.succeed([])),
    S.withDecodingDefaultTypeKey(Effect.succeed([]))
  )
)

/** A text without the whitespace at its edges. */
const OutboxTrimmedText = S.String.pipe(
  S.decode(SchemaTransformation.trim()),
  $I.annotate("OutboxTrimmedText", { description: "A text without the whitespace at its edges." }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

/** An email address as the outbox compares it: without its edge whitespace, in lower case. */
const OutboxAddressKey = S.String.pipe(
  S.decode(SchemaTransformation.trim()),
  S.decode(SchemaTransformation.toLowerCase()),
  $I.annotate("OutboxAddressKey", {
    description: "An email address as the outbox compares it: without its edge whitespace, in lower case."
  }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

/** A text in lower case. */
const OutboxLowerCased = S.String.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  $I.annotate("OutboxLowerCased", { description: "A text in lower case." }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

/**
 * The text an option holds, or the empty text when it holds none.
 *
 * @category getters
 */
export const textOrEmpty = (text: O.Option<string>): string => text.pipe(A.fromOption, A.join(""))

/**
 * A text without the whitespace at its edges.
 *
 * @category converting
 */
export const trimmedText = (text: string): string => textOrEmpty(OutboxTrimmedText.decodeOption(text))

/**
 * An email address as the outbox compares it: without its edge whitespace and in lower case.
 *
 * @category converting
 */
export const addressKey = (address: string): string => textOrEmpty(OutboxAddressKey.decodeOption(address))

/**
 * A text in lower case.
 *
 * @category converting
 */
export const lowerCased = (text: string): string => textOrEmpty(OutboxLowerCased.decodeOption(text))
