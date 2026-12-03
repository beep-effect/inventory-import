/**
 * Read command texts through the same codecs that write them.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

/**
 * Decode and write the text through its codec, keeping the string shape and bounds used by events and text equality.
 *
 * @category converting
 * @since 0.0.0
 */
export const commandText =
  <Codec extends S.Top & { readonly Encoded: string }>(codec: Codec) =>
  <Text extends S.Top & { readonly Type: string; readonly Encoded: string }>(text: Text) =>
    text.pipe(S.decodeTo(codec), S.decodeTo(S.flip(codec)), S.decodeTo(text))
