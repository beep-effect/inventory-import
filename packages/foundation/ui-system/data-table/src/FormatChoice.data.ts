/**
 * The data types whose formats a column withholds.
 *
 * @packageDocumentation
 */

/**
 * A data type's rules that a column of it can never list, with why: the reason the matrix test reads beside each
 * kind the policy admits but the catalogue withholds.
 *
 * @category constants
 */
export const withheldKinds = {
  String: { KnownType: "no lookup of a platform identifier exists here" },
  Array: {},
  Struct: {}
} as const
