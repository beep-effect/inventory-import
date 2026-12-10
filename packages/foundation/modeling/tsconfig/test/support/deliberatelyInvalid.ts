/**
 * Test helper for handing deliberately ill-typed inputs to runtime validators.
 *
 * @packageDocumentation
 */

/**
 * Hands a test a value its type forbids, so the test can prove that a runtime check rejects it.
 *
 * @category constructors
 */
export const deliberatelyInvalid = <T>(value: unknown): T => value as T
