/**
 * What the catalog's store measures of an upload: the size of each piece it is sent and how long storing it took.
 * `Imports.putChunk` writes on both.
 * The one thing a reader must not break: neither carries a label; whose upload it is stays on the span.
 *
 * @packageDocumentation
 */

import * as Metric from "effect/Metric"

/**
 * The size of each piece of an upload, in characters of the JSON the store keeps (a byte each for plain text).
 *
 * @category constants
 */
export const uploadPieceChars = Metric.histogram("upload_piece_chars", {
  description: "Size of each piece of an upload, in characters of its stored JSON",
  boundaries: [1_000, 5_000, 25_000, 100_000, 250_000, 500_000, 1_000_000, 2_000_000]
})

/**
 * How long storing a piece of an upload took, in milliseconds.
 *
 * @category constants
 */
export const uploadPieceDuration = Metric.histogram("upload_piece_duration_ms", {
  description: "Time to store one piece of an upload, in milliseconds",
  boundaries: [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000]
})
