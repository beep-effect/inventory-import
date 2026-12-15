/**
 * Hands a test a value its type forbids, so the test can prove that a runtime check rejects it.
 *
 * @packageDocumentation
 */

/**
 * The given value, typed as whatever the test needs.
 *
 * **Details**
 *
 * Every test that feeds deliberately ill-typed input goes through this function instead of an inline assertion, so
 * the intent is named and every such site can be found by searching for the helper. The overload carries the type; the
 * implementation returns the value untouched.
 *
 * @category constructors
 */
export function deliberatelyInvalid<T>(value: unknown): T
export function deliberatelyInvalid(value: unknown): unknown {
  return value
}
