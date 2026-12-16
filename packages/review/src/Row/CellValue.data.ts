/**
 * How long a value that only loses its spaces may be before it stands alone in its chip.
 *
 * @packageDocumentation
 */

/**
 * Past this many characters a value that only loses its spaces is not shown twice in one cell: a code such as a SKU
 * stands alone in its chip, the old spelling one hover away, so its column is not twice as wide for one stray space.
 *
 * @category constants
 */
export const longValue = 8
