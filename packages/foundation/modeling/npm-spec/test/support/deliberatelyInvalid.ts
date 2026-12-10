/**
 * Passes deliberately invalid inputs to runtime validation.
 *
 * @category converting
 */
export const deliberatelyInvalid = <T>(value: unknown): T => value as T
